// Tests of the builder's model: edits keep the document the server expects, ids are never reused, and a place reads only earlier keys.
import { expect, test } from 'vitest';
import {
  addCondition,
  addNode,
  asKeyPath,
  emptyDraft,
  fromDocument,
  keyPathText,
  keysBefore,
  moveNode,
  operatorsFor,
  pathOf,
  removeCondition,
  removeNode,
  setCondition,
  setParam,
  setTrigger,
  toDocument,
  type Draft,
} from '../src/web/builder/model.ts';
import { ABOUT } from './support/about.ts';

/** A draft with the demo trigger and two steps. */
function twoSteps(): Draft {
  let draft = setTrigger(emptyDraft(), ABOUT, 'demo.new_email');
  draft = addNode(draft, ABOUT, 'steps', 'demo.send');
  return addNode(draft, ABOUT, 'steps', 'demo.log');
}

test('there is no document until a trigger is chosen', () => {
  expect(toDocument(emptyDraft())).toBeNull();
  expect(toDocument(setTrigger(emptyDraft(), ABOUT, 'demo.new_email'))).toEqual({
    version: 1,
    trigger: { id: 'trigger', type: 'demo.new_email', params: {} },
    steps: [],
    condition: null,
  });
});

test('a trigger must be an Action and a step a REAction the server offers', () => {
  expect(setTrigger(emptyDraft(), ABOUT, 'demo.nothing')).toEqual(emptyDraft());
  // A REAction cannot be the trigger, nor an Action a step
  expect(setTrigger(emptyDraft(), ABOUT, 'demo.send')).toEqual(emptyDraft());
  const draft = setTrigger(emptyDraft(), ABOUT, 'demo.new_email');
  expect(addNode(draft, ABOUT, 'steps', 'demo.new_email')).toBe(draft);
  expect(addNode(draft, ABOUT, 'steps', 'demo.nothing')).toBe(draft);
});

test('a new node starts from its defaults, and the first choice when a choice is required', () => {
  const draft = twoSteps();

  expect(draft.steps[0]?.params).toEqual({});
  expect(draft.steps[1]?.params).toEqual({ level: 'info' });
  expect(setTrigger(emptyDraft(), ABOUT, 'demo.every').trigger?.params).toEqual({
    unit: 'minutes',
  });
});

test('node ids count up from node_2 and are never reused after a removal', () => {
  let draft = twoSteps();
  expect(draft.steps.map((step) => step.id)).toEqual(['node_2', 'node_3']);

  draft = removeNode(draft, 'steps', 1);
  draft = addNode(draft, ABOUT, 'steps', 'demo.log');

  expect(draft.steps.map((step) => step.id)).toEqual(['node_2', 'node_4']);
});

test('a saved workflow continues its ids after its highest one', () => {
  const draft = fromDocument(
    'Saved',
    {
      version: 1,
      trigger: { id: 'trigger', type: 'demo.new_email', params: {} },
      steps: [{ id: 'node_7', type: 'demo.log', params: { level: 'info' } }],
      condition: null,
    },
    ABOUT,
  );

  expect(addNode(draft, ABOUT, 'steps', 'demo.log').steps[1]?.id).toBe('node_8');
});

test('moving a reaction swaps it with its neighbour, keeps its id, and stops at the ends', () => {
  const draft = twoSteps();

  const moved = moveNode(draft, 'steps', 0, 1);
  expect(moved.steps.map((step) => step.id)).toEqual(['node_3', 'node_2']);

  expect(moveNode(draft, 'steps', 0, -1)).toBe(draft);
  expect(moveNode(draft, 'steps', 1, 1)).toBe(draft);
});

test('a parameter is set, replaced, and removed with undefined', () => {
  const ref = { list: 'steps', index: 0 } as const;
  let draft = setParam(twoSteps(), ref, 'text', 'hello');
  expect(draft.steps[0]?.params).toEqual({ text: 'hello' });

  draft = setParam(draft, ref, 'text', 'bye');
  expect(draft.steps[0]?.params).toEqual({ text: 'bye' });

  draft = setParam(draft, ref, 'text', undefined);
  expect(draft.steps[0]?.params).toEqual({});
  // The other node is untouched
  expect(draft.steps[1]?.params).toEqual({ level: 'info' });
});

test('a place reads the keys of the nodes before it, in order', () => {
  const draft = twoSteps();

  expect(keysBefore(draft, ABOUT, { list: 'trigger' })).toEqual([]);
  expect(
    keysBefore(draft, ABOUT, { list: 'steps', index: 0 }).map((key) => `${key.node}.${key.key}`),
  ).toEqual(['trigger.subject', 'trigger.size', 'trigger.urgent']);
  // The second step also sees the first step's output
  expect(
    keysBefore(draft, ABOUT, { list: 'steps', index: 1 }).map((key) => `${key.node}.${key.key}`),
  ).toContain('node_2.text');
  // The condition comes after every step
  expect(keysBefore(draft, ABOUT, 'condition').map((key) => `${key.node}.${key.key}`)).toContain(
    'node_2.text',
  );
});

