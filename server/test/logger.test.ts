// Tests that no token, password or key reaches the logs: each scrub rule, then a full run grepped as an evaluator would.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app.ts';
import { createRegistry } from '../src/engine/contract/index.ts';
import { loggerOptions, scrubLogLine } from '../src/logger.ts';
import { fakeAccounts, lastLinkToken } from './fake-accounts.ts';

for (const [name, line, secret] of [
  ['a JSON field named like a secret', '{"user":{"password":"hunter2"}}', 'hunter2'],
  ['an escaped quote inside it', String.raw`{"token":"ab\"cd"}`, 'cd'],
  ['a header', '{"headers":{"authorization":"Bearer s3cr3t"}}', 's3cr3t'],
  ['a bearer token in text', '{"msg":"sent Bearer abc.def-ghi"}', 'abc.def-ghi'],
  ['the password of a URL', '{"msg":"connect postgres://area:hunter2@db:5432/area"}', 'hunter2'],
  ['an OAuth callback URL', '{"url":"/oauth/callback?code=c0de&state=st4te"}', 'c0de'],
  ['its state too', '{"url":"/oauth/callback?code=c0de&state=st4te"}', 'st4te'],
  ['a form value', '{"message":"body grant_type=x&client_secret=sh"}', 'sh'],
] as const) {
  test(`the scrub removes ${name}`, () => {
    const scrubbed = scrubLogLine(line);
    assert.ok(!scrubbed.includes(secret), scrubbed);
    assert.ok(scrubbed.includes('[redacted]'), scrubbed);
  });
}

test('the scrub leaves ordinary lines as they were', () => {
  const line =
    '{"level":30,"req":{"method":"GET","url":"/workflows?limit=20","host":"localhost:8080"},"workflowId":"w1","occurrenceKey":"k1","code":"INVALID_CREDENTIALS","msg":"incoming request"}';
  assert.equal(scrubLogLine(line), line);
});

test('a full run logs no password, token, link or database password', async (t) => {
  const PASSWORD = 'correct horse battery';
  const lines: string[] = [];
  const accounts = fakeAccounts();
  const app = await buildApp({
    registry: createRegistry([]),
    accounts,
    logger: loggerOptions({ write: (line: string) => lines.push(line) }),
  });
  // An error a library might throw, carrying secrets in its message
  app.get('/boom', { config: { public: true } }, () => {
    throw new Error('connect failed: postgres://area:db-pass@db/area, sent Bearer leaked-token');
  });
  t.after(() => app.close());

  const post = (url: string, payload?: object, token?: string) =>
    app.inject({
      method: 'POST',
      url,
      ...(payload && { payload }),
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  await post('/auth/register', { email: 'ada@example.com', password: PASSWORD });
  const linkToken = lastLinkToken(accounts);
  await post('/auth/confirm', { token: linkToken });
  await post('/auth/login', { email: 'ada@example.com', password: 'a wrong password' });
  const { token } = (
    await post('/auth/login', { email: 'ada@example.com', password: PASSWORD })
  ).json<{ token: string }>();
  await app.inject({ method: 'GET', url: '/me', headers: { authorization: `Bearer ${token}` } });
  await post('/auth/logout', undefined, token);
  await app.inject({ method: 'GET', url: `/oauth/callback?code=oauth-code&state=oauth-state` });
  accounts.failMail = true;
  await post('/auth/register', { email: 'bob@example.com', password: PASSWORD });
  await app.inject({ method: 'GET', url: '/boom' });

  const log = lines.join('');
  assert.ok(lines.length > 10, 'the run was logged');
  assert.ok(log.includes('unhandled error'), 'the error itself is still logged');
  for (const secret of [
    PASSWORD,
    'a wrong password',
    token,
    linkToken,
    'db-pass',
    'leaked-token',
    'oauth-code',
    'oauth-state',
  ]) {
    assert.ok(!log.includes(secret), `the logs contain ${secret}`);
  }
});
