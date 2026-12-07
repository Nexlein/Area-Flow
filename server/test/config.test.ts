// Tests of the environment configuration: defaults, accepted values, and the errors that stop the server at startup.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConfigError, loadConfig } from '../src/config.ts';

const DATABASE_URL = 'postgres://area:secret@db:5432/area';

test('reads PORT and DATABASE_URL from the environment', () => {
  assert.deepEqual(loadConfig({ PORT: '3000', DATABASE_URL }), {
    port: 3000,
    databaseUrl: DATABASE_URL,
  });
});

test('PORT defaults to 8080, the port the subject requires', () => {
  assert.equal(loadConfig({ DATABASE_URL }).port, 8080);
  assert.equal(loadConfig({ PORT: '', DATABASE_URL }).port, 8080);
});

test('accepts the postgresql:// scheme too', () => {
  const url = 'postgresql://area:secret@localhost/area';
  assert.equal(loadConfig({ DATABASE_URL: url }).databaseUrl, url);
});

for (const port of ['0', '65536', '-1', '80.5', '8080abc', 'http']) {
  test(`rejects PORT=${port}`, () => {
    assert.throws(() => loadConfig({ PORT: port, DATABASE_URL }), {
      name: 'ConfigError',
      message: /PORT/,
    });
  });
}

test('rejects a missing DATABASE_URL', () => {
  assert.throws(() => loadConfig({}), ConfigError);
  assert.throws(() => loadConfig({ DATABASE_URL: '' }), /DATABASE_URL is required/);
});

test('rejects a DATABASE_URL that is not a PostgreSQL URL', () => {
  assert.throws(() => loadConfig({ DATABASE_URL: 'not a url' }), /must be a URL/);
  assert.throws(() => loadConfig({ DATABASE_URL: 'mysql://area:secret@db/area' }), /postgres:\/\//);
});

test('an error never repeats the value, which may hold a password', () => {
  const url = 'mysql://area:hunter2@db/area';
  assert.throws(
    () => loadConfig({ DATABASE_URL: url }),
    (error: Error) => !error.message.includes('hunter2'),
  );
});
