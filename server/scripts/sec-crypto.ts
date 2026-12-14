// Reproduces the SEC-CRYPTO evidence: stores a demo Service account through the real store, then opens its token.
// Usage and expected output: docs/security/SEC-CRYPTO.md. The tokens are fake; the demo user is created if missing.
import { loadConfig } from '../src/config.ts';
import { createDb } from '../src/db.ts';
import { sealTokens, tokenPlace } from '../src/subscriptions/connections.ts';
import { createSealer, TamperedError, type Sealer } from '../src/subscriptions/sealing.ts';
import { prismaSubscriptionStore } from '../src/subscriptions/store.ts';

const EMAIL = 'sec-crypto-demo@example.com';
const SERVICE = 'demo';
const TOKENS = {
  accessToken: 'fake-access-token-for-the-sec-crypto-demo',
  refreshToken: 'fake-refresh-token-for-the-sec-crypto-demo',
  expiresAt: new Date('2030-01-01T00:00:00Z'),
  scopes: ['repo', 'read:user'],
};

/** What the store held before #112: the token's own bytes. Used by `plain` only, to show what a dump exposed. */
const noSealing: Sealer = {
  seal: (plain) => Buffer.from(plain, 'utf8'),
  open: (sealed) => Buffer.from(sealed).toString('utf8'),
};

const mode = process.argv[2];
if (mode !== 'plain' && mode !== 'sealed' && mode !== 'open') {
  console.error('usage: node server/scripts/sec-crypto.ts plain|sealed|open');
  process.exit(2);
}

const config = loadConfig();
const sealer = createSealer(config.tokenKey);
const db = createDb(config.databaseUrl);
const store = prismaSubscriptionStore(db);
try {
  const user = await db.user.upsert({
    where: { email: EMAIL },
    create: {
      email: EMAIL,
      passwordHash: 'none: the demo user never logs in',
      confirmedAt: new Date(),
    },
    update: {},
  });

  if (mode === 'open') {
    const row = await store.find(user.id, SERVICE);
    if (!row) throw new Error('nothing stored yet: run `sealed` first');
    try {
      sealer.open(row.accessToken, tokenPlace(user.id, SERVICE, 'access'));
      // Never the token itself, even a fake one: the server never prints one either
      console.log('access token: opens');
    } catch (error) {
      if (!(error instanceof TamperedError)) throw error;
      console.log(`access token: refused (${error.message})`);
    }
  } else {
    const using = mode === 'plain' ? noSealing : sealer;
    await store.save(user.id, SERVICE, sealTokens(using, user.id, SERVICE, TOKENS));
    console.log(`stored the demo account ${mode === 'plain' ? 'in clear' : 'sealed'}`);
  }
} finally {
  await db.$disconnect();
}
