// Tests of the executor: a workflow of test-only nodes runs from its trigger to its end, and the first failure stops it.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import {
  createRegistry,
  defineReaction,
  type ServiceDefinition,
  type Value,
} from '../src/engine/contract/index.ts';
import { executeRun, type Credentials } from '../src/engine/run/index.ts';
import type { NodeInstance, Workflow } from '../src/engine/workflow/index.ts';
import { createMemoryStore } from '../src/engine/hooks/index.ts';
import { createTestService } from './fixtures/test-service.ts';

const node = (id: string, type: string, params: Record<string, Value>): NodeInstance => ({
  id,
  type: `test.${type}`,
  params,
});
const echo = (id: string, text: string, more: Record<string, Value> = {}) =>
  node(id, 'echo', { text, ...more });

const workflow = (steps: NodeInstance[], condition: Workflow['condition'] = null): Workflow => ({
  version: 1,
  trigger: { id: 'trigger', type: 'test.tick', params: {} },
  steps,
  condition,
});

/** Records one event for `document` and runs it, as the two loops will. */
async function runOnce(
  document: Workflow,
  outputs: Record<string, Value> = { subject: 'Your Invoice', size: 3 },
  timeoutMs?: number,
) {
  const fixture = createTestService();
  const registry = createRegistry([fixture.service]);
  const store = createMemoryStore();
  store.putWorkflow('wf', document);
  const [workflow] = await store.enabledWorkflows();
  await store.recordEvents(workflow!, [{ key: 'event-1', outputs }], '1');
  const queued = await store.takeWaitingRun();
  assert.ok(queued);
  const failure = await executeRun(queued, { registry, store, timeoutMs });
  const [run] = store.runs();
  assert.ok(run);
  const step = (id: string) => run.steps.find((s) => s.nodeId === id);
  return { failure, run, step, store, fixture };
}

test('a trigger, four reactions and a condition run in order, passing values on', async () => {
  const document = workflow(
    [
      echo('node_2', 'Mail: {{ trigger.subject }}'),
      echo('node_3', '{{ node_2.text }} ({{ trigger.size }} files)', {
        size: '{{ trigger.size }}',
      }),
      echo('node_4', 'third'),
      echo('node_5', 'fourth'),
    ],
    {
      left: { node: 'trigger', key: 'subject' },
      operator: 'contains',
      right: 'invoice',
      then: [echo('node_6', 'then: {{ node_3.text }}')],
      else: [echo('node_7', 'else')],
    },
  );
  const { failure, run, step, fixture } = await runOnce(document);

  assert.equal(failure, null);
  assert.equal(run.status, 'succeeded');
  assert.deepEqual(
    run.steps.map((s) => s.nodeId),
    ['trigger', 'node_2', 'node_3', 'node_4', 'node_5', 'node_6'],
  );
  assert.deepEqual(step('node_3')?.outputs, { text: 'Mail: Your Invoice (3 files)', size: 3 });
  assert.deepEqual(step('node_6')?.outputs, { text: 'then: Mail: Your Invoice (3 files)' });
  assert.deepEqual(step('node_2')?.logs, ['echo Mail: Your Invoice']);
  // The key a Service uses to refuse a duplicate: the same on a retry of the same step
  assert.equal(fixture.echoed[0]?.idempotencyKey, `${run.id}:node_2`);
});

test('a condition that does not hold runs the other branch only', async () => {
  const document = workflow([], {
    left: { node: 'trigger', key: 'size' },
    operator: 'greater_than',
    right: 10,
    then: [echo('node_2', 'big')],
    else: [echo('node_3', 'small')],
  });
  const { run } = await runOnce(document);

  assert.deepEqual(
    run.steps.map((s) => s.nodeId),
    ['trigger', 'node_3'],
  );
});

test('a failing node stops the run: later steps and the condition do not run', async () => {
  const document = workflow(
    [echo('node_2', 'a'), node('node_3', 'fail', { text: 'b' }), echo('node_4', 'c')],
    {
      left: { node: 'trigger', key: 'size' },
      operator: 'equals',
      right: 3,
      then: [echo('node_5', 'then')],
      else: [],
    },
  );
  const { failure, run, step } = await runOnce(document);

  assert.deepEqual(failure, {
    code: 'node_failed',
    node: 'node_3',
    message: 'the Service refused: 403',
  });
  assert.equal(run.status, 'failed');
  assert.equal(step('node_3')?.status, 'failed');
  assert.equal(step('node_4'), undefined);
  assert.equal(step('node_5'), undefined);
});

