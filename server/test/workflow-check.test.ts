// Tests of the save check: each rule of the workflow model refuses what it names, with the place and the code, and a
// good workflow passes. All problems come at once.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRegistry } from '../src/engine/contract/index.ts';
import { checkWorkflow, type Workflow } from '../src/engine/workflow/index.ts';
import { timer } from '../src/services/timer/index.ts';
import { labService } from './fixtures/lab-service.ts';
import { createTestService } from './fixtures/test-service.ts';

const registry = createRegistry([createTestService().service, timer, labService]);

const echo = (id: string, params: Workflow['steps'][number]['params'] = { text: 'hi' }) => ({
  id,
  type: 'test.echo',
  params,
});

/** A workflow that passes, which each test bends. */
function good(): Workflow {
  return {
    version: 1,
    trigger: { id: 'trigger', type: 'test.tick', params: {} },
    steps: [echo('node_2', { text: 'Mail {{ trigger.subject }} of {{ trigger.size }}', size: 3 })],
    condition: {
      left: { node: 'trigger', key: 'subject' },
      operator: 'contains',
      right: 'invoice',
      then: [echo('node_3', { text: '{{ node_2.text }}', size: '{{ trigger.size }}' })],
      else: [],
    },
  };
}

/** Keeps the workflow one trigger and one constant step, which fits any trigger a test swaps in. */
function bare(workflow: Workflow): void {
  workflow.steps = [echo('node_2')];
  workflow.condition = null;
}

function problemsOf(change: (workflow: Workflow) => void): Record<string, string> {
  const workflow = good();
  change(workflow);
  return checkWorkflow(registry, workflow);
}

test('a workflow that can run passes, with or without a condition, however many steps', () => {
  assert.deepEqual(checkWorkflow(registry, good()), {});
  assert.deepEqual(
    problemsOf((w) => {
      w.condition = null;
    }),
    {},
  );
  // The smallest AREA: one Action, one REAction; the timer's own Action
  assert.deepEqual(
    checkWorkflow(registry, {
      version: 1,
      trigger: { id: 'trigger', type: 'timer.every', params: { minutes: 30 } },
      steps: [echo('node_2', { text: 'at {{ trigger.time }}' })],
      condition: null,
    }),
    {},
  );
  // No maximum: far more than the four the demo needs
  const long = problemsOf((w) => {
    w.condition = null;
    w.steps = Array.from({ length: 30 }, (_, i) => echo(`node_${i + 2}`));
  });
  assert.deepEqual(long, {});
});

test('a condition first, right after the trigger, and a condition with one branch empty are valid', () => {
  assert.deepEqual(
    problemsOf((w) => {
      w.steps = [];
      w.condition!.then = [echo('node_3')];
    }),
    {},
  );
});

test('an unknown node type, or one of the wrong kind for its slot, is refused', () => {
  assert.deepEqual(
    problemsOf((w) => {
      w.trigger.type = 'test.nothing';
      w.steps[0]!.type = 'ghost.echo';
    }),
    { 'trigger.type': 'unknown_node_type', 'steps.0.type': 'unknown_node_type' },
  );
  assert.deepEqual(
    problemsOf((w) => {
      // A REAction as the trigger, an Action as a step
      w.trigger.type = 'test.echo';
      w.condition!.then[0]!.type = 'test.tick';
    }),
    { 'trigger.type': 'wrong_node_kind', 'condition.then.0.type': 'wrong_node_kind' },
  );
});

test('a missing required parameter is refused, one with a default or an optional one is not', () => {
  assert.deepEqual(
    problemsOf((w) => {
      w.steps[0]!.params = {};
    }),
    { 'steps.0.params.text': 'missing_param' },
  );
  // minutes is required but has a default
  const withDefault = good();
  bare(withDefault);
  withDefault.trigger = { id: 'trigger', type: 'timer.every', params: {} };
  assert.deepEqual(checkWorkflow(registry, withDefault), {});
});

