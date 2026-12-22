// Tests of the workflow routes: create, read, list, edit, delete, enable and disable on their success and failure
// paths, the owner check, and the refusal at save with every problem named.
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts';
import { hashToken } from '../src/api/auth.ts';
import { createRegistry } from '../src/engine/contract/index.ts';
import type { Workflow } from '../src/engine/workflow/index.ts';
import { timer } from '../src/services/timer/index.ts';
import { fakeAccounts } from './fake-accounts.ts';
import { fakeWorkflows, type FakeWorkflows } from './fake-workflows.ts';
import { createTestService } from './fixtures/test-service.ts';

const ADA = { id: 'user-ada', token: 'session-ada' };
const BOB = { id: 'user-bob', token: 'session-bob' };
const bearer = (user: { token: string }) => ({ authorization: `Bearer ${user.token}` });

const document: Workflow = {
  version: 1,
  trigger: { id: 'trigger', type: 'test.tick', params: {} },
  steps: [{ id: 'node_2', type: 'test.echo', params: { text: 'Mail {{ trigger.subject }}' } }],
  condition: null,
};
const body = (name = 'Mail to echo', doc: unknown = document) => ({ name, document: doc });

/** What a route answers, whichever it is; a test reads only the fields of the answer it expects. */
interface Reply {
  id: string;
  name: string;
  enabled: boolean;
  document: Workflow;
  code: string;
  fields: Record<string, string>;
}

interface Setup {
  app: FastifyInstance;
  store: FakeWorkflows;
  ada: Record<string, string>;
  bob: Record<string, string>;
}

async function setup(t: TestContext): Promise<Setup> {
  const accounts = fakeAccounts();
  for (const user of [ADA, BOB]) {
    accounts.sessions.set(hashToken(user.token), {
      userId: user.id,
      expiresAt: new Date(Date.now() + 3_600_000),
    });
  }
  const store = fakeWorkflows();
  const app = await buildApp({
    registry: createRegistry([createTestService().service, timer]),
    accounts,
    workflows: { store },
  });
  t.after(() => app.close());
  return { app, store, ada: bearer(ADA), bob: bearer(BOB) };
}

async function create(s: Setup, who = s.ada, name = 'Mail to echo'): Promise<{ id: string }> {
  const response = await s.app.inject({
    method: 'POST',
    url: '/workflows',
    headers: who,
    payload: body(name),
  });
  assert.equal(response.statusCode, 201, response.body);
  return response.json<Reply>();
}

test('every route needs a session', async (t) => {
  const { app } = await setup(t);
  const id = '019b0000-0000-7000-8000-000000000000';
  for (const [method, url] of [
    ['GET', '/workflows'],
    ['POST', '/workflows'],
    ['GET', `/workflows/${id}`],
    ['PUT', `/workflows/${id}`],
    ['DELETE', `/workflows/${id}`],
    ['POST', `/workflows/${id}/enable`],
    ['POST', `/workflows/${id}/disable`],
  ] as const) {
    const response = await app.inject({ method, url });
    assert.equal(response.statusCode, 401, `${method} ${url}`);
  }
});

test('a workflow is created disabled and read back whole', async (t) => {
  const s = await setup(t);
  const created = await s.app.inject({
    method: 'POST',
    url: '/workflows',
    headers: s.ada,
    payload: body(),
  });
  assert.equal(created.statusCode, 201);
  const workflow = created.json<Reply>();
  assert.equal(workflow.name, 'Mail to echo');
  assert.equal(workflow.enabled, false);
  assert.deepEqual(workflow.document, document);
  assert.equal(s.store.rows.get(workflow.id)?.userId, ADA.id);

  const read = await s.app.inject({
    method: 'GET',
    url: `/workflows/${workflow.id}`,
    headers: s.ada,
  });
  assert.equal(read.statusCode, 200);
  assert.deepEqual(read.json<Reply>(), workflow);
});

