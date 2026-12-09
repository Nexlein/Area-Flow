// Tests of the Service account routes: connect with OAuth2 (state, PKCE, callback), list and disconnect, on their
// success and failure paths, with the provider scripted.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test, type TestContext } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp, LOGGER } from '../src/app.ts';
import { hashToken } from '../src/api/auth.ts';
import { createRegistry } from '../src/engine/contract/index.ts';
import { createConnections, tokenPlace } from '../src/subscriptions/connections.ts';
import { createSealer } from '../src/subscriptions/sealing.ts';
import { fakeAccounts, WEB_URL } from './fake-accounts.ts';
import {
  CLIENTS,
  fakeSubscriptions,
  oauth2Settings,
  oauthService,
  plainService,
  scriptedProvider,
  type FakeSubscriptions,
} from './fake-subscriptions.ts';

const API_URL = 'https://api.test';
const sealer = createSealer(Buffer.alloc(32, 9));
const ADA = { id: 'user-ada', token: 'session-ada' };
const BOB = { id: 'user-bob', token: 'session-bob' };
const other = { ...oauthService, id: 'other', name: 'Other' };

interface Setup {
  app: FastifyInstance;
  store: FakeSubscriptions;
  warnings: object[];
}

async function setup(t: TestContext): Promise<Setup> {
  const accounts = fakeAccounts();
  for (const user of [ADA, BOB]) {
    accounts.sessions.set(hashToken(user.token), {
      userId: user.id,
      expiresAt: new Date(Date.now() + 3_600_000),
    });
  }
  const store = fakeSubscriptions();
  const warnings: object[] = [];
  const connections = createConnections({
    store,
    sealer,
    clients: new Map([...CLIENTS, ['other', { clientId: 'o', clientSecret: 'o' }]]),
    apiUrl: API_URL,
    log: { warn: (details) => warnings.push(details) },
  });
  const app = await buildApp({
    registry: createRegistry([oauthService, other, plainService]),
    accounts,
    subscriptions: { connections, webUrl: WEB_URL },
  });
  t.after(() => app.close());
  return { app, store, warnings };
}

const as = (user: { token: string }) => ({ authorization: `Bearer ${user.token}` });

/** Starts a connection as `user`; returns the consent URL. */
async function connect(app: FastifyInstance, user = ADA, service = 'acme'): Promise<URL> {
  const response = await app.inject({
    method: 'POST',
    url: `/services/${service}/connect`,
    headers: as(user),
  });
  assert.equal(response.statusCode, 200, response.body);
  return new URL(response.json<{ url: string }>().url);
}

function callback(app: FastifyInstance, query: Record<string, string>, service = 'acme') {
  return app.inject({
    method: 'GET',
    url: `/services/${service}/callback?${new URLSearchParams(query).toString()}`,
  });
}

/** Where the callback sent the browser, as its query. */
function landing(response: { statusCode: number; headers: Record<string, unknown> }) {
  assert.equal(response.statusCode, 302);
  const location = new URL(String(response.headers.location));
  assert.equal(location.origin + location.pathname, `${WEB_URL}/services`);
  return Object.fromEntries(location.searchParams);
}