test('a parameter the node does not declare, of the wrong type, or outside its choices is refused', () => {
  const lab = (params: Workflow['steps'][number]['params']): Record<string, string> =>
    problemsOf((w) => {
      w.condition = null;
      w.steps = [{ id: 'node_2', type: 'lab.pick', params }];
    });
  assert.deepEqual(lab({ color: 'red', colour: 'red' }), {
    'steps.0.params.colour': 'unknown_param',
  });
  assert.deepEqual(lab({ color: 'blue' }), { 'steps.0.params.color': 'invalid_choice' });
  assert.deepEqual(lab({ color: 'red', count: '4' }), { 'steps.0.params.count': 'invalid_type' });
  assert.deepEqual(lab({ color: 'red', loud: 'yes' }), { 'steps.0.params.loud': 'invalid_type' });
  assert.deepEqual(lab({ color: 7 }), { 'steps.0.params.color': 'invalid_type' });
  assert.deepEqual(lab({ color: 'green', loud: true, count: 4 }), {});
});

test('the node’s own check runs on the constants, and a key path is left to run time', () => {
  assert.deepEqual(
    problemsOf((w) => {
      w.condition = null;
      w.steps = [{ id: 'node_2', type: 'lab.pick', params: { color: 'red', count: 3 } }];
    }),
    { 'steps.0.params.count': 'not_even' },
  );
  assert.deepEqual(
    problemsOf((w) => {
      bare(w);
      w.trigger = { id: 'trigger', type: 'timer.every', params: { minutes: 0 } };
    }),
    { 'trigger.params.minutes': 'out_of_range' },
  );
  assert.deepEqual(
    problemsOf((w) => {
      bare(w);
      w.trigger = { id: 'trigger', type: 'timer.every', params: { minutes: 1.5 } };
    }),
    { 'trigger.params.minutes': 'out_of_range' },
  );
  assert.deepEqual(
    problemsOf((w) => {
      w.condition = null;
      w.steps = [
        { id: 'node_2', type: 'lab.pick', params: { color: 'red', count: '{{ trigger.size }}' } },
      ];
    }),
    {},
  );
});

test('a key path to a node that does not exist, a later node, the node itself or the other branch is refused', () => {
  const at = (change: (w: Workflow) => void) => problemsOf(change)['steps.0.params.text'];
  assert.equal(
    at((w) => {
      w.steps[0]!.params = { text: '{{ node_9.text }}' };
    }),
    'unknown_node',
  );
  assert.equal(
    at((w) => {
      // node_3 exists, but only after this step
      w.steps[0]!.params = { text: '{{ node_3.text }}' };
    }),
    'node_not_earlier',
  );
  assert.equal(
    at((w) => {
      w.steps[0]!.params = { text: '{{ node_2.text }}' };
    }),
    'node_not_earlier',
  );
  assert.deepEqual(
    problemsOf((w) => {
      w.condition!.else = [echo('node_4', { text: '{{ node_3.text }}' })];
    }),
    { 'condition.else.0.params.text': 'node_not_earlier' },
  );
});

test('a key path to a key the node does not declare is refused, an optional key is allowed', () => {
  assert.deepEqual(
    problemsOf((w) => {
      w.steps[0]!.params = { text: '{{ trigger.sender }}' };
    }),
    { 'steps.0.params.text': 'undeclared_key' },
  );
  // Own keys only: the prototype's names are not declared keys
  assert.deepEqual(
    problemsOf((w) => {
      w.steps[0]!.params = { text: '{{ trigger.constructor }}' };
    }),
    { 'steps.0.params.text': 'undeclared_key' },
  );
  assert.deepEqual(
    problemsOf((w) => {
      w.steps[0]!.params = { text: 'Copy: {{ trigger.cc }}' };
    }),
    {},
  );
});

test('a malformed key path is refused rather than sent as text', () => {
  for (const [text, code] of [
    ['{{ Trigger.subject }}', 'key_path_malformed'],
    ['{{ a.b.c }}', 'key_path_malformed'],
    ['{{ trigger }}', 'key_path_malformed'],
    ['{{ trigger.subject', 'key_path_unclosed'],
  ] as const) {
    assert.deepEqual(
      problemsOf((w) => {
        w.steps[0]!.params = { text };
      }),
      { 'steps.0.params.text': code },
      text,
    );
  }
});

test('a number or yes/no parameter takes a constant, or exactly one key path to a key of its type', () => {
  const size = (value: string) =>
    problemsOf((w) => {
      w.steps[0]!.params = { text: 'x', size: value };
    });
  assert.deepEqual(size('{{ trigger.size }}'), {});
  assert.deepEqual(size('{{ trigger.subject }}'), {
    'steps.0.params.size': 'key_path_type_mismatch',
  });
  assert.deepEqual(size('{{ trigger.size }}0'), {
    'steps.0.params.size': 'key_path_type_mismatch',
  });
  assert.deepEqual(size('{{ trigger.size }}{{ trigger.size }}'), {
    'steps.0.params.size': 'key_path_type_mismatch',
  });
});

