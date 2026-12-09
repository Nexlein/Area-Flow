// Tests of the workflow format: the schema the routes validate with, and the key path syntax the save check reads.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Check } from 'typebox/value';
import { parseTemplate, Workflow } from '../src/engine/workflow/index.ts';

const valid = {
  version: 1,
  trigger: { id: 'trigger', type: 'timer.every', params: { minutes: 5 } },
  steps: [{ id: 'node_2', type: 'ntfy.send', params: { message: 'At {{ trigger.time }}' } }],
  condition: {
    left: { node: 'trigger', key: 'minutes' },
    operator: 'greater_than',
    right: 3,
    then: [{ id: 'node_3', type: 'ntfy.send', params: {} }],
    else: [],
  },
};

test('a workflow of the documented shape passes the schema', () => {
  assert.ok(Check(Workflow, valid));
  assert.ok(Check(Workflow, { ...valid, condition: null }));
});

test('a shape outside the subject bounds or our names fails the schema', () => {
  for (const [why, workflow] of [
    ['unknown version', { ...valid, version: 2 }],
    ['a second condition', { ...valid, conditions: [] }],
    [
      'a node type that is not <service>.<name>',
      { ...valid, trigger: { ...valid.trigger, type: 'timer' } },
    ],
    ['a node id that is not lowercase', { ...valid, steps: [{ ...valid.steps[0], id: 'Node 2' }] }],
    ['an unknown operator', { ...valid, condition: { ...valid.condition, operator: 'matches' } }],
    [
      'a condition inside a branch',
      { ...valid, condition: { ...valid.condition, then: [valid.condition] } },
    ],
  ] as const) {
    assert.equal(Check(Workflow, workflow), false, why);
  }
});

test('text and key paths are split in order, with or without spaces inside the braces', () => {
  assert.deepEqual(parseTemplate('Mail from {{ trigger.from }} about {{node_2.subject}}!'), {
    ok: true,
    parts: [
      { text: 'Mail from ' },
      { ref: { node: 'trigger', key: 'from' } },
      { text: ' about ' },
      { ref: { node: 'node_2', key: 'subject' } },
      { text: '!' },
    ],
  });
});

test('adjacent key paths are two parts with no text between them', () => {
  assert.deepEqual(parseTemplate('{{a.b}}{{c.d}}'), {
    ok: true,
    parts: [{ ref: { node: 'a', key: 'b' } }, { ref: { node: 'c', key: 'd' } }],
  });
});

test('text without braces is one plain part, and an empty text has no part', () => {
  assert.deepEqual(parseTemplate('no key path }} here'), {
    ok: true,
    parts: [{ text: 'no key path }} here' }],
  });
  assert.deepEqual(parseTemplate(''), { ok: true, parts: [] });
});

test('a malformed key path is an error code, never plain text', () => {
  for (const text of [
    'a {{ trigger }}',
    '{{ trigger.from.name }}',
    '{{ Trigger.from }}',
    '{{ 1 + 1 }}',
    '{{}}',
  ]) {
    assert.deepEqual(parseTemplate(text), { ok: false, code: 'key_path_malformed' }, text);
  }
  for (const text of ['open {{ trigger.from', '{{ trigger.from }']) {
    assert.deepEqual(parseTemplate(text), { ok: false, code: 'key_path_unclosed' }, text);
  }
});
