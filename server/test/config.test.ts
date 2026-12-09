// Tests of the environment configuration.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConfigError, loadConfig } from '../src/config.ts';

const DATABASE_URL = 'postgres://area:secret@db:5432/area';
const SMTP_URL = 'smtp://mailpit:1025';
const WEB_URL = 'http://localhost:5173';
const REQUIRED = { DATABASE_URL, SMTP_URL, WEB_URL };

test('reads every setting from the environment', () => {
  assert.deepEqual(loadConfig({ PORT: '3000', ...REQUIRED }), {
    port: 3000,
    databaseUrl: DATABASE_URL,
    smtpUrl: SMTP_URL,
    webUrl: WEB_URL,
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
  };
  assert.deepEqual(loadConfig(env), {
    port: 8080,
    databaseUrl: env.DATABASE_URL,
    smtpUrl: env.SMTP_URL,
    webUrl: env.WEB_URL,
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

for (const name of ['DATABASE_URL', 'SMTP_URL', 'WEB_URL'] as const) {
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