test('a value missing at run time fails the node that needs it, naming the key', async () => {
  const { failure } = await runOnce(workflow([echo('node_2', 'copy to {{ trigger.cc }}')]));

  assert.deepEqual(failure, {
    code: 'missing_value',
    node: 'node_2',
    message: 'no value for {{ trigger.cc }}',
  });
});

test('a condition whose value is missing stops the run before either branch', async () => {
  const document = workflow([echo('node_2', 'a')], {
    left: { node: 'trigger', key: 'cc' },
    operator: 'equals',
    right: 'x',
    then: [echo('node_3', 'then')],
    else: [echo('node_4', 'else')],
  });
  const { failure, run } = await runOnce(document);

  assert.equal(failure?.code, 'missing_value');
  assert.equal(failure?.node, 'condition');
  assert.deepEqual(
    run.steps.map((s) => s.nodeId),
    ['trigger', 'node_2'],
  );
});

test('a workflow out of step with the registry fails as outdated and is disabled', async () => {
  for (const [why, document] of [
    ['an unknown node type', workflow([node('node_2', 'gone', { text: 'a' })])],
    [
      'a REAction in the trigger slot',
      { ...workflow([echo('node_2', 'a')]), trigger: node('trigger', 'echo', {}) },
    ],
    ['a required parameter missing', workflow([node('node_2', 'echo', {})])],
  ] as const) {
    const { failure, run, store } = await runOnce(document);

    assert.equal(failure?.code, 'workflow_outdated', why);
    assert.equal(run.steps.length, 1, why);
    assert.equal(store.isEnabled('wf'), false, why);
  }
});

test('a node returning an output against its declaration fails the step', async () => {
  const { failure } = await runOnce(workflow([node('node_2', 'bad', { text: 'a' })]));

  assert.deepEqual(failure, {
    code: 'invalid_output',
    node: 'node_2',
    message: 'output text is not a string',
  });
});

test('a node that never answers fails at its deadline', async () => {
  const { failure } = await runOnce(
    workflow([node('node_2', 'hang', { text: 'a' })]),
    undefined,
    20,
  );

  assert.equal(failure?.code, 'node_timeout');
  assert.equal(failure?.node, 'node_2');
});

test('a node of an OAuth2 Service acts with its owner’s token, and fails as not_connected without one', async (t) => {
  t.after(() => mock.restoreAll());
  const sent: (string | null)[] = [];
  mock.method(globalThis, 'fetch', (_url: URL, init: RequestInit) => {
    sent.push(new Headers(init.headers).get('authorization'));
    return Promise.resolve(Response.json({ login: 'ada' }));
  });
  const label = { en: 'Who am I', fr: 'Qui suis-je' };
  const acme: ServiceDefinition = {
    id: 'acme',
    name: 'Acme',
    description: label,
    auth: {
      kind: 'oauth2',
      authorizeUrl: 'https://acme.test/authorize',
      tokenUrl: 'https://acme.test/token',
      scopes: [],
    },
    origins: ['https://api.acme.test'],
    actions: [],
    reactions: [
      defineReaction({
        name: 'whoami',
        label,
        description: label,
        params: {},
        outputs: { login: { type: 'string', label } },
        run: async (ctx) => {
          const response = await ctx.fetch('https://api.acme.test/user', { signal: ctx.signal });
          return { login: String(((await response.json()) as { login: unknown }).login) };
        },
      }),
    ],
  };
  const fixture = createTestService();
  const registry = createRegistry([fixture.service, acme]);
  const document = workflow([{ id: 'node_2', type: 'acme.whoami', params: {} }]);

  const runWith = async (credentials?: Credentials) => {
    const store = createMemoryStore();
    store.putWorkflow('wf', document);
    const [workflow] = await store.enabledWorkflows();
    await store.recordEvents(workflow!, [{ key: 'e', outputs: { subject: 's', size: 1 } }], '1');
    const queued = await store.takeWaitingRun();
    return { failure: await executeRun(queued!, { registry, store, credentials }), store };
  };

  const asked: string[] = [];
  const owner: Credentials = (workflowId, service) => {
    asked.push(`${workflowId}/${service.id}`);
    return Promise.resolve('ada-token');
  };
  const connected = await runWith(owner);
  assert.equal(connected.failure, null);
  assert.deepEqual(connected.store.runs()[0]?.steps[1]?.outputs, { login: 'ada' });
  assert.deepEqual(sent, ['Bearer ada-token']);
  assert.deepEqual(asked, ['wf/acme'], 'the token of the workflow’s owner, for this Service');

  const disconnected = await runWith();
  assert.deepEqual(disconnected.failure, {
    code: 'not_connected',
    node: 'node_2',
    message: 'connect the Acme account again',
  });
  assert.equal(sent.length, 1, 'no request without a token');
});
