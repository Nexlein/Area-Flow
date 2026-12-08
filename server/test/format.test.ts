// Tests of the key path syntax of the workflow format: what the save check reads, and what it must reject.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseTemplate } from '../src/engine/format.ts';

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

test('text without braces is one plain part, and an empty text has no part', () => {
  assert.deepEqual(parseTemplate('no key path }} here'), {
    ok: true,
    parts: [{ text: 'no key path }} here' }],
  });
  assert.deepEqual(parseTemplate(''), { ok: true, parts: [] });
});

test('a malformed key path is an error, never plain text', () => {
  for (const text of [
    'a {{ trigger }}',
    '{{ trigger.from.name }}',
    '{{ Trigger.from }}',
    '{{ 1 + 1 }}',
    '{{}}',
    'open {{ trigger.from',
    '{{ trigger.from }',
  ]) {
    assert.equal(parseTemplate(text).ok, false, text);
  }
});
