// Tests that each engine store keeps the hooks' promises: one run per occurrence, across a restart, and none for a
// workflow disabled or edited. The PostgreSQL store runs only when TEST_DATABASE_URL names a migrated database.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { createDb, type Db } from '../src/db.ts';
import { createRegistry } from '../src/engine/contract/index.ts';
import { createEngine, type EngineLog, type EngineStore } from '../src/engine/hooks/index.ts';
import type { RunFailure } from '../src/engine/run/index.ts';
import type { Workflow } from '../src/engine/workflow/index.ts';
import { prismaRunHistory, type RunHistory } from '../src/runs/history.ts';
import { prismaEngineStore } from '../src/runs/store.ts';
import { createMemoryHistory } from './fixtures/memory-history.ts';
import { createMemoryStore, type MemoryStore } from './fixtures/memory-store.ts';
import { createTestService } from './fixtures/test-service.ts';

interface RunView {
  workflowId: string;
  status: string;
  failure: RunFailure | null;
  steps: { nodeId: string; status: string }[];
}

/** One store and the workflow API's part of the job, as the tests drive them. */
interface Harness {
  store(): EngineStore;
  history(): RunHistory;
  /** Owns every workflow `add` creates. */
  owner: string;
  /** A user with no workflow. */
  stranger: string;
  /** A new store over the same data, as after a restart of the server. */
  restart(): Promise<void>;
  add(document: Workflow, enabled?: boolean): Promise<string>;
  setEnabled(id: string, enabled: boolean): Promise<void>;
  editTrigger(id: string, document: Workflow): Promise<void>;
  runs(): Promise<RunView[]>;
  close(): Promise<void>;
}

const document: Workflow = {
  version: 1,
  trigger: { id: 'trigger', type: 'test.tick', params: {} },
  steps: [{ id: 'node_2', type: 'test.echo', params: { text: 'Got {{ trigger.subject }}' } }],
  condition: null,
};

const event = (key: string) => ({ key, outputs: { subject: `subject ${key}`, size: 1 } });

function memoryHarness(): Harness {
  const store: MemoryStore = createMemoryStore();
  const owner = randomUUID();
  const added = new Set<string>();
  const history = createMemoryHistory(store, (id) => (added.has(id) ? owner : null));
  return {
    store: () => store,
    history: () => history,
    owner,
    stranger: randomUUID(),
    restart: () => Promise.resolve(),
    add(workflow, enabled = true) {
      const id = randomUUID();
      added.add(id);
      store.putWorkflow(id, workflow, enabled);
      return Promise.resolve(id);
    },
    setEnabled: (id, enabled) => Promise.resolve(store.setEnabled(id, enabled)),
    editTrigger: (id, workflow) =>
      Promise.resolve(store.putWorkflow(id, workflow, store.isEnabled(id))),
    runs: () =>
      Promise.resolve(
        store.runs().map((run) => ({
          workflowId: run.workflowId,
          status: run.status,
          failure: run.failure,
          steps: run.steps.map((step) => ({ nodeId: step.nodeId, status: step.status })),
        })),
      ),
    close: () => Promise.resolve(),
  };
}

