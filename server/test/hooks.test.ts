// Tests of the hook loop and the run loop: workflows run with no client open, once per event, whatever else fails.
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { mock, test } from 'node:test';
import type { Workflow } from '../src/engine/workflow/index.ts';
import { createEngine, type EngineLog } from '../src/engine/hooks/index.ts';
import { createMemoryStore } from './fixtures/memory-store.ts';
import {
  createRegistry,
  defineAction,
  type ServiceDefinition,
} from '../src/engine/contract/index.ts';
import { createTestService, type TestService } from './fixtures/test-service.ts';

const workflowOf = (service: string): Workflow => ({
  version: 1,
  trigger: { id: 'trigger', type: `${service}.tick`, params: {} },
  steps: [{ id: 'node_2', type: `${service}.echo`, params: { text: 'Got {{ trigger.subject }}' } }],
  condition: null,
});

const event = (key: string, subject = `subject ${key}`) => ({ key, outputs: { subject, size: 1 } });

function setup(...fixtures: TestService[]) {
  const all = fixtures.length > 0 ? fixtures : [createTestService()];
  const store = createMemoryStore();
  const warnings: string[] = [];
  const log: EngineLog = { info: () => {}, warn: (_details, message) => warnings.push(message) };
  const engine = createEngine({ registry: createRegistry(all.map((f) => f.service)), store, log });
  return { engine, store, warnings, fixture: all[0]! };
}

test('the first poll only marks now; each later event runs its workflow once', async () => {
  const { engine, store, fixture } = setup();
  store.putWorkflow('wf', workflowOf('test'));

  fixture.queue(event('old'));
  await engine.tick();
  assert.deepEqual(store.runs(), [], 'an event from before the workflow was enabled never runs');

  fixture.queue(event('e1'), event('e2'));
  await engine.tick();
  // The same occurrence polled again, as a Service that cannot filter by cursor would return it
  fixture.queue(event('e2'), event('e3'));
  await engine.tick();

  assert.deepEqual(fixture.polls, [null, '0', '2']);
  assert.deepEqual(
    store.runs().map((r) => [r.status, r.steps[1]?.outputs?.text]),
    [
      ['succeeded', 'Got subject e1'],
      ['succeeded', 'Got subject e2'],
      ['succeeded', 'Got subject e3'],
    ],
  );
});

test('a trigger that fails does not stop the other workflows', async () => {
  const a = createTestService('a');
  const b = createTestService('b');
  const { engine, store, warnings } = setup(a, b);
  store.putWorkflow('wf-a', workflowOf('a'));
  store.putWorkflow('wf-b', workflowOf('b'));
  await engine.tick();

  a.failNextPoll();
  a.queue(event('a1'));
  b.queue(event('b1'));
  await engine.tick();

  assert.deepEqual(
    store.runs().map((r) => r.workflowId),
    ['wf-b'],
  );
  assert.deepEqual(warnings, ['poll failed']);
  // The failed poll saved nothing: the next one starts from the same cursor and finds the event
  await engine.tick();
  assert.deepEqual(
    store.runs().map((r) => r.workflowId),
    ['wf-b', 'wf-a'],
  );
});

test('an event against its declaration is skipped, the others recorded', async () => {
  const { engine, store, fixture, warnings } = setup();
  store.putWorkflow('wf', workflowOf('test'));
  await engine.tick();

  fixture.queue(
    { key: 'bad', outputs: { subject: 3, size: 1 } },
    { key: '', outputs: {} },
    event('good'),
  );
  await engine.tick();

  assert.equal(store.runs().length, 1);
  assert.deepEqual(warnings, [
    'event skipped: against its declaration',
    'event skipped: against its declaration',
  ]);
});

test('a workflow out of step with the registry is disabled, not polled', async () => {
  const { engine, store, fixture } = setup();
  store.putWorkflow('wf', {
    ...workflowOf('test'),
    steps: [{ id: 'node_2', type: 'test.gone', params: {} }],
  });
  await engine.tick();

  assert.equal(store.isEnabled('wf'), false);
  assert.deepEqual(fixture.polls, []);
});

test('a run cut by the last stop is marked failed at startup, never run twice', async () => {
  const { engine, store } = setup();
  store.putWorkflow('wf', workflowOf('test'));
  const [workflow] = await store.enabledWorkflows();
  await store.recordEvents(workflow!, [event('e1')], '1');
  store.setEnabled('wf', false);
  await store.takeWaitingRun();
  await store.startStep(store.runs()[0]!.id, 'node_2');

  await engine.start();
  await engine.stop();

  const [run] = store.runs();
  assert.equal(run?.status, 'failed');
  assert.deepEqual(run?.failure, {
    code: 'interrupted',
    node: 'node_2',
    message: 'the server stopped during this run',
  });
});

test('once started, the engine polls every period and runs workflows with no request', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  const { engine, store, fixture } = setup();
  store.putWorkflow('wf', workflowOf('test'));

  await engine.start();
  await until(() => fixture.polls.length === 1);
  fixture.queue(event('e1'));
  mock.timers.tick(60_000);
  await until(() => store.runs()[0]?.status === 'succeeded');
  await engine.stop();

  mock.timers.tick(60_000);
  await setImmediate();
  assert.equal(fixture.polls.length, 2, 'no poll after stop');
});

/** Lets the engine's promises settle until `done`, with the clock still. */
async function until(done: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !done(); i++) await setImmediate();
  assert.ok(done(), 'the engine did not get there');
}

