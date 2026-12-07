// Tests of the key path syntax of the workflow format.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyPathsIn } from '../src/engine/format.ts';

test('key paths are found with or without spaces inside the braces', () => {
  assert.deepEqual(keyPathsIn('Mail from {{ trigger.from }} about {{node_2.subject}}'), [
    { node: 'trigger', key: 'from' },
    { node: 'node_2', key: 'subject' },
  ]);
});

test('text that is not a key path is left as plain text', () => {
  for (const text of [
    '{{ trigger }}',
    '{{ trigger.from.name }}',
    '{{ Trigger.from }}',
    '{{ 1 + 1 }}',
    'no braces',
  ]) {
    assert.deepEqual(keyPathsIn(text), [], text);
  }
});