async function postgresHarness(url: string): Promise<Harness> {
  let db: Db = createDb(url);
  let store = prismaEngineStore(db);
  // The engine reads every workflow and run of the database: a row left by another test would be polled or run here
  await db.$executeRaw`TRUNCATE "User" CASCADE`;
  const newUser = () =>
    db.user.create({
      data: { email: `${randomUUID()}@engine-store.test`, passwordHash: 'unused' },
    });
  const user = await newUser();
  const stranger = await newUser();
  const resetTrigger = async (id: string) => {
    await db.triggerState.deleteMany({ where: { workflowId: id } });
    await db.seenOccurrence.deleteMany({ where: { workflowId: id } });
  };
  return {
    store: () => store,
    history: () => prismaRunHistory(db),
    owner: user.id,
    stranger: stranger.id,
    async restart() {
      await db.$disconnect();
      db = createDb(url);
      store = prismaEngineStore(db);
    },
    async add(workflow, enabled = true) {
      const created = await db.workflow.create({
        data: { userId: user.id, name: 'test', document: workflow, enabled },
      });
      return created.id;
    },
    async setEnabled(id, enabled) {
      const before = await db.workflow.findUniqueOrThrow({ where: { id } });
      await db.workflow.update({ where: { id }, data: { enabled } });
      if (enabled && !before.enabled) await resetTrigger(id);
    },
    async editTrigger(id, workflow) {
      await db.workflow.update({ where: { id }, data: { document: workflow } });
      await resetTrigger(id);
    },
    async runs() {
      const runs = await db.run.findMany({
        where: { workflow: { userId: user.id } },
        orderBy: { id: 'asc' },
        include: { steps: { orderBy: { startedAt: 'asc' } } },
      });
      return runs.map((run) => ({
        workflowId: run.workflowId,
        status: run.status,
        failure: run.failure as RunFailure | null,
        steps: run.steps.map((step) => ({ nodeId: step.nodeId, status: step.status })),
      }));
    },
    async close() {
      await db.user.deleteMany({ where: { id: { in: [user.id, stranger.id] } } });
      await db.$disconnect();
    },
  };
}

const testDatabase = process.env.TEST_DATABASE_URL;
const stores: [string, () => Promise<Harness>, string | false][] = [
  ['memory store', () => Promise.resolve(memoryHarness()), false],
  [
    'PostgreSQL store',
    () => postgresHarness(testDatabase ?? ''),
    testDatabase ? false : 'TEST_DATABASE_URL is not set',
  ],
];

