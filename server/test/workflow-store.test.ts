// Tests of the PostgreSQL workflow store: owner scoping, creation disabled, and the trigger reset on a trigger edit or
// a re-enable. Runs only when TEST_DATABASE_URL names a migrated database; fake-workflows.ts promises the same.
// Run it alone (`node --test test/workflow-store.test.ts`): engine-store.test.ts truncates the User table meanwhile.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { createDb, type Db } from '../src/db.ts';
import type { Workflow } from '../src/engine/workflow/index.ts';
import { prismaWorkflowStore, type WorkflowStore } from '../src/workflows/store.ts';

const url = process.env.TEST_DATABASE_URL;

const document: Workflow = {
  version: 1,
  trigger: { id: 'trigger', type: 'test.tick', params: {} },
  steps: [{ id: 'node_2', type: 'test.echo', params: { text: 'hi' } }],
  condition: null,
};

describe(
  'PostgreSQL workflow store',
  { skip: url ? false : 'TEST_DATABASE_URL is not set' },
  () => {
    let db: Db;
    let store: WorkflowStore;
    let ada: string;
    let bob: string;

    const user = async () =>
      (
        await db.user.create({
          data: { email: `${randomUUID()}@workflow-store.test`, passwordHash: 'unused' },
        })
      ).id;
    /** Gives a workflow a cursor and a seen event, as a poll of the hook loop would. */
    const polled = async (workflowId: string) => {
      await db.triggerState.create({ data: { workflowId, cursor: '1' } });
      await db.seenOccurrence.create({ data: { workflowId, occurrenceKey: 'e1' } });
    };
    const hasState = async (workflowId: string) =>
      (await db.triggerState.count({ where: { workflowId } })) +
        (await db.seenOccurrence.count({ where: { workflowId } })) >
      0;

    before(async () => {
      db = createDb(url ?? '');
      store = prismaWorkflowStore(db);
      ada = await user();
      bob = await user();
    });
    after(async () => {
      await db.user.deleteMany({ where: { id: { in: [ada, bob] } } });
      await db.$disconnect();
    });

    test('a workflow is created disabled and read back by its owner only', async () => {
      const created = await store.create(ada, 'Mine', document);
      assert.equal(created.enabled, false);
      assert.deepEqual((await store.find(ada, created.id))?.document, document);
      assert.equal(await store.find(bob, created.id), null);
      assert.deepEqual(
        (await store.list(bob)).map((workflow) => workflow.id),
        [],
      );
    });

    test('the list is the caller’s, newest first', async () => {
      const first = await store.create(ada, 'First', document);
      const second = await store.create(ada, 'Second', document);
      const ids = (await store.list(ada)).map((workflow) => workflow.id);
      assert.ok(ids.indexOf(second.id) < ids.indexOf(first.id));
    });

    test('another user can neither edit, switch nor delete it', async () => {
      const { id } = await store.create(ada, 'Mine', document);
      assert.equal(await store.update(bob, id, 'Stolen', document), null);
      assert.equal(await store.setEnabled(bob, id, true), null);
      assert.equal(await store.remove(bob, id), false);
      const kept = await store.find(ada, id);
      assert.equal(kept?.name, 'Mine');
      assert.equal(kept?.enabled, false);
    });

    test('editing the trigger resets its state, editing the rest keeps it', async () => {
      const { id } = await store.create(ada, 'Mine', document);
      await polled(id);

      const renamed = structuredClone(document);
      renamed.steps[0] = { id: 'node_2', type: 'test.echo', params: { text: 'changed' } };
      await store.update(ada, id, 'Renamed', renamed);
      assert.equal(await hasState(id), true);

      const retriggered = structuredClone(renamed);
      retriggered.trigger = { id: 'trigger', type: 'timer.every', params: { minutes: 5 } };
      const updated = await store.update(ada, id, 'Renamed', retriggered);
      assert.deepEqual(updated?.document, retriggered);
      assert.equal(await hasState(id), false);
    });

    test('enabling resets the state once, repeating it or disabling does not', async () => {
      const { id } = await store.create(ada, 'Mine', document);
      await polled(id);

      assert.equal((await store.setEnabled(ada, id, true))?.enabled, true);
      assert.equal(await hasState(id), false);

      await polled(id);
      assert.equal((await store.setEnabled(ada, id, true))?.enabled, true);
      assert.equal((await store.setEnabled(ada, id, false))?.enabled, false);
      assert.equal(await hasState(id), true);
    });

    test('a deleted workflow takes its state with it', async () => {
      const { id } = await store.create(ada, 'Mine', document);
      await polled(id);
      assert.equal(await store.remove(ada, id), true);
      assert.equal(await store.find(ada, id), null);
      assert.equal(await hasState(id), false);
      assert.equal(await store.remove(ada, id), false);
    });
  },
);
