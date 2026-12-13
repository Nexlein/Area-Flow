// Tests of the tokens the engine gets: opened from their seal, refreshed before they expire, once per account, and
// refused when tampered with or dead.
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { NotConnectedError } from '../src/engine/run/index.ts';
import { sealTokens, tokenPlace, type TokenKind } from '../src/subscriptions/connections.ts';
import {
  createCredentials,
  REFRESH_MARGIN_MS,
  STORE_ATTEMPTS,
} from '../src/subscriptions/credentials.ts';
import { createSealer } from '../src/subscriptions/sealing.ts';
import {
  CLIENTS,
  fakeSubscriptions,
  oauth2Settings,
  oauthService,
  scriptedProvider,
  type ProviderCall,
} from './fake-subscriptions.ts';

const NOW = new Date('2026-12-09T12:00:00Z');
const OWNER = 'user-ada';
const sealer = createSealer(Buffer.alloc(32, 5));

function setup(expiresAt: Date | null, refreshToken: string | null = 'refresh-0') {
  const store = fakeSubscriptions();
  store.owners.set('wf', OWNER);
  const tokens = { accessToken: 'access-0', refreshToken, expiresAt, scopes: ['read'] };
  void store.save(OWNER, 'acme', sealTokens(sealer, OWNER, 'acme', tokens));
  const warnings: object[] = [];
  const credentials = createCredentials({
    store,
    sealer,
    clients: CLIENTS,
    log: { warn: (details) => warnings.push(details) },
    now: () => NOW,
  });
  const stored = (kind: TokenKind) => {
    const row = store.rows.get(`${OWNER}/acme`);
    const sealed = kind === 'access' ? row?.accessToken : row?.refreshToken;
    return sealed ? sealer.open(sealed, tokenPlace(OWNER, 'acme', kind)) : null;
  };
  return { store, credentials, warnings, stored };
}

const inAnHour = new Date(NOW.getTime() + 3_600_000);
const soon = new Date(NOW.getTime() + REFRESH_MARGIN_MS - 1);
const tokenCalls = (calls: ProviderCall[]) =>
  calls.filter((call) => call.url === oauth2Settings.tokenUrl);

test('a token far from its expiry, or with none, is opened and given as is', async (t) => {
  for (const expiresAt of [inAnHour, null]) {
    const { calls } = scriptedProvider(t);
    const { credentials } = setup(expiresAt);
    assert.equal(await credentials('wf', oauthService), 'access-0');
    assert.deepEqual(calls, [], 'no provider call');
  }
});

test('a token about to expire is refreshed first, and the new pair stored sealed', async (t) => {
  const { calls } = scriptedProvider(t);
  const { store, credentials, stored } = setup(soon);

  assert.equal(await credentials('wf', oauthService), 'access-1');
  assert.deepEqual(tokenCalls(calls)[0]?.form, {
    grant_type: 'refresh_token',
    refresh_token: 'refresh-0',
  });
  assert.equal(stored('access'), 'access-1');
  assert.equal(stored('refresh'), 'refresh-1', 'a rotated refresh token is kept');
  assert.deepEqual(store.rows.get(`${OWNER}/acme`)?.expiresAt, new Date(NOW.getTime() + 3_600_000));
});

test('a provider that sends no new refresh token leaves the current one in place', async (t) => {
  scriptedProvider(t, {
    [oauth2Settings.tokenUrl]: () => Response.json({ access_token: 'access-1', expires_in: 60 }),
  });
  const { credentials, stored } = setup(soon);
  assert.equal(await credentials('wf', oauthService), 'access-1');
  assert.equal(stored('refresh'), 'refresh-0');
});

test('calls during a refresh share it: one request to the provider', async (t) => {
  const { calls } = scriptedProvider(t);
  const { credentials } = setup(soon);

  const tokens = await Promise.all([1, 2, 3].map(() => credentials('wf', oauthService)));
  assert.deepEqual(tokens, ['access-1', 'access-1', 'access-1']);
  assert.equal(tokenCalls(calls).length, 1);
});

test('a refresh token the provider no longer accepts disconnects the account', async (t) => {
  scriptedProvider(t, {
    [oauth2Settings.tokenUrl]: () => Response.json({ error: 'invalid_grant' }, { status: 400 }),
  });
  const { store, credentials, warnings } = setup(soon);

  await assert.rejects(credentials('wf', oauthService), NotConnectedError);
  assert.equal(store.rows.size, 0);
  assert.deepEqual(warnings, [{ service: 'acme', reason: 'invalid_grant' }]);
});

