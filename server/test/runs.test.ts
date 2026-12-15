// Tests of the run history routes: a workflow's runs by pages, one run in full, only to the workflow's owner, never a
// token. The stores' side of the history: engine-store.test.ts.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mock, test, type TestContext } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts';
import { hashToken } from '../src/api/auth.ts';
import {
  createRegistry,
  defineReaction,
  type ServiceDefinition,
} from '../src/engine/contract/index.ts';
import { executeRun, type Credentials } from '../src/engine/run/index.ts';
import type { Workflow } from '../src/engine/workflow/index.ts';
import { fakeAccounts } from './fake-accounts.ts';
import { createMemoryHistory } from './fixtures/memory-history.ts';
import { createMemoryStore, type MemoryStore } from './fixtures/memory-store.ts';
import { createTestService } from './fixtures/test-service.ts';

const ADA = { id: randomUUID(), token: 'session-ada' };
const BOB = { id: randomUUID(), token: 'session-bob' };
const TOKEN = 'ada-secret-token';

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

const workflow = (steps: Workflow['steps']): Workflow => ({
  version: 1,
  trigger: { id: 'trigger', type: 'test.tick', params: {} },
  steps,
  condition: null,
});
const echo = workflow([
  { id: 'node_2', type: 'test.echo', params: { text: 'Got {{ trigger.subject }}' } },
]);

interface Setup {
  app: FastifyInstance;
  /** Adds a workflow of Ada's and runs it once per subject; returns its id. */
  run: (document: Workflow, subjects: string[], credentials?: Credentials) => Promise<string>;
  store: MemoryStore;
}

async function setup(t: TestContext): Promise<Setup> {
  const accounts = fakeAccounts();
  for (const user of [ADA, BOB]) {
    accounts.sessions.set(hashToken(user.token), {
      userId: user.id,
      expiresAt: new Date(Date.now() + 3_600_000),
    });
  }
  const store = createMemoryStore();
  const owners = new Map<string, string>();
  const history = createMemoryHistory(store, (id) => owners.get(id) ?? null);
  const app = await buildApp({ registry, accounts, runs: { history } });
  t.after(() => app.close());

  return {
    app,
    store,
    async run(document, subjects, credentials) {
      const id = randomUUID();
      owners.set(id, ADA.id);
      store.putWorkflow(id, document);
      const polled = (await store.enabledWorkflows()).find((candidate) => candidate.id === id)!;
      for (const [index, subject] of subjects.entries()) {
        const event = { key: `${id}-${index}`, outputs: { subject, size: 1 } };
        await store.recordEvents(polled, [event], String(index));
        const queued = await store.takeWaitingRun();
        await executeRun(queued!, { registry, store, ...(credentials && { credentials }) });
      }
      return id;
    },
  };
}

const get = (app: FastifyInstance, url: string, user: { token: string } | null = ADA) =>
  app.inject({
    method: 'GET',
    url,
    headers: user ? { authorization: `Bearer ${user.token}` } : {},
  });

interface RunJson {
  id: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
}

test('a workflow’s runs come newest first, by pages', async (t) => {
  const { app, run } = await setup(t);
  const id = await run(echo, ['first', 'second', 'third']);

  const first = await get(app, `/workflows/${id}/runs?limit=2`);
  assert.equal(first.statusCode, 200, first.body);
  const page = first.json<{ runs: RunJson[]; next: string | null }>();
  assert.equal(page.runs.length, 2);
  assert.ok(page.next);

  const second = await get(app, `/workflows/${id}/runs?limit=2&before=${page.next}`);
  const rest = second.json<{ runs: RunJson[]; next: string | null }>();
  assert.equal(rest.runs.length, 1);
  assert.equal(rest.next, null);

  const runs = [...page.runs, ...rest.runs];
  assert.ok(runs.every((r) => r.status === 'succeeded' && !Number.isNaN(Date.parse(r.startedAt))));
  const oldest = await get(app, `/runs/${runs[2]!.id}`);
  const trigger = oldest.json<{ steps: { outputs: unknown }[] }>().steps[0];
  assert.deepEqual(
    trigger?.outputs,
    { subject: 'first', size: 1 },
    'the last run listed is the first one',
  );
});

