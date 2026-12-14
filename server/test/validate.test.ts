// Tests of the save check: a workflow the engine can run passes, and each way of not being runnable names its place and code.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createRegistry,
  defineAction,
  defineReaction,
  type Text,
} from '../src/engine/contract/index.ts';
import { validateWorkflow, type Workflow } from '../src/engine/workflow/index.ts';
import { createTestService } from './fixtures/test-service.ts';

const text = (en: string): Text => ({ en, fr: `${en} (fr)` });

// The test Service, plus a Service with a parameter of fixed choices, a node check of its own and a yes/no key
const picky = {
  id: 'picky',
  name: 'Picky',
  description: text('Nodes that check more'),
  auth: { kind: 'none' },
  origins: [],
  actions: [
    defineAction({
      name: 'every',
      label: text('Every'),
      description: text('Fires on a period'),
      params: {
        unit: {
          type: 'string',
          required: true,
          label: text('Unit'),
          description: text('Unit'),
          choices: [
            { value: 'minutes', label: text('Minutes') },
            { value: 'hours', label: text('Hours') },
          ],
        },
        count: {
          type: 'number',
          required: false,
          default: 1,
          label: text('Count'),
          description: text('How many'),
        },
      },
      outputs: { urgent: { type: 'boolean', label: text('Urgent') } },
      validate: (params) =>
        params.count !== undefined && params.count < 1
          ? [{ param: 'count', code: 'too_small' }]
          : [],
      poll: () => Promise.resolve({ events: [], cursor: '0' }),
    }),
  ],
  reactions: [
    defineReaction({
      name: 'flag',
      label: text('Flag'),
      description: text('Takes a yes/no'),
      params: {
        on: { type: 'boolean', required: true, label: text('On'), description: text('Switch') },
      },
      outputs: {},
      run: () => Promise.resolve({}),
    }),
  ],
} as const;

const registry = createRegistry([createTestService().service, picky]);

const valid: Workflow = {
  version: 1,
  trigger: { id: 'trigger', type: 'test.tick', params: {} },
  steps: [
    { id: 'node_2', type: 'test.echo', params: { text: 'Mail: {{ trigger.subject }}' } },
    {
      id: 'node_3',
      type: 'test.echo',
      params: { text: '{{ node_2.text }}', size: '{{ trigger.size }}' },
    },
  ],
  condition: {
    left: { node: 'trigger', key: 'subject' },
    operator: 'contains',
    right: 'invoice',
    then: [{ id: 'node_4', type: 'test.echo', params: { text: '{{ node_3.text }}' } }],
    else: [],
  },
};

/** A copy of `valid` with a change; each case below breaks one rule. */
function changed(change: (workflow: Workflow) => void): Workflow {
  const copy = structuredClone(valid);
  change(copy);
  return copy;
}

function problems(workflow: Workflow): Record<string, string> {
  const result = validateWorkflow(workflow, registry);
  return result.ok ? {} : result.fields;
}

/** A workflow around another trigger, with one step of constants: nothing in it reads a key the trigger lacks. */
function around(trigger: Workflow['trigger']): Workflow {
  return {
    version: 1,
    trigger,
    steps: [{ id: 'node_2', type: 'test.echo', params: { text: 'hi' } }],
    condition: null,
  };
}

function condition(workflow: Workflow): NonNullable<Workflow['condition']> {
  assert.ok(workflow.condition);
  return workflow.condition;
}

test('a workflow the engine can run passes, with or without a condition', () => {
  assert.deepEqual(validateWorkflow(valid, registry), { ok: true });
  assert.deepEqual(validateWorkflow({ ...valid, condition: null }, registry), { ok: true });
});

test('an unknown node type, and a node in a slot of the other kind, are refused', () => {
  assert.deepEqual(problems(changed((w) => (w.steps[0]!.type = 'test.nothing'))), {
    'steps.0.type': 'unknown_node_type',
  });
  // `test.echo` is a REAction, so it cannot be the trigger; `test.tick` is an Action, so it cannot be a step
  assert.deepEqual(problems(changed((w) => (w.trigger.type = 'test.echo'))), {
    'trigger.type': 'wrong_node_kind',
  });
  assert.deepEqual(problems(changed((w) => (w.steps[0]!.type = 'test.tick'))), {
    'steps.0.type': 'wrong_node_kind',
  });
});