test('the trigger takes constants only, and a parameter with choices takes no key path', () => {
  assert.deepEqual(
    problemsOf((w) => {
      bare(w);
      w.trigger = { id: 'trigger', type: 'timer.every', params: { minutes: '{{ trigger.time }}' } };
    }),
    { 'trigger.params.minutes': 'key_path_not_allowed' },
  );
  assert.deepEqual(
    problemsOf((w) => {
      w.condition = null;
      w.steps = [{ id: 'node_2', type: 'lab.pick', params: { color: '{{ trigger.subject }}' } }];
    }),
    { 'steps.0.params.color': 'key_path_not_allowed' },
  );
});

test('a condition compares a key declared before it with a constant of its type, by an operator that fits', () => {
  const cond = (left: string, operator: string, right: string | number | boolean) =>
    problemsOf((w) => {
      w.condition!.left = { node: 'trigger', key: left };
      w.condition!.operator = operator as never;
      w.condition!.right = right;
    });
  assert.deepEqual(cond('size', 'greater_than', 3), {});
  assert.deepEqual(cond('subject', 'equals', 'x'), {});
  assert.deepEqual(cond('size', 'contains', 3), { 'condition.operator': 'operator_not_allowed' });
  assert.deepEqual(cond('subject', 'less_than', 'x'), {
    'condition.operator': 'operator_not_allowed',
  });
  assert.deepEqual(cond('size', 'equals', '3'), { 'condition.right': 'right_type_mismatch' });
  assert.deepEqual(cond('subject', 'equals', true), { 'condition.right': 'right_type_mismatch' });
  assert.deepEqual(cond('sender', 'equals', 'x'), { 'condition.left': 'undeclared_key' });
  assert.deepEqual(
    problemsOf((w) => {
      w.condition!.left = { node: 'node_3', key: 'text' };
    }),
    { 'condition.left': 'node_not_earlier' },
  );
  assert.deepEqual(
    problemsOf((w) => {
      w.condition!.left = { node: 'node_2', key: 'text' };
    }),
    {},
  );
});

test('a workflow with no reaction, or a condition whose branches are both empty, is refused', () => {
  assert.deepEqual(
    problemsOf((w) => {
      w.steps = [];
      w.condition = null;
    }),
    { steps: 'no_reaction' },
  );
  assert.deepEqual(
    problemsOf((w) => {
      w.condition!.then = [];
    }),
    { condition: 'condition_without_reaction' },
  );
});

test('node ids: the trigger is `trigger`, the others `node_<n>`, and none repeats, across both branches too', () => {
  assert.deepEqual(
    problemsOf((w) => {
      bare(w);
      w.trigger.id = 'node_1';
      w.steps[0]!.id = 'second';
    }),
    { 'trigger.id': 'invalid_node_id', 'steps.0.id': 'invalid_node_id' },
  );
  assert.deepEqual(
    problemsOf((w) => {
      w.steps.push(echo('node_2'));
      w.condition!.else = [echo('node_3')];
    }),
    { 'steps.1.id': 'duplicate_node_id', 'condition.else.0.id': 'duplicate_node_id' },
  );
});

test('text PostgreSQL cannot store is refused where it is, never as a database error', () => {
  assert.deepEqual(
    problemsOf((w) => {
      w.steps[0]!.params = { text: 'a\0b' };
      w.condition!.right = 'x\ud800';
    }),
    { 'steps.0.params.text': 'invalid_text', 'condition.right': 'invalid_text' },
  );
});

test('every problem comes at once, not the first only', () => {
  const problems = problemsOf((w) => {
    w.trigger.type = 'nope.nope';
    w.steps[0]!.params = { text: '{{ node_9.text }}', extra: 1 };
    w.condition!.operator = 'greater_than';
  });
  assert.deepEqual(problems, {
    'trigger.type': 'unknown_node_type',
    'steps.0.params.text': 'unknown_node',
    'steps.0.params.extra': 'unknown_param',
  });
});