test('connect, consent, callback: the account is connected and its tokens are stored sealed', async (t) => {
  const { app, store } = await setup(t);
  const { calls } = scriptedProvider(t);

  const consent = await connect(app);
  assert.equal(consent.origin + consent.pathname, oauth2Settings.authorizeUrl);
  const state = consent.searchParams.get('state')!;
  assert.equal(consent.searchParams.get('client_id'), 'acme-app');
  assert.equal(consent.searchParams.get('redirect_uri'), `${API_URL}/services/acme/callback`);
  assert.equal(consent.searchParams.get('scope'), 'read write');
  assert.equal(consent.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(
    !store.pending.has(state) && store.pending.has(hashToken(state)),
    'state stored hashed',
  );

  assert.deepEqual(landing(await callback(app, { state, code: 'the-code' })), {
    connected: 'acme',
  });

  const exchange = calls.find((call) => call.url === oauth2Settings.tokenUrl)!;
  assert.equal(exchange.form.code, 'the-code');
  assert.equal(exchange.form.redirect_uri, `${API_URL}/services/acme/callback`);
  const challenge = createHash('sha256').update(exchange.form.code_verifier!).digest('base64url');
  assert.equal(challenge, consent.searchParams.get('code_challenge'), 'the PKCE verifier matches');

  const row = store.rows.get(`${ADA.id}/acme`)!;
  assert.ok(!Buffer.from(row.accessToken).toString('latin1').includes('access-1'), 'ciphertext');
  assert.equal(sealer.open(row.accessToken, tokenPlace(ADA.id, 'acme', 'access')), 'access-1');
  assert.equal(sealer.open(row.refreshToken!, tokenPlace(ADA.id, 'acme', 'refresh')), 'refresh-1');
  assert.deepEqual(row.scopes, ['read', 'write']);

  const listed = await app.inject({ method: 'GET', url: '/subscriptions', headers: as(ADA) });
  assert.equal(listed.statusCode, 200);
  assert.deepEqual(
    listed
      .json<{ service: string; scopes: string[] }[]>()
      .map(({ service, scopes }) => ({ service, scopes })),
    [{ service: 'acme', scopes: ['read', 'write'] }],
  );
  const bobs = await app.inject({ method: 'GET', url: '/subscriptions', headers: as(BOB) });
  assert.deepEqual(bobs.json(), [], 'another user sees none of it');
});

test('a callback with an unknown, reused, expired or missing state connects nothing', async (t) => {
  const { app, store } = await setup(t);
  const { calls } = scriptedProvider(t);
  const invalid = { service: 'acme', error: 'state_invalid' };

  assert.deepEqual(landing(await callback(app, { state: 'made-up', code: 'c' })), invalid);
  assert.deepEqual(landing(await callback(app, { code: 'c' })), invalid);

  const state = (await connect(app)).searchParams.get('state')!;
  assert.deepEqual(landing(await callback(app, { state, code: 'c' })), { connected: 'acme' });
  assert.deepEqual(landing(await callback(app, { state, code: 'c' })), invalid, 'used once');

  const late = (await connect(app)).searchParams.get('state')!;
  store.pending.get(hashToken(late))!.expiresAt = new Date(Date.now() - 1);
  assert.deepEqual(landing(await callback(app, { state: late, code: 'c' })), invalid);

  assert.equal(calls.filter((call) => call.url === oauth2Settings.tokenUrl).length, 1);
});

test('a state started for one Service does not connect another', async (t) => {
  const { app, store } = await setup(t);
  scriptedProvider(t);
  const state = (await connect(app, ADA, 'acme')).searchParams.get('state')!;

  assert.deepEqual(landing(await callback(app, { state, code: 'c' }, 'other')), {
    service: 'other',
    error: 'state_invalid',
  });
  assert.equal(store.rows.size, 0);
});

test('a state started by one user connects that user, whoever opens the callback', async (t) => {
  const { app, store } = await setup(t);
  scriptedProvider(t);
  // Bob sends Ada a callback link with his own state: the tokens land in Bob's account, never in Ada's
  const state = (await connect(app, BOB)).searchParams.get('state')!;
  await callback(app, { state, code: 'bobs-code' });

  assert.deepEqual([...store.rows.keys()], [`${BOB.id}/acme`]);
});

test('a refused consent or a refused code shows an error and stores nothing', async (t) => {
  const { app, store, warnings } = await setup(t);
  scriptedProvider(t, {
    [oauth2Settings.tokenUrl]: () => Response.json({ error: 'invalid_grant' }, { status: 400 }),
  });

  const denied = (await connect(app)).searchParams.get('state')!;
  assert.deepEqual(landing(await callback(app, { state: denied, error: 'access_denied' })), {
    service: 'acme',
    error: 'access_denied',
  });

  const refused = (await connect(app)).searchParams.get('state')!;
  assert.deepEqual(landing(await callback(app, { state: refused, code: 'stale' })), {
    service: 'acme',
    error: 'connection_failed',
  });
  assert.equal(store.rows.size, 0);
  assert.deepEqual(warnings, [{ service: 'acme', reason: 'invalid_grant' }]);
});

test('connecting again replaces the tokens of the same account', async (t) => {
  const { app, store } = await setup(t);
  scriptedProvider(t);
  for (let i = 0; i < 2; i++) {
    const state = (await connect(app)).searchParams.get('state')!;
    await callback(app, { state, code: `code-${i}` });
  }
  assert.equal(store.rows.size, 1);
  const row = store.rows.get(`${ADA.id}/acme`)!;
  assert.equal(sealer.open(row.accessToken, tokenPlace(ADA.id, 'acme', 'access')), 'access-2');
});

test('disconnect deletes the account and revokes its refresh token at the provider', async (t) => {
  const { app, store } = await setup(t);
  const { calls } = scriptedProvider(t);
  const state = (await connect(app)).searchParams.get('state')!;
  await callback(app, { state, code: 'c' });

  const removed = await app.inject({
    method: 'DELETE',
    url: '/subscriptions/acme',
    headers: as(ADA),
  });
  assert.equal(removed.statusCode, 204);
  assert.equal(store.rows.size, 0);
  assert.deepEqual(calls.at(-1), {
    url: oauth2Settings.revokeUrl,
    form: { token: 'refresh-1', token_type_hint: 'refresh_token' },
  });

  const again = await app.inject({
    method: 'DELETE',
    url: '/subscriptions/acme',
    headers: as(ADA),
  });
  assert.equal(again.statusCode, 404);
  assert.equal(again.json<{ code: string }>().code, 'NOT_CONNECTED');
});

test('a provider that refuses the revocation does not stop the disconnection', async (t) => {
  const { app, store, warnings } = await setup(t);
  scriptedProvider(t, { [oauth2Settings.revokeUrl!]: () => new Response(null, { status: 503 }) });
  const state = (await connect(app)).searchParams.get('state')!;
  await callback(app, { state, code: 'c' });

  const removed = await app.inject({
    method: 'DELETE',
    url: '/subscriptions/acme',
    headers: as(ADA),
  });
  assert.equal(removed.statusCode, 204);
  assert.equal(store.rows.size, 0);
  assert.deepEqual(warnings, [{ service: 'acme', reason: 'http_503' }]);
});

test('an unknown Service is 404, a Service with no account 409', async (t) => {
  const { app } = await setup(t);
  scriptedProvider(t);
  const routes = (service: string) =>
    [
      { method: 'POST', url: `/services/${service}/connect`, headers: as(ADA) },
      { method: 'GET', url: `/services/${service}/callback?state=s&code=c` },
      { method: 'DELETE', url: `/subscriptions/${service}`, headers: as(ADA) },
    ] as const;

  for (const [service, status, code] of [
    ['nope', 404, 'SERVICE_NOT_FOUND'],
    ['plain', 409, 'NO_ACCOUNT_NEEDED'],
  ] as const) {
    for (const route of routes(service)) {
      const response = await app.inject(route);
      assert.equal(response.statusCode, status, `${route.method} ${route.url}`);
      assert.equal(response.json<{ code: string }>().code, code);
    }
  }
});

test('connect, list and disconnect need a session; the callback does not', async (t) => {
  const { app } = await setup(t);
  scriptedProvider(t);
  for (const route of [
    { method: 'POST', url: '/services/acme/connect' },
    { method: 'GET', url: '/subscriptions' },
    { method: 'DELETE', url: '/subscriptions/acme' },
  ] as const) {
    assert.equal((await app.inject(route)).statusCode, 401, route.url);
  }
  assert.equal((await callback(app, { state: 's', code: 'c' })).statusCode, 302);
});

test('the callback’s code and state never reach the log', async (t) => {
  const lines: string[] = [];
  const app = await buildApp({
    registry: createRegistry([oauthService]),
    logger: { ...LOGGER, stream: { write: (line: string) => lines.push(line) } },
  });
  t.after(() => app.close());

  await app.inject({ method: 'GET', url: '/services/acme/callback?state=state-xyz&code=code-xyz' });

  assert.ok(
    lines.some((line) => line.includes('/services/acme/callback')),
    'the request is logged',
  );
  assert.ok(!lines.some((line) => line.includes('xyz')), lines.join(''));
});