test('an OAuth2 trigger is polled with its owner’s token; not connected, it waits enabled', async (t) => {
  t.after(() => mock.restoreAll());
  const sent: (string | null)[] = [];
  mock.method(globalThis, 'fetch', (_url: URL, init: RequestInit) => {
    sent.push(new Headers(init.headers).get('authorization'));
    return Promise.resolve(Response.json([]));
  });
  const label = { en: 'New star', fr: 'Nouvelle étoile' };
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
    actions: [
      defineAction({
        name: 'star',
        label,
        description: label,
        params: {},
        outputs: {},
        poll: async (ctx, _params, cursor) => {
          await ctx.fetch('https://api.acme.test/stars', { signal: ctx.signal });
          return { events: [], cursor: cursor ?? 'now' };
        },
      }),
    ],
    reactions: [],
  };
  const document: Workflow = {
    version: 1,
    trigger: { id: 'trigger', type: 'acme.star', params: {} },
    steps: [],
    condition: null,
  };
  const warnings: string[] = [];
  const log: EngineLog = { info: () => {}, warn: (_details, message) => warnings.push(message) };
  const store = createMemoryStore();
  store.putWorkflow('wf', document);

  let connected = false;
  const engine = createEngine({
    registry: createRegistry([acme]),
    store,
    log,
    credentials: (workflowId, service) =>
      connected
        ? Promise.resolve(`${workflowId}-${service.id}-token`)
        : Promise.reject(new Error('not connected')),
  });

  await engine.tick();
  assert.deepEqual(sent, [], 'no request without a token');
  assert.deepEqual(warnings, ['poll failed']);
  assert.equal(store.isEnabled('wf'), true, 'it resumes once the account is connected again');

  connected = true;
  await engine.tick();
  assert.deepEqual(sent, ['Bearer wf-acme-token']);
});

test('a run the store refuses to save fails as interrupted, and the next run still runs', async () => {
  const fixture = createTestService();
  const store = createMemoryStore();
  let refusals = 1;
  const refusing = {
    ...store,
    finishStep: (...args: Parameters<typeof store.finishStep>) =>
      refusals-- > 0 ? Promise.reject(new Error('22021')) : store.finishStep(...args),
  };
  const warnings: string[] = [];
  const log: EngineLog = { info: () => {}, warn: (_details, message) => warnings.push(message) };
  const engine = createEngine({
    registry: createRegistry([fixture.service]),
    store: refusing,
    log,
  });
  store.putWorkflow('wf', workflowOf('test'));
  await engine.tick();

  fixture.queue(event('e1'), event('e2'));
  await engine.tick();

  assert.deepEqual(
    store.runs().map((r) => [r.status, r.failure?.code ?? null, r.failure?.node ?? null]),
    [
      ['failed', 'interrupted', 'node_2'],
      ['succeeded', null, null],
    ],
  );
  assert.deepEqual(warnings, ['run not saved: failed as interrupted']);
});

test('a run whose failure the store cannot save either is logged as left running, and the next run still runs', async () => {
  const fixture = createTestService();
  const store = createMemoryStore();
  let refusing = true;
  const refuse = <T>(real: () => Promise<T>) =>
    refusing ? Promise.reject(new Error('the database is gone')) : real();
  const flaky = {
    ...store,
    startStep: (...args: Parameters<typeof store.startStep>) =>
      refuse(() => store.startStep(...args)),
    finishRun: (...args: Parameters<typeof store.finishRun>) =>
      refuse(() => store.finishRun(...args)),
  };
  const warnings: string[] = [];
  const log: EngineLog = { info: () => {}, warn: (_details, message) => warnings.push(message) };
  const engine = createEngine({ registry: createRegistry([fixture.service]), store: flaky, log });
  store.putWorkflow('wf', workflowOf('test'));
  await engine.tick();

  fixture.queue(event('e1'));
  await engine.tick();
  refusing = false;
  fixture.queue(event('e2'));
  await engine.tick();

  assert.deepEqual(
    store.runs().map((r) => r.status),
    ['running', 'succeeded'],
    'the unsaved run is left for the next startup to mark interrupted',
  );
  assert.deepEqual(warnings, ['run not saved: left running until the next start']);
});

test('polls start every period while slow runs are still going, never two rounds at once', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  const fixture = createTestService();
  const store = createMemoryStore();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const slow = {
    ...store,
    startStep: async (...args: Parameters<typeof store.startStep>) => {
      await gate;
      return store.startStep(...args);
    },
  };
  const log: EngineLog = { info: () => {}, warn: () => {} };
  const engine = createEngine({ registry: createRegistry([fixture.service]), store: slow, log });
  store.putWorkflow('wf', workflowOf('test'));

  await engine.start();
  await until(() => fixture.polls.length === 1);
  fixture.queue(event('e1'));
  mock.timers.tick(60_000);
  await until(() => fixture.polls.length === 2);
  assert.equal(store.runs()[0]?.status, 'running', 'the run is stuck on its first step');

  fixture.queue(event('e2'));
  mock.timers.tick(60_000);
  await until(() => fixture.polls.length === 3);
  mock.timers.tick(60_000);
  await until(() => fixture.polls.length === 4);
  assert.equal(store.runs().length, 2, 'events found while a run is slow are recorded');

  release();
  await until(() => store.runs().every((r) => r.status === 'succeeded'));
  await engine.stop();
});

test('a stop during a poll starts no run', async () => {
  const { engine, store, fixture } = setup();
  store.putWorkflow('wf', workflowOf('test'));
  await engine.tick();

  fixture.queue(event('e1'));
  let stopping: Promise<void> = Promise.resolve();
  fixture.duringNextPoll(async () => {
    stopping = engine.stop();
    await setImmediate();
  });
  await engine.tick();
  await stopping;

  assert.deepEqual(
    store.runs().map((r) => r.status),
    ['waiting'],
    'the event is recorded and waits for the next start',
  );
  assert.equal(fixture.echoed.length, 0);
});