test('the list holds the caller’s workflows only, newest first, without their documents', async (t) => {
  const s = await setup(t);
  const first = await create(s, s.ada, 'First');
  const second = await create(s, s.ada, 'Second');
  await create(s, s.bob, 'Bob’s');

  const list = await s.app.inject({ method: 'GET', url: '/workflows', headers: s.ada });
  assert.equal(list.statusCode, 200);
  const rows = list.json<{ id: string; name: string; enabled: boolean }[]>();
  assert.deepEqual(
    rows.map((row) => [row.id, row.name, row.enabled]),
    [
      [second.id, 'Second', false],
      [first.id, 'First', false],
    ],
  );
  assert.ok(rows.every((row) => !('document' in row)));
  // Instead of the document, the node types: enough to show the Services it links
  assert.deepEqual(
    list.json<{ trigger: string; reactions: string[] }[]>().map(({ trigger, reactions }) => ({
      trigger,
      reactions,
    }))[0],
    { trigger: 'test.tick', reactions: ['test.echo'] },
  );

  const empty = await s.app.inject({
    method: 'GET',
    url: '/workflows',
    headers: bearer({ token: 'unknown' }),
  });
  assert.equal(empty.statusCode, 401);
});

test('a listed workflow names each REAction type once, in run order, its condition’s branches included', async (t) => {
  const s = await setup(t);
  const echo = (id: string) => ({ id, type: 'test.echo', params: { text: 'x' } });
  const branched: Workflow = {
    ...document,
    steps: [echo('node_2')],
    condition: {
      left: { node: 'trigger', key: 'size' },
      operator: 'greater_than',
      right: 10,
      then: [{ id: 'node_3', type: 'test.fail', params: { text: 'x' } }],
      else: [echo('node_4')],
    },
  };
  const created = await s.app.inject({
    method: 'POST',
    url: '/workflows',
    headers: s.ada,
    payload: body('Branched', branched),
  });
  assert.equal(created.statusCode, 201, created.body);

  const list = await s.app.inject({ method: 'GET', url: '/workflows', headers: s.ada });
  const [row] = list.json<{ trigger: string; reactions: string[] }[]>();
  assert.deepEqual([row?.trigger, row?.reactions], ['test.tick', ['test.echo', 'test.fail']]);
});

test('a workflow that cannot run is refused with every problem and nothing is saved', async (t) => {
  const s = await setup(t);
  const broken = {
    ...document,
    trigger: { id: 'trigger', type: 'ghost.tick', params: {} },
    steps: [
      { id: 'node_2', type: 'test.echo', params: {} },
      { id: 'node_3', type: 'test.echo', params: { text: '{{ node_9.text }} {{ trigger.nope' } },
    ],
  };
  const response = await s.app.inject({
    method: 'POST',
    url: '/workflows',
    headers: s.ada,
    payload: body('x', broken),
  });
  assert.equal(response.statusCode, 422);
  assert.deepEqual(response.json<Reply>(), {
    code: 'WORKFLOW_INVALID',
    message: 'The workflow cannot run',
    fields: {
      'trigger.type': 'unknown_node_type',
      'steps.0.params.text': 'param_required',
      'steps.1.params.text': 'key_path_unclosed',
    },
  });
  assert.equal(s.store.rows.size, 0);
});

test('each refusal at save names its place: type, parameter, key path, bounds', async (t) => {
  const s = await setup(t);
  const refused = async (change: (w: Workflow) => void) => {
    const workflow = structuredClone(document);
    change(workflow);
    const response = await s.app.inject({
      method: 'POST',
      url: '/workflows',
      headers: s.ada,
      payload: body('x', workflow),
    });
    assert.equal(response.statusCode, 422, response.body);
    return response.json<Reply>().fields;
  };
  assert.deepEqual(
    await refused((w) => {
      w.steps[0]!.type = 'test.nothing';
    }),
    { 'steps.0.type': 'unknown_node_type' },
  );
  assert.deepEqual(
    await refused((w) => {
      w.steps[0]!.params = {};
    }),
    { 'steps.0.params.text': 'param_required' },
  );
  assert.deepEqual(
    await refused((w) => {
      w.steps[0]!.params = { text: '{{ trigger.sender }}' };
    }),
    { 'steps.0.params.text': 'unknown_key' },
  );
  assert.deepEqual(
    await refused((w) => {
      w.steps = [];
    }),
    { steps: 'no_reaction' },
  );
  assert.deepEqual(
    await refused((w) => {
      w.trigger = { id: 'trigger', type: 'timer.every', params: { minutes: 0 } };
      w.steps[0]!.params = { text: 'tick' };
    }),
    { 'trigger.params.minutes': 'out_of_range' },
  );
});

