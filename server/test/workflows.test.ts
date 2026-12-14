// Tests of the workflow routes: the caller's workflows only, and a workflow that cannot run refused with every faulty place.
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { buildApp } from '../src/app.ts';
import { hashToken } from '../src/api/auth.ts';
import type { ApiError } from '../src/api/errors.ts';
import { createRegistry } from '../src/engine/contract/index.ts';
import type { Workflow } from '../src/engine/workflow/index.ts';
import { fakeAccounts } from './fake-accounts.ts';
import { fakeWorkflows } from './fake-workflows.ts';
import { createTestService } from './fixtures/test-service.ts';

const registry = createRegistry([createTestService().service]);

const ADA = 'token-ada';
const BOB = 'token-bob';

const document: Workflow = {
  version: 1,
  trigger: { id: 'trigger', type: 'test.tick', params: {} },
  steps: [{ id: 'node_2', type: 'test.echo', params: { text: 'Mail: {{ trigger.subject }}' } }],
  condition: null,
};

interface View {
  id: string;
  name: string;
  enabled: boolean;
  document: Workflow;
}

/** The app with two users, Ada and Bob, each holding a session. */
async function setup(t: TestContext) {
  const accounts = fakeAccounts();
  for (const [id, token] of [
    ['u-ada', ADA],
    ['u-bob', BOB],
  ] as const) {
    accounts.users.set(id, {
      id,
      email: `${id}@example.com`,
      passwordHash: '',
      confirmedAt: new Date(),
    });
    accounts.sessions.set(hashToken(token), {
      userId: id,
      expiresAt: new Date(Date.now() + 60_000),
    });
  }
  const workflows = fakeWorkflows();
  const app = await buildApp({ registry, accounts, workflows });
  t.after(() => app.close());

  const call = (
    token: string | null,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    payload?: object,
  ) =>
    app.inject({
      method,
      url,
      ...(payload && { payload }),
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  /** Ada creates a workflow and gets its view. */
  const create = async (body: object = { name: 'Morning', document }) => {
    const response = await call(ADA, 'POST', '/workflows', body);
    assert.equal(response.statusCode, 201);
    return response.json<View>();
  };
  return { call, create, workflows };
}

test('every workflow route needs a session', async (t) => {
  const { call } = await setup(t);
  const id = '018f0000-0000-7000-8000-000000000000';

  for (const [method, url] of [
    ['GET', '/workflows'],
    ['POST', '/workflows'],
    ['GET', `/workflows/${id}`],
    ['PUT', `/workflows/${id}`],
    ['DELETE', `/workflows/${id}`],
    ['POST', `/workflows/${id}/enable`],
    ['POST', `/workflows/${id}/disable`],
  ] as const) {
    const response = await call(null, method, url);
    assert.equal(response.statusCode, 401, `${method} ${url}`);
  }
});

test('a created workflow is saved disabled, then read and listed', async (t) => {
  const { call, create } = await setup(t);

  const created = await create();

  assert.equal(created.enabled, false);
  assert.deepEqual(created.document, document);
  assert.deepEqual((await call(ADA, 'GET', `/workflows/${created.id}`)).json(), created);
  assert.deepEqual((await call(ADA, 'GET', '/workflows')).json(), [created]);
});

test('a workflow that cannot run is refused with 422 and every faulty place', async (t) => {
  const { call, workflows } = await setup(t);
  const broken: Workflow = {
    ...document,
    steps: [
      // An unknown node type, a missing parameter and a key path to a key nobody publishes
      { id: 'node_2', type: 'test.nothing', params: {} },
      { id: 'node_3', type: 'test.echo', params: {} },
      { id: 'node_4', type: 'test.echo', params: { text: '{{ trigger.body }}' } },
    ],
  };

  const response = await call(ADA, 'POST', '/workflows', { name: 'Broken', document: broken });

  assert.equal(response.statusCode, 422);
  assert.deepEqual(response.json<ApiError>(), {
    code: 'WORKFLOW_INVALID',
    message: 'The workflow cannot run: see fields',
    fields: {
      'steps.0.type': 'unknown_node_type',
      'steps.1.params.text': 'param_required',
      'steps.2.params.text': 'unknown_key',
    },
  });
  // Nothing was saved
  assert.deepEqual(await workflows.list('u-ada'), []);
});

test('a number and a yes/no stay what they are: no conversion to text', async (t) => {
  const { call } = await setup(t);
  const numbers: Workflow = {
    ...document,
    steps: [{ id: 'node_2', type: 'test.echo', params: { text: 'hi', size: 5 } }],
    // A condition on a number: `right` is a number, compared with the trigger's `size`
    condition: {
      left: { node: 'trigger', key: 'size' },
      operator: 'greater_than',
      right: 3,
      then: [{ id: 'node_3', type: 'test.echo', params: { text: 'big', size: 1.5 } }],
      else: [],
    },
  };

  const response = await call(ADA, 'POST', '/workflows', { name: 'Numbers', document: numbers });

  assert.equal(response.statusCode, 201, response.body);
  assert.deepEqual(response.json<View>().document, numbers);
});

test('a name needs a visible character and no NUL; a text parameter no NUL', async (t) => {
  const { call } = await setup(t);
  const withText = (text: string): Workflow => ({
    ...document,
    steps: [{ id: 'node_2', type: 'test.echo', params: { text } }],
  });

  for (const name of ['', '   ', '\n\t', 'a\u0000b']) {
    const response = await call(ADA, 'POST', '/workflows', { name, document });
    assert.equal(response.statusCode, 400, JSON.stringify(name));
  }
  const nul = await call(ADA, 'POST', '/workflows', { name: 'x', document: withText('a\u0000b') });
  assert.equal(nul.statusCode, 400);
  // A name with spaces around a visible character is fine
  assert.equal((await call(ADA, 'POST', '/workflows', { name: ' a ', document })).statusCode, 201);
});

test('half a surrogate pair is refused in a name and a text; a whole emoji is kept', async (t) => {
  const { call } = await setup(t);
  const withText = (text: string): Workflow => ({
    ...document,
    steps: [{ id: 'node_2', type: 'test.echo', params: { text } }],
  });

  // A high half alone, a low half alone, and the two the wrong way round
  for (const broken of ['a\ud800b', 'a\udc00b', '\udc00\ud800']) {
    const named = await call(ADA, 'POST', '/workflows', { name: broken, document });
    assert.equal(named.statusCode, 400, JSON.stringify(broken));
    const texted = await call(ADA, 'POST', '/workflows', {
      name: 'x',
      document: withText(broken),
    });
    assert.equal(texted.statusCode, 400, JSON.stringify(broken));
  }
  const emoji = await call(ADA, 'POST', '/workflows', {
    name: '🚀',
    document: withText('Sent 🚀'),
  });
  assert.equal(emoji.statusCode, 201);
});

test('a document over the limits is refused before the save check', async (t) => {
  const { call } = await setup(t);
  const step = (n: number) => ({ id: `node_${n}`, type: 'test.echo', params: { text: 'hi' } });

  const tooMany = { ...document, steps: Array.from({ length: 51 }, (_, i) => step(i + 2)) };
  const tooLong = { ...document, steps: [{ ...step(2), params: { text: 'x'.repeat(2001) } }] };
  const atLimit = { ...document, steps: Array.from({ length: 50 }, (_, i) => step(i + 2)) };

  assert.equal(
    (await call(ADA, 'POST', '/workflows', { name: 'a', document: tooMany })).statusCode,
    400,
  );
  assert.equal(
    (await call(ADA, 'POST', '/workflows', { name: 'a', document: tooLong })).statusCode,
    400,
  );
  assert.equal(
    (await call(ADA, 'POST', '/workflows', { name: 'a', document: atLimit })).statusCode,
    201,
  );
});

test('a workflow with no reaction is refused', async (t) => {
  const { call } = await setup(t);

  const response = await call(ADA, 'POST', '/workflows', {
    name: 'Empty',
    document: { ...document, steps: [] },
  });

  assert.equal(response.statusCode, 422);
  assert.deepEqual(response.json<ApiError>().fields, { steps: 'no_reaction' });
});

test('a body outside the format is refused with 400, never saved', async (t) => {
  const { call, workflows } = await setup(t);

  const cases: [string, object][] = [
    ['no name', { document }],
    ['an empty name', { name: '', document }],
    ['a second condition', { name: 'x', document: { ...document, conditions: [] } }],
    ['an unknown version', { name: 'x', document: { ...document, version: 2 } }],
    ['an extra field', { name: 'x', document, owner: 'u-bob' }],
  ];
  for (const [why, body] of cases) {
    const response = await call(ADA, 'POST', '/workflows', body);
    assert.equal(response.statusCode, 400, why);
    assert.equal(response.json<ApiError>().code, 'VALIDATION_FAILED', why);
  }
  assert.deepEqual(await workflows.list('u-ada'), []);
});

test("another user's workflow is a 404 on every route, and stays untouched", async (t) => {
  const { call, create, workflows } = await setup(t);
  const { id } = await create();
  const body = { name: 'Mine now', document };

  for (const [method, url, payload] of [
    ['GET', `/workflows/${id}`],
    ['PUT', `/workflows/${id}`, body],
    ['DELETE', `/workflows/${id}`],
    ['POST', `/workflows/${id}/enable`],
    ['POST', `/workflows/${id}/disable`],
  ] as const) {
    const response = await call(BOB, method, url, payload);
    assert.equal(response.statusCode, 404, `${method} ${url}`);
    assert.equal(response.json<ApiError>().code, 'WORKFLOW_NOT_FOUND');
  }
  assert.deepEqual((await call(BOB, 'GET', '/workflows')).json(), []);
  assert.equal((await workflows.get('u-ada', id))?.name, 'Morning');
  assert.equal((await workflows.get('u-ada', id))?.enabled, false);
});

test('an id that is not a UUID is a 400, not a server error', async (t) => {
  const { call } = await setup(t);

  const response = await call(ADA, 'GET', '/workflows/not-a-uuid');

  assert.equal(response.statusCode, 400);
});

test('an unknown id is a 404', async (t) => {
  const { call } = await setup(t);

  const response = await call(ADA, 'GET', '/workflows/018f0000-0000-7000-8000-000000000000');

  assert.equal(response.statusCode, 404);
});

test('an edit replaces the name and the document and keeps the id and the switch', async (t) => {
  const { call, create } = await setup(t);
  const { id } = await create();
  await call(ADA, 'POST', `/workflows/${id}/enable`);

  const response = await call(ADA, 'PUT', `/workflows/${id}`, {
    name: 'Evening',
    document: { ...document, steps: [{ id: 'node_2', type: 'test.echo', params: { text: 'hi' } }] },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.json<View>().name, 'Evening');
  assert.equal(response.json<View>().id, id);
  assert.equal(response.json<View>().enabled, true);
  assert.deepEqual(response.json<View>().document.steps[0]?.params, { text: 'hi' });
});

test('an edit that cannot run is refused and leaves the workflow as it was', async (t) => {
  const { call, create } = await setup(t);
  const { id } = await create();

  const response = await call(ADA, 'PUT', `/workflows/${id}`, {
    name: 'Broken',
    document: { ...document, trigger: { ...document.trigger, type: 'test.nothing' } },
  });

  assert.equal(response.statusCode, 422);
  assert.deepEqual(response.json<ApiError>().fields, { 'trigger.type': 'unknown_node_type' });
  const stored = (await call(ADA, 'GET', `/workflows/${id}`)).json<View>();
  assert.equal(stored.name, 'Morning');
  assert.deepEqual(stored.document, document);
});

test('switching on and off keeps the workflow, and switching on makes the next poll a first poll', async (t) => {
  const { call, create, workflows } = await setup(t);
  const { id } = await create();

  const on = await call(ADA, 'POST', `/workflows/${id}/enable`);
  assert.equal(on.json<View>().enabled, true);
  assert.deepEqual(workflows.resets, [id]);

  // Already on: nothing to reset
  await call(ADA, 'POST', `/workflows/${id}/enable`);
  assert.deepEqual(workflows.resets, [id]);

  const off = await call(ADA, 'POST', `/workflows/${id}/disable`);
  assert.equal(off.json<View>().enabled, false);
  assert.deepEqual((await call(ADA, 'GET', `/workflows/${id}`)).json<View>().document, document);
});

test('enabling checks the workflow again: a node type that left the Services refuses it', async (t) => {
  const { call, workflows } = await setup(t);
  // Saved when the Service still offered this node type; the registry of today no longer does
  const stale = await workflows.create('u-ada', 'Old', {
    ...document,
    steps: [{ id: 'node_2', type: 'gone.removed', params: {} }],
  });

  const response = await call(ADA, 'POST', `/workflows/${stale.id}/enable`);

  assert.equal(response.statusCode, 422);
  assert.deepEqual(response.json<ApiError>().fields, { 'steps.0.type': 'unknown_node_type' });
  assert.equal((await workflows.get('u-ada', stale.id))?.enabled, false);
  // It can still be switched off: only switching on needs a workflow that can run
  assert.equal((await call(ADA, 'POST', `/workflows/${stale.id}/disable`)).statusCode, 200);
});

test('a deleted workflow is gone', async (t) => {
  const { call, create } = await setup(t);
  const { id } = await create();

  const response = await call(ADA, 'DELETE', `/workflows/${id}`);

  assert.equal(response.statusCode, 204);
  assert.equal(response.body, '');
  assert.equal((await call(ADA, 'GET', `/workflows/${id}`)).statusCode, 404);
  assert.equal((await call(ADA, 'DELETE', `/workflows/${id}`)).statusCode, 404);
});
