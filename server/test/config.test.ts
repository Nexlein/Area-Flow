// Tests of the environment configuration.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConfigError, loadConfig, loadOAuthClients } from '../src/config.ts';

const DATABASE_URL = 'postgres://area:secret@db:5432/area';
const SMTP_URL = 'smtp://mailpit:1025';
const WEB_URL = 'http://localhost:5173';
const API_URL = 'http://localhost:8080';
// A test key: 32 bytes of 0x01
const TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString('base64');
const REQUIRED = { DATABASE_URL, SMTP_URL, WEB_URL, API_URL, TOKEN_ENCRYPTION_KEY };

test('reads every setting from the environment', () => {
  assert.deepEqual(loadConfig({ PORT: '3000', ...REQUIRED }), {
    port: 3000,
    databaseUrl: DATABASE_URL,
    smtpUrl: SMTP_URL,
    webUrl: WEB_URL,
    apiUrl: API_URL,
    tokenKey: Buffer.alloc(32, 1),
  });
});

test('PORT defaults to 8080, the port the subject requires', () => {
  assert.equal(loadConfig(REQUIRED).port, 8080);
  assert.equal(loadConfig({ PORT: '', ...REQUIRED }).port, 8080);
});

test('accepts the other scheme of each URL too', () => {
  const env = {
    DATABASE_URL: 'postgresql://area:secret@localhost/area',
    SMTP_URL: 'smtps://user:pass@relay.example.com:465',
    WEB_URL: 'https://area.example.com',
    API_URL: 'https://api.area.example.com',
    TOKEN_ENCRYPTION_KEY,
  };
  assert.deepEqual(loadConfig(env), {
    port: 8080,
    databaseUrl: env.DATABASE_URL,
    smtpUrl: env.SMTP_URL,
    webUrl: env.WEB_URL,
    apiUrl: env.API_URL,
    tokenKey: Buffer.alloc(32, 1),
  });
});

for (const port of ['0', '65536', '-1', '80.5', '8080abc', 'http']) {
  test(`rejects PORT=${port}`, () => {
    assert.throws(() => loadConfig({ PORT: port, ...REQUIRED }), {
      name: 'ConfigError',
      message: /PORT/,
    });
  });
}

for (const name of ['DATABASE_URL', 'SMTP_URL', 'WEB_URL', 'API_URL'] as const) {
  test(`rejects a missing ${name}`, () => {
    assert.throws(() => loadConfig({ ...REQUIRED, [name]: undefined }), ConfigError);
    assert.throws(() => loadConfig({ ...REQUIRED, [name]: '' }), new RegExp(`${name} is required`));
  });

  test(`rejects a ${name} that is not a URL of its kind`, () => {
    assert.throws(() => loadConfig({ ...REQUIRED, [name]: 'not a url' }), /must be a URL/);
    assert.throws(
      () => loadConfig({ ...REQUIRED, [name]: 'ftp://host/path' }),
      new RegExp(`${name} must start with`),
    );
  });
}

test('an error never repeats the value, which may hold a password', () => {
  for (const name of ['DATABASE_URL', 'SMTP_URL'] as const) {
    assert.throws(
      () => loadConfig({ ...REQUIRED, [name]: 'mysql://area:hunter2@db/area' }),
      (error: Error) => !error.message.includes('hunter2'),
    );
  }
});

test('TOKEN_ENCRYPTION_KEY is required and must be exactly 32 bytes of base64', () => {
  const secret = Buffer.alloc(16, 7).toString('base64');
  for (const [raw, message] of [
    [undefined, /TOKEN_ENCRYPTION_KEY is required/],
    ['', /TOKEN_ENCRYPTION_KEY is required/],
    [secret, /must be 32 bytes in base64/],
    [`${TOKEN_ENCRYPTION_KEY.slice(0, -2)}!=`, /must be 32 bytes in base64/],
    [Buffer.alloc(32, 1).toString('hex'), /must be 32 bytes in base64/],
  ] as const) {
    assert.throws(() => loadConfig({ ...REQUIRED, TOKEN_ENCRYPTION_KEY: raw }), message);
  }
  assert.throws(
    () => loadConfig({ ...REQUIRED, TOKEN_ENCRYPTION_KEY: secret }),
    (error: Error) => !error.message.includes(secret),
    'the error never repeats the key',
  );
});

test('each OAuth2 Service reads its app from OAUTH_<ID>_CLIENT_ID and _CLIENT_SECRET', () => {
  const env = { OAUTH_GITHUB_CLIENT_ID: 'id', OAUTH_GITHUB_CLIENT_SECRET: 'shh' };
  assert.deepEqual(
    loadOAuthClients(['github'], env),
    new Map([['github', { clientId: 'id', clientSecret: 'shh' }]]),
  );
  assert.throws(
    () => loadOAuthClients(['github'], { OAUTH_GITHUB_CLIENT_ID: 'id' }),
    /OAUTH_GITHUB_CLIENT_SECRET is required/,
  );
  assert.throws(() => loadOAuthClients(['google_mail'], env), /OAUTH_GOOGLE_MAIL_CLIENT_ID/);
  assert.equal(loadOAuthClients([], env).size, 0);
});
