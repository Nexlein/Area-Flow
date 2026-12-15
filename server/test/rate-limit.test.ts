// Tests of the request limits: a tight one on the account routes, a wide one on every other route.
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts';
import { AUTH_LIMIT, GLOBAL_LIMIT } from '../src/api/limits.ts';
import type { ApiError } from '../src/api/errors.ts';
import { createRegistry } from '../src/engine/contract/index.ts';
import { fakeAccounts } from './fake-accounts.ts';

const registry = createRegistry([]);

async function setup(t: TestContext): Promise<FastifyInstance> {
  const app = await buildApp({ registry, accounts: fakeAccounts() });
  t.after(() => app.close());
  return app;
}

const login = (app: FastifyInstance, remoteAddress = '203.0.113.1') =>
  app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'ada@example.com', password: 'wrong password' },
    remoteAddress,
  });

test('login answers 429 RATE_LIMITED with a retry signal past its limit', async (t) => {
  const app = await setup(t);

  for (let i = 0; i < AUTH_LIMIT.max; i++) assert.equal((await login(app)).statusCode, 401);
  const refused = await login(app);

  assert.equal(refused.statusCode, 429);
  assert.equal(refused.json<ApiError>().code, 'RATE_LIMITED');
  assert.ok(Number(refused.headers['retry-after']) > 0, 'retry-after gives the seconds to wait');
});

test('the limit counts per address: another one can still log in', async (t) => {
  const app = await setup(t);

  for (let i = 0; i <= AUTH_LIMIT.max; i++) await login(app);

  assert.equal((await login(app, '203.0.113.2')).statusCode, 401);
});

test('register and confirm have the account limit too', async (t) => {
  const app = await setup(t);
  const send = (url: string, payload: object) =>
    app.inject({ method: 'POST', url, payload, remoteAddress: '203.0.113.1' });

  for (const [url, payload] of [
    ['/auth/register', { email: 'ada@example.com', password: 'correct horse battery' }],
    ['/auth/confirm', { token: 'not a token' }],
  ] as const) {
    // Each route counts apart: the one before it used up its own limit, not this one's
    for (let i = 0; i < AUTH_LIMIT.max; i++) {
      assert.notEqual((await send(url, payload)).statusCode, 429, url);
    }
    assert.equal((await send(url, payload)).statusCode, 429, url);
  }
});

test('other routes allow more than the account limit, up to the global one', async (t) => {
  const app = await setup(t);
  const health = () => app.inject({ method: 'GET', url: '/health', remoteAddress: '203.0.113.1' });

  for (let i = 0; i < GLOBAL_LIMIT.max; i++) assert.equal((await health()).statusCode, 200);
  const refused = await health();

  assert.ok(GLOBAL_LIMIT.max > AUTH_LIMIT.max);
  assert.equal(refused.statusCode, 429);
  assert.equal(refused.json<ApiError>().code, 'RATE_LIMITED');
});

test('a caller refused for a wrong token is counted too, so token guessing is limited', async (t) => {
  const app = await setup(t);
  const me = () =>
    app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: 'Bearer guessed' },
      remoteAddress: '203.0.113.1',
    });

  for (let i = 0; i < GLOBAL_LIMIT.max; i++) assert.equal((await me()).statusCode, 401);

  assert.equal((await me()).statusCode, 429);
});
