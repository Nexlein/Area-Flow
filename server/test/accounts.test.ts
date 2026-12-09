// Tests of the account routes: register, confirm, log in, log out, on their success and failure paths.
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts';
import { createRegistry } from '../src/engine/contract/index.ts';
import { hashToken } from '../src/api/auth.ts';
import { CONFIRMATION_LIFETIME_MS, SESSION_LIFETIME_MS } from '../src/api/accounts.ts';
import type { ApiError } from '../src/api/errors.ts';
import { fakeAccounts, lastLinkToken, WEB_URL, type FakeAccounts } from './fake-accounts.ts';

const registry = createRegistry([]);

const EMAIL = 'ada@example.com';
const PASSWORD = 'correct horse battery';

async function setup(t: TestContext): Promise<{ app: FastifyInstance; accounts: FakeAccounts }> {
  const accounts = fakeAccounts();
  const app = await buildApp({ registry, accounts });
  t.after(() => app.close());
  return { app, accounts };
}

const post = (app: FastifyInstance, url: string, payload?: object, token?: string) =>
  app.inject({
    method: 'POST',
    url,
    ...(payload && { payload }),
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

/** Registers and confirms EMAIL with PASSWORD. */
async function confirmedAccount(app: FastifyInstance, accounts: FakeAccounts): Promise<void> {
  await post(app, '/auth/register', { email: EMAIL, password: PASSWORD });
  await post(app, '/auth/confirm', { token: lastLinkToken(accounts) });
}

async function login(app: FastifyInstance, password = PASSWORD) {
  return post(app, '/auth/login', { email: EMAIL, password });
}

test('register, confirm, log in, read /me, log out', async (t) => {
  const { app, accounts } = await setup(t);

  const registered = await post(app, '/auth/register', {
    email: 'Ada@Example.com',
    password: PASSWORD,
  });
  assert.equal(registered.statusCode, 202);
  assert.equal(accounts.outbox.length, 1);
  assert.equal(accounts.outbox[0]!.to, EMAIL, 'the email is stored and written to in lower case');
  assert.ok(accounts.outbox[0]!.text.includes(`${WEB_URL}/confirm?token=`));

  const confirmed = await post(app, '/auth/confirm', { token: lastLinkToken(accounts) });
  assert.equal(confirmed.statusCode, 204);

  const loggedIn = await login(app);
  assert.equal(loggedIn.statusCode, 200);
  const { token, expiresAt } = loggedIn.json<{ token: string; expiresAt: string }>();
  const lifetime = Date.parse(expiresAt) - Date.now();
  assert.ok(lifetime > SESSION_LIFETIME_MS - 60_000 && lifetime <= SESSION_LIFETIME_MS);

  const me = await app.inject({
    method: 'GET',
    url: '/me',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(me.statusCode, 200);
  assert.equal(me.json<{ email: string }>().email, EMAIL);

  const loggedOut = await post(app, '/auth/logout', undefined, token);
  assert.equal(loggedOut.statusCode, 204);
  const after = await app.inject({
    method: 'GET',
    url: '/me',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(after.statusCode, 401, 'logout revokes the session at once');
});

test('nothing usable is stored: passwords are Argon2id hashes, tokens SHA-256', async (t) => {
  const { app, accounts } = await setup(t);
  await confirmedAccount(app, accounts);
  const { token } = (await login(app)).json<{ token: string }>();

  const [user] = accounts.users.values();
  assert.match(user!.passwordHash, /^\$argon2id\$/);
  assert.ok(!user!.passwordHash.includes(PASSWORD));
  assert.deepEqual([...accounts.sessions.keys()], [hashToken(token)]);
});

test('an unconfirmed account cannot log in', async (t) => {
  const { app } = await setup(t);
  await post(app, '/auth/register', { email: EMAIL, password: PASSWORD });

  const response = await login(app);

  assert.equal(response.statusCode, 403);
  assert.equal(response.json<ApiError>().code, 'EMAIL_NOT_CONFIRMED');
});

test('a wrong password and an unknown email get the same 401', async (t) => {
  const { app, accounts } = await setup(t);
  await confirmedAccount(app, accounts);

  const wrong = await login(app, 'not the password');
  const unknown = await post(app, '/auth/login', { email: 'bob@example.com', password: PASSWORD });

  for (const response of [wrong, unknown]) {
    assert.equal(response.statusCode, 401);
    assert.deepEqual(response.json(), wrong.json());
  }
  assert.equal(wrong.json<ApiError>().code, 'INVALID_CREDENTIALS');
});

test('an unconfirmed account with a wrong password gets 401, not 403', async (t) => {
  const { app } = await setup(t);
  await post(app, '/auth/register', { email: EMAIL, password: PASSWORD });

  assert.equal((await login(app, 'not the password')).statusCode, 401);
});

test('registering a confirmed email answers the same and changes nothing', async (t) => {
  const { app, accounts } = await setup(t);
  await confirmedAccount(app, accounts);
  const sent = accounts.outbox.length;

  const again = await post(app, '/auth/register', { email: EMAIL, password: 'another password' });

  assert.equal(again.statusCode, 202);
  assert.equal(accounts.outbox.length, sent, 'no email');
  assert.equal((await login(app)).statusCode, 200, 'the password is unchanged');
});

test("registering someone's unconfirmed email cannot change the password its owner confirms", async (t) => {
  const { app, accounts } = await setup(t);
  await post(app, '/auth/register', { email: EMAIL, password: PASSWORD });
  const owners = lastLinkToken(accounts);
  // Someone else registers the same email before the owner has confirmed
  await post(app, '/auth/register', { email: EMAIL, password: 'the attacker password' });
  const attackers = lastLinkToken(accounts);

  assert.equal((await post(app, '/auth/confirm', { token: owners })).statusCode, 204);

  assert.equal(accounts.users.size, 1);
  assert.equal((await login(app, PASSWORD)).statusCode, 200, "the owner's password works");
  assert.equal((await login(app, 'the attacker password')).statusCode, 401);
  assert.equal(
    (await post(app, '/auth/confirm', { token: attackers })).statusCode,
    410,
    'the other link died with the confirmation',
  );
  assert.equal((await login(app, 'the attacker password')).statusCode, 401);
});

test('registering again before confirming keeps the earlier link, each confirming its own password', async (t) => {
  const { app, accounts } = await setup(t);
  await post(app, '/auth/register', { email: EMAIL, password: PASSWORD });
  const first = lastLinkToken(accounts);
  await post(app, '/auth/register', { email: EMAIL, password: 'a new password' });
  const second = lastLinkToken(accounts);

  assert.equal(accounts.confirmations.size, 2);
  assert.equal(
    (await login(app, PASSWORD)).statusCode,
    403,
    'the first password still logs in only once confirmed',
  );
  assert.equal((await post(app, '/auth/confirm', { token: second })).statusCode, 204);
  assert.equal((await login(app, 'a new password')).statusCode, 200);
  assert.equal((await login(app, PASSWORD)).statusCode, 401);
  assert.equal((await post(app, '/auth/confirm', { token: first })).statusCode, 410);
});

test('a confirmation link works once', async (t) => {
  const { app, accounts } = await setup(t);
  await post(app, '/auth/register', { email: EMAIL, password: PASSWORD });
  const token = lastLinkToken(accounts);

  assert.equal((await post(app, '/auth/confirm', { token })).statusCode, 204);
  const again = await post(app, '/auth/confirm', { token });
  assert.equal(again.statusCode, 410);
  assert.equal(again.json<ApiError>().code, 'CONFIRMATION_INVALID');
});

test('an expired or unknown confirmation link is refused', async (t) => {
  const { app, accounts } = await setup(t);
  await post(app, '/auth/register', { email: EMAIL, password: PASSWORD });
  const token = lastLinkToken(accounts);
  const link = accounts.confirmations.get(hashToken(token))!;
  assert.ok(link.expiresAt.getTime() - Date.now() <= CONFIRMATION_LIFETIME_MS);
  link.expiresAt = new Date(Date.now() - 1);

  assert.equal((await post(app, '/auth/confirm', { token })).statusCode, 410);
  assert.equal((await post(app, '/auth/confirm', { token: 'made-up' })).statusCode, 410);
  assert.equal((await login(app)).statusCode, 403);
});

test('an email that cannot be sent answers 503 without logging the address', async (t) => {
  const logs: string[] = [];
  const accounts = fakeAccounts();
  accounts.failMail = true;
  const app = await buildApp({
    registry,
    accounts,
    logger: { level: 'error', stream: { write: (line: string) => logs.push(line) } },
  });
  t.after(() => app.close());

  const response = await post(app, '/auth/register', { email: EMAIL, password: PASSWORD });

  assert.equal(response.statusCode, 503);
  assert.equal(response.json<ApiError>().code, 'MAIL_UNAVAILABLE');
  assert.ok(logs.some((line) => line.includes('ECONNECTION')));
  assert.ok(!logs.some((line) => line.includes(EMAIL)));
});

for (const [name, payload] of [
  ['a password shorter than 8', { email: EMAIL, password: 'short' }],
  ['a password longer than 128', { email: EMAIL, password: 'x'.repeat(129) }],
  ['an invalid email', { email: 'not-an-email', password: PASSWORD }],
  ['a missing password', { email: EMAIL }],
] as const) {
  test(`register refuses ${name} with 400`, async (t) => {
    const { app, accounts } = await setup(t);

    const response = await post(app, '/auth/register', payload);

    assert.equal(response.statusCode, 400);
    assert.equal(response.json<ApiError>().code, 'VALIDATION_FAILED');
    assert.equal(accounts.users.size, 0);
  });
}

test('logout needs a session', async (t) => {
  const { app } = await setup(t);

  assert.equal((await post(app, '/auth/logout')).statusCode, 401);
});

test('logging in again deletes the expired sessions of the user', async (t) => {
  const { app, accounts } = await setup(t);
  await confirmedAccount(app, accounts);
  const { token } = (await login(app)).json<{ token: string }>();
  accounts.sessions.get(hashToken(token))!.expiresAt = new Date(Date.now() - 1);

  await login(app);

  assert.equal(accounts.sessions.size, 1);
  assert.ok(!accounts.sessions.has(hashToken(token)));
});