test('a missing required parameter, an undeclared one and a wrong type are refused', () => {
  assert.deepEqual(problems(changed((w) => (w.steps[0]!.params = {}))), {
    'steps.0.params.text': 'param_required',
  });
  assert.deepEqual(problems(changed((w) => (w.steps[0]!.params.extra = 'x'))), {
    'steps.0.params.extra': 'unknown_param',
  });
  assert.deepEqual(problems(changed((w) => (w.steps[0]!.params.text = 42))), {
    'steps.0.params.text': 'invalid_param_type',
  });
  // A number parameter with text that is no key path
  assert.deepEqual(problems(changed((w) => (w.steps[0]!.params.size = 'big'))), {
    'steps.0.params.size': 'invalid_param_type',
  });
});

test('a parameter left out is fine when it has a default, and a choice outside the list is refused', () => {
  const every = (params: Record<string, string | number>): Workflow => ({
    version: 1,
    trigger: { id: 'trigger', type: 'picky.every', params },
    steps: [{ id: 'node_2', type: 'test.echo', params: { text: 'hi' } }],
    condition: null,
  });
  // `count` is optional with a default
  assert.deepEqual(validateWorkflow(every({ unit: 'hours' }), registry), { ok: true });
  assert.deepEqual(problems(every({ unit: 'Minutes' })), {
    'trigger.params.unit': 'invalid_choice',
  });
});

test("a node's own check runs on its constants", () => {
  const trigger = { id: 'trigger', type: 'picky.every', params: { unit: 'hours', count: 0 } };
  assert.deepEqual(problems(around(trigger)), {
    'trigger.params.count': 'too_small',
  });
});

test('a malformed key path is refused', () => {
  assert.deepEqual(
    problems(changed((w) => (w.steps[0]!.params.text = 'x {{ Trigger.subject }}'))),
    {
      'steps.0.params.text': 'key_path_malformed',
    },
  );
  assert.deepEqual(problems(changed((w) => (w.steps[0]!.params.text = 'x {{ trigger.subject'))), {
    'steps.0.params.text': 'key_path_unclosed',
  });
});

test('an undeclared key path is refused: no such node, a later node, no such key, the other branch', () => {
  assert.deepEqual(problems(changed((w) => (w.steps[0]!.params.text = '{{ node_9.text }}'))), {
    'steps.0.params.text': 'unknown_node',
  });
  // node_3 exists but runs after node_2; a node cannot read itself either
  assert.deepEqual(problems(changed((w) => (w.steps[0]!.params.text = '{{ node_3.text }}'))), {
    'steps.0.params.text': 'node_not_earlier',
  });
  assert.deepEqual(problems(changed((w) => (w.steps[0]!.params.text = '{{ trigger.body }}'))), {
    'steps.0.params.text': 'unknown_key',
  });
  // A key an object has by inheritance is not a declared key
  assert.deepEqual(
    problems(changed((w) => (w.steps[0]!.params.text = '{{ trigger.constructor }}'))),
    {
      'steps.0.params.text': 'unknown_key',
    },
  );
  const crossBranch = changed((w) => {
    condition(w).else = [
      { id: 'node_5', type: 'test.echo', params: { text: '{{ node_4.text }}' } },
    ];
  });
  assert.deepEqual(problems(crossBranch), { 'condition.else.0.params.text': 'node_not_earlier' });
});

test('an optional key may be referenced', () => {
  assert.deepEqual(
    validateWorkflow(
      changed((w) => (w.steps[0]!.params.text = '{{ trigger.cc }}')),
      registry,
    ),
    { ok: true },
  );
});

test('the trigger holds constants only', () => {
  const trigger = {
    id: 'trigger',
    type: 'picky.every',
    params: { unit: 'hours', count: '{{ trigger.urgent }}' },
  };
  assert.deepEqual(problems(around(trigger)), {
    'trigger.params.count': 'key_path_in_trigger',
  });
});

test('a number or yes/no parameter takes one key path of its type, and nothing around it', () => {
  const flag = (on: string): Workflow => ({
    version: 1,
    trigger: { id: 'trigger', type: 'picky.every', params: { unit: 'hours' } },
    steps: [{ id: 'node_2', type: 'picky.flag', params: { on } }],
    condition: null,
  });
  assert.deepEqual(validateWorkflow(flag('{{ trigger.urgent }}'), registry), { ok: true });
  assert.deepEqual(problems(flag('{{ trigger.urgent }} now')), {
    'steps.0.params.on': 'invalid_param_type',
  });
  // A text key (`subject`) cannot feed a number parameter (`size`)
  assert.deepEqual(problems(changed((w) => (w.steps[1]!.params.size = '{{ trigger.subject }}'))), {
    'steps.1.params.size': 'key_type_mismatch',
  });
});