test('a branch reads the trigger, every step and its own earlier nodes, never the other branch', () => {
  let draft = addCondition(twoSteps(), ABOUT);
  draft = addNode(draft, ABOUT, 'then', 'demo.send');
  draft = addNode(draft, ABOUT, 'then', 'demo.send');
  draft = addNode(draft, ABOUT, 'else', 'demo.send');
  const seen = (list: 'then' | 'else', index: number) =>
    keysBefore(draft, ABOUT, { list, index })
      .filter((key) => key.key === 'text')
      .map((key) => key.node);

  expect(seen('then', 0)).toEqual(['node_2']);
  expect(seen('then', 1)).toEqual(['node_2', 'node_4']);
  expect(seen('else', 0)).toEqual(['node_2']);
});

test('a condition starts on the first key before it, and cannot start without one', () => {
  expect(addCondition(emptyDraft(), ABOUT).condition).toBeNull();
  expect(addCondition(setTrigger(emptyDraft(), ABOUT, 'demo.every'), ABOUT).condition).toBeNull();

  const draft = addCondition(twoSteps(), ABOUT);

  expect(draft.condition).toEqual({
    left: { node: 'trigger', key: 'subject' },
    operator: 'equals',
    right: '',
    then: [],
    else: [],
  });
  // One condition only
  expect(addCondition(draft, ABOUT)).toBe(draft);
});

test('a reaction cannot be added to a branch with no condition', () => {
  const draft = twoSteps();

  expect(addNode(draft, ABOUT, 'then', 'demo.send')).toBe(draft);
});

test('a new left key of another type resets the operator and the value; of the same type it keeps them', () => {
  let draft = addCondition(twoSteps(), ABOUT);
  draft = setCondition(draft, ABOUT, { operator: 'contains', right: 'invoice' });

  const sameType = setCondition(draft, ABOUT, { left: { node: 'node_2', key: 'text' } });
  expect(sameType.condition).toMatchObject({ operator: 'contains', right: 'invoice' });

  const otherType = setCondition(draft, ABOUT, { left: { node: 'trigger', key: 'size' } });
  expect(otherType.condition).toMatchObject({ operator: 'equals', right: 0 });
  expect(
    setCondition(draft, ABOUT, { left: { node: 'trigger', key: 'urgent' } }).condition,
  ).toMatchObject({
    operator: 'equals',
    right: true,
  });
  // A key no earlier node publishes is refused
  expect(setCondition(draft, ABOUT, { left: { node: 'node_9', key: 'text' } })).toBe(draft);
});

test('removing the condition removes its branches with it', () => {
  let draft = addCondition(twoSteps(), ABOUT);
  draft = addNode(draft, ABOUT, 'then', 'demo.send');

  expect(removeCondition(draft).condition).toBeNull();
  expect(toDocument(removeCondition(draft))?.steps).toHaveLength(2);
});

test('each value type offers the operators the server accepts for it', () => {
  expect(operatorsFor('string')).toEqual(['equals', 'not_equals', 'contains']);
  expect(operatorsFor('number')).toEqual(['equals', 'not_equals', 'greater_than', 'less_than']);
  expect(operatorsFor('boolean')).toEqual(['equals', 'not_equals']);
});

test('a value is a key path only when it is exactly one', () => {
  expect(asKeyPath(keyPathText('trigger', 'size'))).toEqual({ node: 'trigger', key: 'size' });
  expect(asKeyPath('{{trigger.size}}')).toEqual({ node: 'trigger', key: 'size' });
  expect(asKeyPath('size {{ trigger.size }}')).toBeNull();
  expect(asKeyPath(5)).toBeNull();
  expect(asKeyPath(undefined)).toBeNull();
});

test('a node path is the start of the paths the server reports', () => {
  expect(pathOf({ list: 'trigger' })).toBe('trigger');
  expect(pathOf({ list: 'steps', index: 2 })).toBe('steps.2');
  expect(pathOf({ list: 'then', index: 0 })).toBe('condition.then.0');
  expect(pathOf({ list: 'else', index: 1 })).toBe('condition.else.1');
});

test('a saved parameter the Service no longer declares is dropped on load, not sent back to be refused', () => {
  const draft = fromDocument(
    'Saved',
    {
      version: 1,
      trigger: { id: 'trigger', type: 'demo.new_email', params: { gone: 'x' } },
      steps: [{ id: 'node_2', type: 'demo.send', params: { text: 'hi', removed: 1 } }],
      condition: null,
    },
    ABOUT,
  );

  expect(draft.trigger?.params).toEqual({});
  expect(draft.steps[0]?.params).toEqual({ text: 'hi' });
});
