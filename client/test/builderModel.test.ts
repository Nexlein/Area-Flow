// Tests of the builder's model: where a "+" may add a block, how blocks move, which keys a block may use, and how a draft becomes the stored document.
import { expect, test } from 'vitest';
import {
  addCondition,
  canAddCondition,
  emptyDraft,
  fromDocument,
  insertStep,
  keysBefore,
  moveNode,
  nodesBefore,
  removeCondition,
  removeNode,
  setParam,
  setService,
  setType,
  slotsOf,
  targetOfField,
  toDocument,
  type Draft,
} from '../src/web/builder/model.ts';
import { about } from './support/builderAbout.ts';

/** A draft with a mail trigger and `count` empty reactions: node_2, node_3... */
function chain(count: number): Draft {
  let draft = setType(setService(emptyDraft(), 'trigger', 'mail'), 'trigger', 'mail.new_email');
  for (let i = 0; i < count; i++) draft = insertStep(draft, 'steps', i);
  return draft;
}

const ids = (draft: Draft) => draft.steps.map((node) => node.id);

test('a new workflow is one empty trigger block', () => {
  const draft = emptyDraft();

  expect(draft.trigger).toMatchObject({ id: 'trigger', service: null, type: null });
  expect(draft.steps).toEqual([]);
  expect(draft.condition).toBeNull();
});

test('a "+" adds a block at its place and gives it the next id', () => {
  let draft = chain(2);
  expect(ids(draft)).toEqual(['node_2', 'node_3']);

  draft = insertStep(draft, 'steps', 1);

  expect(ids(draft)).toEqual(['node_2', 'node_4', 'node_3']);
});

test('an id is never reused after a block is removed', () => {
  let draft = removeNode(chain(2), 'node_3');

  draft = insertStep(draft, 'steps', 1);

  expect(ids(draft)).toEqual(['node_2', 'node_4']);
});

test('a block keeps its id when it moves, and stays inside its own list', () => {
  const draft = chain(3);

  expect(ids(moveNode(draft, 'node_2', 1))).toEqual(['node_3', 'node_2', 'node_4']);
  expect(ids(moveNode(draft, 'node_2', -1))).toEqual(['node_2', 'node_3', 'node_4']);
  expect(ids(moveNode(draft, 'node_4', 1))).toEqual(['node_2', 'node_3', 'node_4']);
});

test('the trigger cannot be removed or moved', () => {
  const draft = chain(1);

  expect(removeNode(draft, 'trigger')).toBe(draft);
  expect(moveNode(draft, 'trigger', 1)).toBe(draft);
});

test('changing the Service empties the Action and its parameters; picking the same one changes nothing', () => {
  let draft = setType(setService(chain(1), 'node_2', 'chat'), 'node_2', 'chat.send');
  draft = setParam(draft, 'node_2', 'message', 'Hello');

  expect(setService(draft, 'node_2', 'chat')).toEqual(draft);
  expect(setType(draft, 'node_2', 'chat.send')).toEqual(draft);
  expect(setService(draft, 'node_2', 'mail').steps[0]).toMatchObject({
    service: 'mail',
    type: null,
    params: {},
  });
});

test('the condition is offered once, only at the end of the chain', () => {
  const draft = chain(2);

  expect(canAddCondition(draft, 'steps', 0)).toBe(false);
  expect(canAddCondition(draft, 'steps', 1)).toBe(false);
  expect(canAddCondition(draft, 'steps', 2)).toBe(true);
  expect(canAddCondition(addCondition(draft), 'steps', 2)).toBe(false);
});

test('a branch never offers a condition, and there are no slots in a branch before the condition exists', () => {
  const draft = chain(1);

  expect(slotsOf(draft, 'then')).toEqual([]);
  expect(canAddCondition(addCondition(draft), 'then', 0)).toBe(false);
  expect(slotsOf(addCondition(draft), 'then')).toEqual([0]);
});

test('a block is added to a branch only once the condition exists', () => {
  const draft = chain(1);

  expect(insertStep(draft, 'then', 0)).toBe(draft);

  const branched = insertStep(addCondition(draft), 'else', 0);
  expect(branched.condition?.else.map((node) => node.id)).toEqual(['node_3']);
  expect(branched.condition?.then).toEqual([]);
});

test('removing the condition removes both branches', () => {
  const draft = insertStep(addCondition(chain(1)), 'then', 0);

  expect(removeCondition(draft).condition).toBeNull();
});