for (const [name, open, skip] of stores) {
  describe(name, { skip, concurrency: false }, () => {
    let h: Harness;
    let fixture: ReturnType<typeof createTestService>;
    let messages: string[];

    const engine = () => {
      const log: EngineLog = {
        info: (_details, message) => messages.push(message),
        warn: (_details, message) => messages.push(message),
      };
      return createEngine({ registry: createRegistry([fixture.service]), store: h.store(), log });
    };

    beforeEach(async () => {
      h = await open();
      fixture = createTestService();
      messages = [];
    });
    afterEach(() => h.close());

    test('an occurrence polled twice, or twice in one poll, runs once', async () => {
      await h.add(document);
      await engine().tick();

      fixture.queue(event('e1'), event('e1'));
      await engine().tick();
      fixture.queue(event('e1'), event('e2'));
      await engine().tick();

      const runs = await h.runs();
      assert.equal(runs.length, 2);
      assert.deepEqual(
        fixture.polls,
        [null, '0', '2'],
        'each poll gets the cursor the last one saved',
      );
      assert.ok(runs.every((run) => run.status === 'succeeded'));
    });

    test('after a restart, an occurrence already recorded does not run again', async () => {
      await h.add(document);
      await engine().tick();
      fixture.queue(event('e1'));
      await engine().tick();

      await h.restart();
      fixture.queue(event('e1'), event('e2'));
      await engine().tick();

      assert.deepEqual(
        (await h.runs()).map((run) => run.status),
        ['succeeded', 'succeeded'],
      );
    });

    test('a run recorded before a restart runs once after it', async () => {
      await h.add(document);
      const [workflow] = await h.store().enabledWorkflows();
      assert.equal(await h.store().recordEvents(workflow!, [event('e1')], '1'), 1);

      await h.restart();
      await engine().tick();
      await engine().tick();

      assert.deepEqual(
        (await h.runs()).map((run) => run.status),
        ['succeeded'],
      );
    });

    test('a run cut by a stop fails as interrupted after the restart, never run again', async () => {
      const id = await h.add(document);
      const [workflow] = await h.store().enabledWorkflows();
      await h.store().recordEvents(workflow!, [event('e1')], '1');
      const run = await h.store().takeWaitingRun();
      await h.store().startStep(run!.id, 'node_2');
      await h.setEnabled(id, false);

      await h.restart();
      const restarted = engine();
      await restarted.start();
      await restarted.stop();

      const [after] = await h.runs();
      assert.equal(after?.status, 'failed');
      assert.deepEqual(after?.failure, {
        code: 'interrupted',
        node: 'node_2',
        message: 'the server stopped during this run',
      });
      assert.deepEqual(after?.steps, [
        { nodeId: 'trigger', status: 'succeeded' },
        { nodeId: 'node_2', status: 'failed' },
      ]);
      assert.equal(fixture.echoed.length, 0);
    });

    test('a stop between two steps fails the run at the last step started', async () => {
      const id = await h.add(document);
      const [workflow] = await h.store().enabledWorkflows();
      await h.store().recordEvents(workflow!, [event('e1')], '1');
      const run = await h.store().takeWaitingRun();
      await h.store().startStep(run!.id, 'node_2');
      await h
        .store()
        .finishStep(run!.id, 'node_2', { status: 'succeeded', outputs: { text: 'x' }, logs: [] });
      await h.setEnabled(id, false);

      await h.restart();
      await h.store().failInterrupted();

      const [after] = await h.runs();
      assert.equal(after?.failure?.node, 'node_2');
      assert.deepEqual(after?.steps, [
        { nodeId: 'trigger', status: 'succeeded' },
        { nodeId: 'node_2', status: 'succeeded' },
      ]);
    });

    test('a finished run and its steps are never changed', async () => {
      await h.add(document);
      const [workflow] = await h.store().enabledWorkflows();
      await h.store().recordEvents(workflow!, [event('e1')], '1');
      const run = await h.store().takeWaitingRun();
      await h.store().startStep(run!.id, 'node_2');
      const done = { status: 'succeeded', outputs: { text: 'x' }, logs: [] } as const;
      await h.store().finishStep(run!.id, 'node_2', done);
      await h.store().finishRun(run!.id, null);
      const before = await h.history().find(h.owner, run!.id);

      await h.store().finishStep(run!.id, 'node_2', { status: 'failed', error: 'late', logs: [] });
      await h.store().finishRun(run!.id, { code: 'node_failed', node: 'node_2', message: 'late' });
      await h.store().failInterrupted();

      assert.deepEqual(await h.history().find(h.owner, run!.id), before);
    });

    test('the history lists runs newest first, by pages, to the workflow’s owner only', async () => {
      const id = await h.add(document);
      await engine().tick();
      fixture.queue(event('e1'), event('e2'), event('e3'));
      await engine().tick();

      const first = await h.history().list(h.owner, id, { limit: 2 });
      assert.ok(first?.next);
      const second = await h.history().list(h.owner, id, { before: first.next, limit: 2 });
      const all = [...first.runs, ...(second?.runs ?? [])];
      assert.equal(second?.next, null);
      assert.equal(all.length, 3);
      assert.ok(all.every((run) => run.workflowId === id && run.status === 'succeeded'));
      const started = all.map((run) => run.startedAt.getTime());
      assert.deepEqual(
        started,
        [...started].sort((a, b) => b - a),
        'newest first',
      );

      assert.equal(await h.history().list(h.stranger, id, { limit: 2 }), null);
      assert.equal(await h.history().list(h.owner, randomUUID(), { limit: 2 }), null);
    });

    test('the history shows one run: its copy, the trigger’s values, each step', async () => {
      const failing: Workflow = {
        ...document,
        steps: [...document.steps, { id: 'node_3', type: 'test.fail', params: { text: 'x' } }],
      };
      const id = await h.add(failing);
      await engine().tick();
      fixture.queue(event('e1'));
      await engine().tick();
      const page = await h.history().list(h.owner, id, { limit: 1 });
      const runId = page!.runs[0]!.id;

      const run = await h.history().find(h.owner, runId);
      assert.ok(run);
      assert.deepEqual(run.document, failing);
      assert.equal(run.status, 'failed');
      assert.deepEqual(run.failure, {
        code: 'node_failed',
        node: 'node_3',
        message: 'the Service refused: 403',
      });
      assert.ok(run.finishedAt);
      assert.deepEqual(
        run.steps.map(({ nodeId, status, outputs, error }) => ({ nodeId, status, outputs, error })),
        [
          { nodeId: 'trigger', status: 'succeeded', outputs: event('e1').outputs, error: null },
          {
            nodeId: 'node_2',
            status: 'succeeded',
            outputs: { text: 'Got subject e1' },
            error: null,
          },
          { nodeId: 'node_3', status: 'failed', outputs: null, error: 'the Service refused: 403' },
        ],
      );
      assert.ok(run.steps.every((step) => step.finishedAt));

      assert.equal(await h.history().find(h.stranger, runId), null);
      assert.equal(await h.history().find(h.owner, randomUUID()), null);
    });

    test('a disabled workflow is not polled', async () => {
      await h.add(document, false);
      await engine().tick();
      assert.deepEqual(fixture.polls, []);
    });

    test('enabling again or editing the trigger makes the next poll a first poll', async () => {
      const id = await h.add(document);
      await engine().tick();
      fixture.queue(event('e1'));
      await engine().tick();

      await h.setEnabled(id, false);
      await h.setEnabled(id, true);
      fixture.queue(event('e2'));
      await engine().tick();

      await h.editTrigger(id, document);
      fixture.queue(event('e3'));
      await engine().tick();

      fixture.queue(event('e4'));
      await engine().tick();

      assert.deepEqual(fixture.polls, [null, '0', null, null, '1']);
      assert.equal((await h.runs()).length, 2, 'e1 and e4 only');
    });

    test('a poll that the user disabled meanwhile records nothing', async () => {
      const id = await h.add(document);
      await engine().tick();

      fixture.queue(event('e1'));
      fixture.duringNextPoll(() => h.setEnabled(id, false));
      await engine().tick();

      assert.deepEqual(await h.runs(), []);
      assert.ok(messages.includes('poll dropped: workflow changed during it'));
    });

    test('a poll that a trigger edit overtook leaves no stale cursor', async () => {
      const id = await h.add(document);
      await engine().tick();

      fixture.queue(event('e1'));
      fixture.duringNextPoll(() => h.editTrigger(id, document));
      await engine().tick();
      await engine().tick();

      assert.deepEqual(await h.runs(), []);
      assert.deepEqual(fixture.polls, [null, '0', null]);
    });

    test('an output with a NUL character is skipped; the rest of the poll is saved', async () => {
      await h.add(document);
      await engine().tick();
      fixture.queue({ key: 'bad', outputs: { subject: 'a\0b', size: 1 } }, event('e2'));
      await engine().tick();
      fixture.queue(event('e3'));
      await engine().tick();

      assert.equal((await h.runs()).length, 2);
      assert.ok(messages.includes('event skipped: against its declaration'));
    });

    test('a step that logs or returns a NUL character still finishes its run', async () => {
      await h.add({
        ...document,
        steps: [{ id: 'node_2', type: 'test.garbled', params: { text: 'x' } }],
      });
      await engine().tick();
      fixture.queue(event('e1'));
      await engine().tick();

      const [run] = await h.runs();
      assert.equal(run?.status, 'failed');
      assert.equal(run?.failure?.code, 'invalid_output');
    });

    test('an occurrence older than the retention is forgotten', async () => {
      await h.add(document);
      await engine().tick();
      fixture.queue(event('e1'));
      await engine().tick();

      assert.equal(await h.store().forgetSeenBefore(new Date(Date.now() - 60_000)), 0);
      assert.equal(await h.store().forgetSeenBefore(new Date(Date.now() + 60_000)), 1);
      fixture.queue(event('e1'));
      await engine().tick();

      assert.equal((await h.runs()).length, 2);
    });
  });
}
