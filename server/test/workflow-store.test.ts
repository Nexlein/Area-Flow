// Tests of what the workflow store promises its routes: ownership, newest first, and when the trigger's state resets.
// Run on the in-memory store the route tests use; the PostgreSQL one has the same interface and is checked by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Workflow } from '../src/engine/workflow/index.ts';
import { triggerChanged } from '../src/workflows/store.ts';
import { fakeWorkflows } from './fake-workflows.ts';

const document: Workflow = {
  version: 1,
  trigger: { id: 'trigger', type: 'timer.every', params: { unit: 'minutes', count: 5 } },
  steps: [{ id: 'node_2', type: 'ntfy.send', params: { message: 'hi' } }],
  condition: null,
};

const ADA = 'user-ada';
const BOB = 'user-bob';

test('a created workflow is saved disabled and can be read back', async () => {
  const store = fakeWorkflows();

  const created = await store.create(ADA, 'Morning', document);

  assert.equal(created.enabled, false);
  assert.deepEqual(created.document, document);
  assert.deepEqual(await store.get(ADA, created.id), created);
});

test("a user never sees, edits, switches or deletes another user's workflow", async () => {
  const store = fakeWorkflows();
  const { id } = await store.create(ADA, 'Morning', document);

  assert.equal(await store.get(BOB, id), null);
  assert.deepEqual(await store.list(BOB), []);
  assert.equal(await store.update(BOB, id, 'Mine now', document), null);
  assert.equal(await store.setEnabled(BOB, id, true), null);
  assert.equal(await store.delete(BOB, id), false);
  // Untouched for its owner
  assert.equal((await store.get(ADA, id))?.name, 'Morning');
});

test('the list is the newest first', async () => {
  const store = fakeWorkflows();
  const first = await store.create(ADA, 'first', document);
  const second = await store.create(ADA, 'second', document);

  assert.deepEqual(
    (await store.list(ADA)).map((workflow) => workflow.id),
    [second.id, first.id],
  );
});

test('an edit keeps the id and the switch, and changes the name and the document', async () => {
  const store = fakeWorkflows();
  const { id } = await store.create(ADA, 'Morning', document);
  await store.setEnabled(ADA, id, true);

  const edited = await store.update(ADA, id, 'Evening', { ...document, steps: [] });

  assert.equal(edited?.id, id);
  assert.equal(edited?.name, 'Evening');
  assert.equal(edited?.enabled, true);
  assert.deepEqual(edited?.document.steps, []);
});

test('the trigger state resets when the trigger is edited, never for another edit', async () => {
  const store = fakeWorkflows();
  const { id } = await store.create(ADA, 'Morning', document);

  await store.update(ADA, id, 'Renamed', { ...document, steps: [] });
  assert.deepEqual(store.resets, []);

  await store.update(ADA, id, 'Renamed', {
    ...document,
    trigger: { ...document.trigger, params: { unit: 'hours', count: 1 } },
  });
  assert.deepEqual(store.resets, [id]);
});

test('the trigger state resets when a workflow goes from off to on, not when it is already on', async () => {
  const store = fakeWorkflows();
  const { id } = await store.create(ADA, 'Morning', document);

  await store.setEnabled(ADA, id, true);
  await store.setEnabled(ADA, id, true);
  await store.setEnabled(ADA, id, false);
  assert.deepEqual(store.resets, [id]);

  await store.setEnabled(ADA, id, true);
  assert.deepEqual(store.resets, [id, id]);
});

test('a deleted workflow is gone, and deleting it twice says so', async () => {
  const store = fakeWorkflows();
  const { id } = await store.create(ADA, 'Morning', document);

  assert.equal(await store.delete(ADA, id), true);
  assert.equal(await store.get(ADA, id), null);
  assert.equal(await store.delete(ADA, id), false);
});

test('what the caller holds is a copy: changing it changes nothing stored', async () => {
  const store = fakeWorkflows();
  const created = await store.create(ADA, 'Morning', document);

  created.document.steps.length = 0;

  assert.equal((await store.get(ADA, created.id))?.document.steps.length, 1);
});

test('only a change of the trigger type or parameters counts as a changed trigger', () => {
  const same = { ...document, steps: [] };
  const reordered: Workflow = {
    ...document,
    trigger: { ...document.trigger, params: { count: 5, unit: 'minutes' } },
  };
  assert.equal(triggerChanged(document, same), false);
  // The order of keys in the parameters is not a change
  assert.equal(triggerChanged(document, reordered), false);
  assert.equal(
    triggerChanged(document, { ...document, trigger: { ...document.trigger, type: 'timer.at' } }),
    true,
  );
  assert.equal(
    triggerChanged(document, { ...document, trigger: { ...document.trigger, params: {} } }),
    true,
  );
});