test('a body outside the format is a validation error, never silently trimmed', async (t) => {
  const s = await setup(t);
  const send = (payload: unknown) =>
    s.app.inject({ method: 'POST', url: '/workflows', headers: s.ada, payload: payload as object });

  for (const [why, payload] of [
    ['a second condition field', body('x', { ...document, conditions: [] })],
    ['an unknown version', body('x', { ...document, version: 2 })],
    [
      'a nested condition inside a branch node',
      body('x', {
        ...document,
        condition: {
          left: { node: 'trigger', key: 'subject' },
          operator: 'equals',
          right: 'a',
          then: [{ id: 'node_3', type: 'test.echo', params: { text: 'x' }, condition: {} }],
          else: [],
        },
      }),
    ],
    [
      'a node type that is not <service>.<name>',
      body('x', {
        ...document,
        steps: [{ id: 'node_2', type: 'echo', params: {} }],
      }),
    ],
    ['a missing document', { name: 'x' }],
    ['a blank name', body('   ')],
    ['an extra field', { ...body(), enabled: true }],
  ] as const) {
    const response = await send(payload);
    assert.equal(response.statusCode, 400, why);
    assert.equal(response.json<Reply>().code, 'VALIDATION_FAILED', why);
  }
  assert.equal(s.store.rows.size, 0);
});

test('a parameter keeps its type: a number stays a number, a text stays a text', async (t) => {
  const s = await setup(t);
  const workflow = structuredClone(document);
  workflow.steps[0]!.params = { text: '42', size: 7 };
  const response = await s.app.inject({
    method: 'POST',
    url: '/workflows',
    headers: s.ada,
    payload: body('x', workflow),
  });
  assert.equal(response.statusCode, 201, response.body);
  assert.deepEqual(response.json<Reply>().document.steps[0]?.params, { text: '42', size: 7 });
});

test('a name that PostgreSQL cannot store is refused', async (t) => {
  const s = await setup(t);
  const response = await s.app.inject({
    method: 'POST',
    url: '/workflows',
    headers: s.ada,
    payload: body('a\0b'),
  });
  assert.equal(response.statusCode, 422);
  assert.deepEqual(response.json<Reply>().fields, { name: 'invalid_text' });
});