test('one run shows the workflow it ran, the trigger’s values and each step', async (t) => {
  const { app, run, store } = await setup(t);
  const failing = workflow([
    { id: 'node_2', type: 'test.echo', params: { text: 'Got {{ trigger.subject }}' } },
    { id: 'node_3', type: 'test.fail', params: { text: 'x' } },
  ]);
  await run(failing, ['Invoice']);
  const runId = store.runs()[0]!.id;

  const response = await get(app, `/runs/${runId}`);
  assert.equal(response.statusCode, 200, response.body);
  const body = response.json<{
    document: Workflow;
    status: string;
    failure: unknown;
    finishedAt: string | null;
    steps: { nodeId: string; status: string; outputs: unknown; error: string | null }[];
  }>();
  assert.deepEqual(body.document, failing);
  assert.equal(body.status, 'failed');
  assert.deepEqual(body.failure, {
    code: 'node_failed',
    node: 'node_3',
    message: 'the Service refused: 403',
  });
  assert.ok(body.finishedAt);
  assert.deepEqual(
    body.steps.map(({ nodeId, status, outputs, error }) => ({ nodeId, status, outputs, error })),
    [
      {
        nodeId: 'trigger',
        status: 'succeeded',
        outputs: { subject: 'Invoice', size: 1 },
        error: null,
      },
      { nodeId: 'node_2', status: 'succeeded', outputs: { text: 'Got Invoice' }, error: null },
      { nodeId: 'node_3', status: 'failed', outputs: null, error: 'the Service refused: 403' },
    ],
  );
});

test('another user’s workflow or run is not found, and nobody’s without a session', async (t) => {
  const { app, run, store } = await setup(t);
  const id = await run(echo, ['mine']);
  const runId = store.runs()[0]!.id;

  const runs = await get(app, `/workflows/${id}/runs`, BOB);
  assert.equal(runs.statusCode, 404);
  assert.equal(runs.json<{ code: string }>().code, 'WORKFLOW_NOT_FOUND');
  const one = await get(app, `/runs/${runId}`, BOB);
  assert.equal(one.statusCode, 404);
  assert.equal(one.json<{ code: string }>().code, 'RUN_NOT_FOUND');

  assert.equal((await get(app, `/runs/${randomUUID()}`)).statusCode, 404);
  assert.equal((await get(app, `/runs/${runId}`, null)).statusCode, 401);
});

test('a malformed id or page size is refused', async (t) => {
  const { app, run } = await setup(t);
  const id = await run(echo, []);

  for (const url of [
    '/runs/not-a-uuid',
    '/workflows/not-a-uuid/runs',
    `/workflows/${id}/runs?limit=0`,
    `/workflows/${id}/runs?limit=101`,
    `/workflows/${id}/runs?before=nope`,
  ]) {
    const response = await get(app, url);
    assert.equal(response.statusCode, 400, url);
    assert.equal(response.json<{ code: string }>().code, 'VALIDATION_FAILED', url);
  }
});

test('a run of an OAuth2 Service never shows the owner’s token', async (t) => {
  t.after(() => mock.restoreAll());
  const sent: (string | null)[] = [];
  mock.method(globalThis, 'fetch', (_url: URL, init: RequestInit) => {
    sent.push(new Headers(init.headers).get('authorization'));
    return Promise.resolve(Response.json({ login: 'ada' }));
  });
  const { app, run, store } = await setup(t);
  const id = await run(workflow([{ id: 'node_2', type: 'acme.whoami', params: {} }]), ['who'], () =>
    Promise.resolve(TOKEN),
  );
  assert.deepEqual(sent, [`Bearer ${TOKEN}`], 'the node did use the token');

  const list = await get(app, `/workflows/${id}/runs`);
  const one = await get(app, `/runs/${store.runs()[0]!.id}`);
  assert.equal(one.json<{ status: string }>().status, 'succeeded');
  for (const response of [list, one]) assert.ok(!response.body.includes(TOKEN));
});
