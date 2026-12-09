// Tests of the bearer session guard.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app.ts';
import { createRegistry } from '../src/engine/contract/index.ts';
import { hashToken } from '../src/api/auth.ts';
import type { ApiError } from '../src/api/errors.ts';
import { fakeAccounts, type FakeAccounts } from './fake-accounts.ts';

const registry = createRegistry([]);

const TOKEN = 'a-valid-token';

/** One user with one session, opened with TOKEN. */
function withSession(expiresAt = new Date(Date.now() + 60_000)): FakeAccounts {
  const accounts = fakeAccounts();
  accounts.users.set('u1', {
    id: 'u1',
    email: 'ada@example.com',
    passwordHash: '',
    confirmedAt: new Date(),
  });
  accounts.sessions.set(hashToken(TOKEN), { userId: 'u1', expiresAt });
  return accounts;
}

for (const [name, authorization] of [
  ['no header', undefined],
  ['an unknown token', 'Bearer not-a-session'],
  ['another scheme', `Basic ${TOKEN}`],
] as const) {
  test(`a protected route refuses ${name} with 401`, async (t) => {
    const app = await buildApp({ registry, accounts: withSession() });
    t.after(() => app.close());

    const response = await app.inject({
      method: 'GET',
      url: '/me',
      headers: authorization ? { authorization } : {},
    });

    assert.equal(response.statusCode, 401);
    assert.equal(response.headers['www-authenticate'], 'Bearer');
    assert.equal(response.json<ApiError>().code, 'UNAUTHENTICATED');
  });
}

test('a protected route answers a valid session', async (t) => {
  const app = await buildApp({ registry, accounts: withSession() });
  t.after(() => app.close());

  const response = await app.inject({
    method: 'GET',
    url: '/me',
    headers: { authorization: `Bearer ${TOKEN}` },
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { id: 'u1', email: 'ada@example.com' });
});

test('an expired session is refused', async (t) => {
  const app = await buildApp({ registry, accounts: withSession(new Date(Date.now() - 1)) });
  t.after(() => app.close());

  const response = await app.inject({
    method: 'GET',
    url: '/me',
    headers: { authorization: `Bearer ${TOKEN}` },
  });

  assert.equal(response.statusCode, 401);
});

test('the session store only ever sees the token hash', async (t) => {
  const seen: string[] = [];
  const accounts = fakeAccounts();
  accounts.store.findSession = (hash) => (seen.push(hash), Promise.resolve(null));
  const app = await buildApp({ registry, accounts });
  t.after(() => app.close());

  await app.inject({ method: 'GET', url: '/me', headers: { authorization: `Bearer ${TOKEN}` } });

  assert.deepEqual(seen, [hashToken(TOKEN)]);
});

test('a route is protected unless it says public', async (t) => {
  const app = await buildApp({ registry });
  app.get('/forgot-to-say', () => ({}));
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/forgot-to-say' });

  assert.equal(response.statusCode, 401);
});