test('an edit replaces the name and the document, and is checked like a creation', async (t) => {
  const s = await setup(t);
  const { id } = await create(s);
  const edited = structuredClone(document);
  edited.steps[0]!.params = { text: 'Changed' };

  const ok = await s.app.inject({
    method: 'PUT',
    url: `/workflows/${id}`,
    headers: s.ada,
    payload: body('Renamed', edited),
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json<Reply>().name, 'Renamed');
  assert.deepEqual(ok.json<Reply>().document, edited);
  // Only the steps changed: the trigger keeps its cursor
  assert.deepEqual(s.store.resets, []);

  edited.steps[0]!.params = {};
  const refused = await s.app.inject({
    method: 'PUT',
    url: `/workflows/${id}`,
    headers: s.ada,
    payload: body('Again', edited),
  });
  assert.equal(refused.statusCode, 422);
  // The refused edit changed nothing
  assert.equal(s.store.rows.get(id)?.name, 'Renamed');
});

test('editing the trigger resets its state, editing the rest does not', async (t) => {
  const s = await setup(t);
  const { id } = await create(s);
  const retriggered = structuredClone(document);
  retriggered.trigger = { id: 'trigger', type: 'timer.every', params: { minutes: 5 } };
  retriggered.steps[0]!.params = { text: 'tick' };

  const response = await s.app.inject({
    method: 'PUT',
    url: `/workflows/${id}`,
    headers: s.ada,
    payload: body('Tick', retriggered),
  });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(s.store.resets, [id]);
});

test('an enabled workflow stays enabled when it is edited', async (t) => {
  const s = await setup(t);
  const { id } = await create(s);
  await s.app.inject({ method: 'POST', url: `/workflows/${id}/enable`, headers: s.ada });
  const edit = await s.app.inject({
    method: 'PUT',
    url: `/workflows/${id}`,
    headers: s.ada,
    payload: body('Still on'),
  });
  assert.equal(edit.json<Reply>().enabled, true);
});

test('enabling and disabling flip the switch, and repeating either changes nothing', async (t) => {
  const s = await setup(t);
  const { id } = await create(s);
  const call = async (action: 'enable' | 'disable') => {
    const response = await s.app.inject({
      method: 'POST',
      url: `/workflows/${id}/${action}`,
      headers: s.ada,
    });
    assert.equal(response.statusCode, 200);
    return response.json<Reply>();
  };

  assert.equal((await call('disable')).enabled, false);
  assert.equal((await call('enable')).enabled, true);
  // Enabling resets the trigger once, so the first poll skips what happened while it was off
  assert.deepEqual(s.store.resets, [id]);
  assert.equal((await call('enable')).enabled, true);
  assert.deepEqual(s.store.resets, [id]);
  assert.equal((await call('disable')).enabled, false);
  assert.equal((await call('disable')).enabled, false);
});

test('a workflow the registry no longer accepts cannot be enabled, but can still be disabled', async (t) => {
  const s = await setup(t);
  const { id } = await create(s);
  // The server's Services changed since the save: a node type was removed
  s.store.rows.get(id)!.document.steps[0]!.type = 'test.removed';

  const enable = await s.app.inject({
    method: 'POST',
    url: `/workflows/${id}/enable`,
    headers: s.ada,
  });
  assert.equal(enable.statusCode, 422);
  assert.deepEqual(enable.json<Reply>().fields, { 'steps.0.type': 'unknown_node_type' });
  assert.equal(s.store.rows.get(id)?.enabled, false);

  s.store.rows.get(id)!.enabled = true;
  const disable = await s.app.inject({
    method: 'POST',
    url: `/workflows/${id}/disable`,
    headers: s.ada,
  });
  assert.equal(disable.statusCode, 200);
  assert.equal(disable.json<Reply>().enabled, false);
});

test('a workflow is deleted, then gone', async (t) => {
  const s = await setup(t);
  const { id } = await create(s);
  const removed = await s.app.inject({
    method: 'DELETE',
    url: `/workflows/${id}`,
    headers: s.ada,
  });
  assert.equal(removed.statusCode, 204);
  assert.equal(removed.body, '');

  for (const [method, url] of [
    ['GET', `/workflows/${id}`],
    ['DELETE', `/workflows/${id}`],
    ['POST', `/workflows/${id}/enable`],
    ['POST', `/workflows/${id}/disable`],
  ] as const) {
    const response = await s.app.inject({ method, url, headers: s.ada });
    assert.equal(response.statusCode, 404, `${method} ${url}`);
    assert.equal(response.json<Reply>().code, 'WORKFLOW_NOT_FOUND');
  }
  const put = await s.app.inject({
    method: 'PUT',
    url: `/workflows/${id}`,
    headers: s.ada,
    payload: body(),
  });
  assert.equal(put.statusCode, 404);
});

test('another user’s workflow is as good as absent, whatever the route', async (t) => {
  const s = await setup(t);
  const { id } = await create(s);

  for (const [method, url, payload] of [
    ['GET', `/workflows/${id}`, undefined],
    ['PUT', `/workflows/${id}`, body('Mine now')],
    ['DELETE', `/workflows/${id}`, undefined],
    ['POST', `/workflows/${id}/enable`, undefined],
    ['POST', `/workflows/${id}/disable`, undefined],
  ] as const) {
    const response = await s.app.inject({ method, url, headers: s.bob, payload });
    assert.equal(response.statusCode, 404, `${method} ${url}`);
  }
  const row = s.store.rows.get(id);
  assert.equal(row?.name, 'Mail to echo');
  assert.equal(row?.enabled, false);
});

test('an id that is not a UUID is a validation error', async (t) => {
  const { app, ada } = await setup(t);
  const response = await app.inject({ method: 'GET', url: '/workflows/7', headers: ada });
  assert.equal(response.statusCode, 400);
  assert.equal(response.json<Reply>().code, 'VALIDATION_FAILED');
});
