// Tests of the webhook a connection can give: stored sealed, reached without the node seeing its URL, then deleted.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NotConnectedError, serviceWebhook } from '../src/engine/run/index.ts';
import { createConnections, type OAuth2Service } from '../src/subscriptions/connections.ts';
import { createCredentials, createWebhooks } from '../src/subscriptions/credentials.ts';
import { createSealer } from '../src/subscriptions/sealing.ts';
import {
  CLIENTS,
  fakeSubscriptions,
  oauth2Settings,
  oauthService,
  PROVIDER,
  scriptedProvider,
} from './fake-subscriptions.ts';

const HOOK = `${PROVIDER}/hooks/1/s3cret`;
const service: OAuth2Service = {
  ...oauthService,
  auth: { ...oauth2Settings, webhook: { urlPrefix: `${PROVIDER}/hooks/` } },
};
const tokenAnswer = (url: string) => () =>
  Response.json({ access_token: 'a', refresh_token: 'r', expires_in: 1, webhook: { url } });

function setup() {
  const store = fakeSubscriptions();
  store.owners.set('wf', 'ada');
  const deps = {
    store,
    sealer: createSealer(Buffer.alloc(32, 7)),
    clients: CLIENTS,
    log: { warn: () => {} },
  };
  const connections = createConnections({ ...deps, webUrl: 'http://web.test' });
  const connect = async () => {
    const url = await connections.start('ada', service);
    return connections.complete('ada', service, {
      state: url.searchParams.get('state')!,
      code: 'code',
    });
  };
  return { store, deps, connections, connect };
}

test('the webhook of a connection is stored sealed and survives a token refresh', async (t) => {
  scriptedProvider(t, { [oauth2Settings.tokenUrl]: tokenAnswer(HOOK) });
  const { store, deps, connect } = setup();
  assert.equal(await connect(), null);
  const sealed = store.rows.get('ada/acme')?.webhook;
  assert.ok(sealed && !Buffer.from(sealed).includes('s3cret'), 'never stored in clear');

  // The token lives one second: this call refreshes it
  await createCredentials(deps)('wf', service);
  assert.equal(await createWebhooks(deps)('wf', service), HOOK);
});

test('a webhook outside the declared prefix connects nothing', async (t) => {
  for (const url of ['https://elsewhere.test/hooks/1/x', `${PROVIDER}/hooks/../steal`]) {
    scriptedProvider(t, { [oauth2Settings.tokenUrl]: tokenAnswer(url) });
    const { store, connect } = setup();
    assert.equal(await connect(), 'connection_failed', url);
    assert.equal(store.rows.size, 0);
  }
});

test('disconnecting deletes the webhook at the provider, and nodes are then refused', async (t) => {
  const { calls } = scriptedProvider(t, { [oauth2Settings.tokenUrl]: tokenAnswer(HOOK) });
  const { deps, connections, connect } = setup();
  await connect();
  await connections.disconnect('ada', service);
  assert.ok(calls.some((call) => call.url === HOOK));
  await assert.rejects(createWebhooks(deps)('wf', service), NotConnectedError);
});

test('ctx.webhook adds the query and hands the node no URL', async (t) => {
  const { calls } = scriptedProvider(t);
  const signal = new AbortController().signal;
  const send = serviceWebhook([PROVIDER], signal, () => Promise.resolve(HOOK));
  const response = await send({ method: 'POST' }, { wait: 'true' });
  assert.equal(calls[0]?.url, `${HOOK}?wait=true`);
  assert.equal(response.url, '');
  assert.equal(await response.text(), 'ok');

  const elsewhere = serviceWebhook(['https://other.test'], signal, () => Promise.resolve(HOOK));
  await assert.rejects(
    elsewhere({}),
    (error: Error) => error.name === 'OriginError' && !error.message.includes('s3cret'),
  );
});