test('a block may use the keys of the blocks that run before it, never of a later one or of the other branch', () => {
  let draft = addCondition(chain(2));
  draft = insertStep(insertStep(draft, 'then', 0), 'else', 0);

  const before = (id: string) => nodesBefore(draft, id).map((node) => node.id);

  expect(before('trigger')).toEqual([]);
  expect(before('node_2')).toEqual(['trigger']);
  expect(before('node_3')).toEqual(['trigger', 'node_2']);
  expect(before('condition')).toEqual(['trigger', 'node_2', 'node_3']);
  // A branch sees the whole chain, and nothing of the other branch
  expect(before('node_4')).toEqual(['trigger', 'node_2', 'node_3']);
  expect(before('node_5')).toEqual(['trigger', 'node_2', 'node_3']);
});

test('the keys offered come from the declaration of each earlier block that has an Action', () => {
  const draft = chain(1);

  expect(keysBefore(draft, about, 'node_2')).toEqual([
    {
      node: 'trigger',
      key: 'subject',
      type: 'string',
      label: { en: 'Subject', fr: 'Objet' },
      optional: false,
    },
    { node: 'trigger', key: 'cc', type: 'string', label: { en: 'CC', fr: 'CC' }, optional: true },
  ]);
  // The second block has no Action yet: it publishes nothing
  expect(keysBefore(insertStep(draft, 'steps', 1), about, 'node_3').map((k) => k.node)).toEqual([
    'trigger',
    'trigger',
  ]);
});

test('an unfinished block keeps the draft from becoming a document', () => {
  const draft = chain(2);

  expect(toDocument(draft)).toEqual({ ok: false, incomplete: ['node_2', 'node_3'] });
  expect(
    toDocument(addCondition(setType(setService(draft, 'node_2', 'chat'), 'node_2', 'chat.send'))),
  ).toMatchObject({
    ok: false,
  });
});

test('a finished draft becomes the stored document; an empty parameter is left out', () => {
  let draft = setType(setService(chain(1), 'node_2', 'chat'), 'node_2', 'chat.send');
  draft = setParam(draft, 'node_2', 'message', 'Mail: {{ trigger.subject }}');
  draft = setParam(draft, 'node_2', 'note', '');

  expect(toDocument(draft)).toEqual({
    ok: true,
    document: {
      version: 1,
      trigger: { id: 'trigger', type: 'mail.new_email', params: {} },
      steps: [
        { id: 'node_2', type: 'chat.send', params: { message: 'Mail: {{ trigger.subject }}' } },
      ],
      condition: null,
    },
  });
});

test('a stored workflow opens as a draft and goes back unchanged', () => {
  const stored = {
    version: 1 as const,
    trigger: { id: 'trigger', type: 'mail.new_email', params: {} },
    steps: [{ id: 'node_2', type: 'chat.send', params: { message: 'Hi' } }],
    condition: {
      left: { node: 'trigger', key: 'subject' },
      operator: 'contains' as const,
      right: 'invoice',
      then: [{ id: 'node_7', type: 'chat.send', params: { message: 'Invoice' } }],
      else: [],
    },
  };

  const draft = fromDocument('Invoices', stored);

  expect(draft.name).toBe('Invoices');
  // The next block follows the highest number in use, so no id of the stored workflow is handed out again
  expect(insertStep(draft, 'steps', 1).steps[1]?.id).toBe('node_8');
  expect(toDocument(draft)).toEqual({ ok: true, document: stored });
});

test('a place the server reports is read as the block, and the parameter, it belongs to', () => {
  const stored = fromDocument('x', {
    version: 1,
    trigger: { id: 'trigger', type: 'mail.new_email', params: {} },
    steps: [{ id: 'node_2', type: 'chat.send', params: {} }],
    condition: {
      left: { node: 'trigger', key: 'subject' },
      operator: 'equals',
      right: 'a',
      then: [{ id: 'node_3', type: 'chat.send', params: {} }],
      else: [],
    },
  });

  expect(targetOfField(stored, 'trigger.type')).toEqual({ node: 'trigger' });
  expect(targetOfField(stored, 'steps.0.params.message')).toEqual({
    node: 'node_2',
    param: 'message',
  });
  expect(targetOfField(stored, 'condition.then.0.params.message')).toEqual({
    node: 'node_3',
    param: 'message',
  });
  expect(targetOfField(stored, 'condition.left')).toEqual({ node: 'condition' });
  expect(targetOfField(stored, 'steps')).toEqual({ node: 'document' });
  expect(targetOfField(stored, 'steps.9.type')).toEqual({ node: 'document' });
});
