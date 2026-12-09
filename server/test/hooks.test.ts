// Tests of the hook loop and the run loop: workflows run with no client open, once per event, whatever else fails.
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { mock, test } from 'node:test';
import type { Workflow } from '../src/engine/format.ts';
import { createEngine, type EngineLog } from '../src/engine/hooks.ts';
import { createMemoryStore } from '../src/engine/memory-store.ts';
import { createRegistry } from '../src/engine/registry.ts';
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
  const document = workflowOf('test');
  store.putWorkflow('wf', document, false);
  await store.recordEvents('wf', document, [event('e1')], '1');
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