test('a workflow with no reaction, or a condition with two empty branches, is refused', () => {
  assert.deepEqual(problems({ ...valid, steps: [], condition: null }), { steps: 'no_reaction' });
  assert.deepEqual(
    problems(changed((w) => (w.condition = { ...condition(w), then: [], else: [] }))),
    { condition: 'empty_condition' },
  );
  // A condition first, right after the trigger, is allowed
  const conditionFirst = changed((w) => {
    w.steps = [];
    condition(w).then[0]!.params = { text: '{{ trigger.subject }}' };
  });
  assert.deepEqual(validateWorkflow(conditionFirst, registry), { ok: true });
});

test('the condition compares a published key with a constant of its type', () => {
  assert.deepEqual(
    problems(changed((w) => (condition(w).left = { node: 'trigger', key: 'nope' }))),
    {
      'condition.left': 'unknown_key',
    },
  );
  // `contains` is for text; `size` is a number
  assert.deepEqual(
    problems(
      changed(
        (w) =>
          (w.condition = { ...condition(w), left: { node: 'trigger', key: 'size' }, right: 3 }),
      ),
    ),
    { 'condition.operator': 'operator_not_for_type' },
  );
  assert.deepEqual(problems(changed((w) => (condition(w).right = 3))), {
    'condition.right': 'right_type_mismatch',
  });
  // A node of a branch cannot be the condition's left: the condition comes before its branches
  assert.deepEqual(
    problems(changed((w) => (condition(w).left = { node: 'node_4', key: 'text' }))),
    {
      'condition.left': 'node_not_earlier',
    },
  );
});

test('node ids are unique, and the trigger is called trigger', () => {
  assert.deepEqual(problems(changed((w) => (w.steps[1]!.id = 'node_2'))), {
    'steps.1.id': 'duplicate_node_id',
    // The first node_2 is kept, so the branch's `node_3` no longer exists
    'condition.then.0.params.text': 'unknown_node',
  });
  assert.deepEqual(problems(changed((w) => (condition(w).then[0]!.id = 'trigger'))), {
    'condition.then.0.id': 'duplicate_node_id',
  });
  assert.deepEqual(problems(changed((w) => (w.trigger.id = 'start'))), {
    'trigger.id': 'invalid_node_id',
    // The steps' key paths point to `trigger`, which no node has now
    'steps.0.params.text': 'unknown_node',
    'steps.1.params.size': 'unknown_node',
    'condition.left': 'unknown_node',
  });
});

test('a step is called node_<n>: no other id, not even the one the executor gives the condition', () => {
  assert.deepEqual(problems(changed((w) => (w.steps[1]!.id = 'condition'))), {
    'steps.1.id': 'invalid_node_id',
    // Nothing is published under that id any more
    'condition.then.0.params.text': 'unknown_node',
  });
});

test("a node's own check sees the defaults of the parameters left out", () => {
  const withDefault = createRegistry([
    {
      id: 'dflt',
      name: 'Default',
      description: text('A default the node check reads'),
      auth: { kind: 'none' },
      origins: [],
      actions: [
        defineAction({
          name: 'tick',
          label: text('Tick'),
          description: text('Fires'),
          params: {
            count: {
              type: 'number',
              required: false,
              default: 0,
              label: text('Count'),
              description: text('How many'),
            },
          },
          outputs: {},
          validate: (params) => (params.count === 0 ? [{ param: 'count', code: 'too_small' }] : []),
          poll: () => Promise.resolve({ events: [], cursor: '0' }),
        }),
      ],
      reactions: [],
    },
  ]);
  const document = (params: Record<string, number>): Workflow => ({
    version: 1,
    trigger: { id: 'trigger', type: 'dflt.tick', params },
    steps: [],
    condition: null,
  });

  // Left out, the default 0 is what runs, so it is refused as a written 0 is
  const left = validateWorkflow(document({}), withDefault);
  assert.ok(!left.ok && left.fields['trigger.params.count'] === 'too_small');
  // (`no_reaction` is the only place left: the document has no step)
  const written = validateWorkflow(document({ count: 3 }), withDefault);
  assert.ok(!written.ok && !('trigger.params.count' in written.fields));
});

test('every faulty place is named at once, one code per place', () => {
  const broken = changed((w) => {
    w.steps[0]!.params = { text: '{{ node_9.text }}', extra: 1 };
    w.steps[1]!.type = 'test.nothing';
  });
  assert.deepEqual(problems(broken), {
    'steps.0.params.text': 'unknown_node',
    'steps.0.params.extra': 'unknown_param',
    'steps.1.type': 'unknown_node_type',
  });
});