test('GitHub’s own code for a dead refresh token disconnects the account too', async (t) => {
  scriptedProvider(t, {
    [oauth2Settings.tokenUrl]: () => Response.json({ error: 'bad_refresh_token' }),
  });
  const { store, credentials, warnings } = setup(soon);

  await assert.rejects(credentials('wf', oauthService), NotConnectedError);
  assert.equal(store.rows.size, 0);
  assert.deepEqual(warnings, [{ service: 'acme', reason: 'bad_refresh_token' }]);
});

test('an invalid_grant after another refresh replaced the token keeps the account', async (t) => {
  // This call read the row, then another process refreshed and rotated the refresh token before it asked
  const { store, credentials } = setup(soon);
  scriptedProvider(t, {
    [oauth2Settings.tokenUrl]: () => {
      const rotated = {
        accessToken: 'access-9',
        refreshToken: 'refresh-9',
        expiresAt: inAnHour,
        scopes: [],
      };
      void store.update(OWNER, 'acme', sealTokens(sealer, OWNER, 'acme', rotated));
      return Response.json({ error: 'invalid_grant' }, { status: 400 });
    },
  });

  assert.equal(await credentials('wf', oauthService), 'access-9');
  assert.equal(store.rows.size, 1);
});

test('a token with nothing to refresh it is used until it expires, then disconnects the account', async (t) => {
  const { calls } = scriptedProvider(t);
  const almost = setup(soon, null);
  assert.equal(await almost.credentials('wf', oauthService), 'access-0', 'still valid: used');
  assert.equal(almost.store.rows.size, 1);

  const { store, credentials } = setup(new Date(NOW.getTime() - 1), null);
  await assert.rejects(credentials('wf', oauthService), NotConnectedError);
  assert.equal(store.rows.size, 0);
  assert.deepEqual(calls, []);
});

test('a provider that fails otherwise fails the call but keeps the account', async (t) => {
  scriptedProvider(t, { [oauth2Settings.tokenUrl]: () => new Response('down', { status: 503 }) });
  const { store, credentials } = setup(soon);
  await assert.rejects(credentials('wf', oauthService), { name: 'OAuthError', code: 'http_503' });
  assert.equal(store.rows.size, 1);
});

test('a tampered token is refused, never sent, and the account kept for the user to see', async (t: TestContext) => {
  const { calls } = scriptedProvider(t);
  const { store, credentials, warnings } = setup(inAnHour);
  const row = store.rows.get(`${OWNER}/acme`)!;
  row.accessToken[row.accessToken.length - 1]! ^= 0x01;

  await assert.rejects(credentials('wf', oauthService), NotConnectedError);
  assert.deepEqual(calls, []);
  assert.deepEqual(warnings, [{ service: 'acme', token: 'access' }]);
  assert.equal(store.rows.size, 1);
});

test('a workflow whose owner never connected the Service, or no workflow, is not connected', async (t) => {
  scriptedProvider(t);
  const { store, credentials } = setup(inAnHour);
  store.owners.set('bobs-workflow', 'user-bob');
  await assert.rejects(credentials('bobs-workflow', oauthService), NotConnectedError);
  await assert.rejects(credentials('unknown', oauthService), NotConnectedError);
});

test('an account disconnected during its refresh stays disconnected', async (t) => {
  const { store, credentials } = setup(soon);
  scriptedProvider(t, {
    [oauth2Settings.tokenUrl]: () => {
      void store.remove(OWNER, 'acme');
      return Response.json({
        access_token: 'access-1',
        refresh_token: 'refresh-1',
        expires_in: 60,
      });
    },
  });
  await assert.rejects(credentials('wf', oauthService), NotConnectedError);
  assert.equal(store.rows.size, 0, 'the refresh did not bring it back');
});

test('a failed write of renewed tokens is tried again, so a rotated refresh token is not lost', async (t) => {
  scriptedProvider(t);
  const { store, credentials, stored } = setup(soon);
  const update = store.update.bind(store);
  let failures = STORE_ATTEMPTS - 1;
  store.update = (...args) =>
    failures-- > 0 ? Promise.reject(new Error('connection reset')) : update(...args);

  assert.equal(await credentials('wf', oauthService), 'access-1');
  assert.equal(stored('refresh'), 'refresh-1');
});

test('a write that keeps failing fails the call, and the account stays connected', async (t) => {
  scriptedProvider(t);
  const { store, credentials, warnings } = setup(soon);
  let attempts = 0;
  store.update = () => {
    attempts += 1;
    return Promise.reject(new Error('connection reset'));
  };

  await assert.rejects(credentials('wf', oauthService), /connection reset/);
  assert.equal(attempts, STORE_ATTEMPTS);
  assert.ok(store.rows.has(`${OWNER}/acme`));
  assert.deepEqual(warnings, []);
});
