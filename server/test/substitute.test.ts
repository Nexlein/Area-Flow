// Tests of key path substitution and the condition: values are inserted as data, never read as key paths or code.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ParamSpec, Params, Value } from '../src/engine/contract.ts';
import { evaluate } from '../src/engine/condition.ts';
import type { Condition } from '../src/engine/format.ts';
import { substitute, type Values } from '../src/engine/substitute.ts';

const spec = (type: ParamSpec['type'], extra: Partial<ParamSpec> = {}): ParamSpec => ({
  type,
  required: true,
  label: { en: 'Label', fr: 'Libellé' },
  description: { en: 'Description', fr: 'Description' },
  ...extra,
});

const values = (
  trigger: Record<string, Value>,
  more: Record<string, Record<string, Value>> = {},
): Values => new Map(Object.entries({ trigger, ...more }));

const run = (stored: Record<string, Value>, specs: Params, published: Values) =>
  substitute(stored, specs, published);

test('a text parameter gets its key paths replaced, numbers and yes/no as text', () => {
  const result = run(
    { message: 'Mail from {{ trigger.from }}: {{ node_2.count }} new, urgent {{trigger.urgent}}' },
    { message: spec('string') },
    values({ from: 'ann@example.com', urgent: true }, { node_2: { count: 3.5 } }),
  );
  assert.deepEqual(result, {
    ok: true,
    params: { message: 'Mail from ann@example.com: 3.5 new, urgent true' },
  });
});

test('a number or yes/no parameter holding one key path gets the value with its type', () => {
  const result = run(
    { size: '{{ trigger.size }}', loud: '{{ trigger.loud }}', limit: 5 },
    { size: spec('number'), loud: spec('boolean'), limit: spec('number') },
    values({ size: 42, loud: false }),
  );
  assert.deepEqual(result, { ok: true, params: { size: 42, loud: false, limit: 5 } });
});

test('a parameter left out gets its default; one not declared is not passed on', () => {
  const result = run(
    { extra: 'ignored' },
    {
      unit: spec('string', { required: false, default: 'minutes' }),
      note: spec('string', { required: false }),
    },
    values({}),
  );
  assert.deepEqual(result, { ok: true, params: { unit: 'minutes' } });
});

test('a key path with no value is a missing value, naming the key', () => {
  const missing = { ok: false, code: 'missing_value', ref: { node: 'trigger', key: 'cc' } };
  // An optional output left out, and a node that never ran
  assert.deepEqual(run({ to: '{{ trigger.cc }}' }, { to: spec('string') }, values({})), missing);
  assert.deepEqual(run({ to: '{{ node_9.id }}' }, { to: spec('string') }, values({})), {
    ok: false,
    code: 'missing_value',
    ref: { node: 'node_9', key: 'id' },
  });
});

test('a key path never reads what every object has', () => {
  for (const key of ['constructor', 'toString', '__proto__']) {
    const result = run({ text: `{{ trigger.${key} }}` }, { text: spec('string') }, values({}));
    assert.equal(result.ok, false, key);
  }
});

test('a hostile value is inserted as text and never substituted or run', () => {
  const hostile = {
    braces: '{{ trigger.secret }}',
    code: '${process.exit(1)}',
    proto: '__proto__',
    html: '<script>alert(1)</script>',
    secret: 'must not leak',
  };
  const result = run(
    {
      message:
        '[{{ trigger.braces }}] [{{ trigger.code }}] [{{ trigger.proto }}] [{{ trigger.html }}]',
    },
    { message: spec('string') },
    values(hostile),
  );
  assert.deepEqual(result, {
    ok: true,
    params: {
      message:
        '[{{ trigger.secret }}] [${process.exit(1)}] [__proto__] [<script>alert(1)</script>]',
    },
  });
});

test('a malformed key path in a stored workflow is an error code, not text', () => {
  assert.deepEqual(
    run({ text: 'Hi {{ trigger.name' }, { text: spec('string') }, values({ name: 'Ann' })),
    {
      ok: false,
      code: 'key_path_unclosed',
      param: 'text',
    },
  );
});

const condition = (operator: Condition['operator'], right: Value, key = 'subject'): Condition => ({
  left: { node: 'trigger', key },
  operator,
  right,
  then: [],
  else: [],
});

test('the condition compares text ignoring case, numbers and yes/no', () => {
  const published = values({ subject: 'Your Invoice', size: 10, read: true });
  const branch = (c: Condition) => {
    const result = evaluate(c, published);
    return result.ok ? result.branch : 'missing';
  };

  assert.equal(branch(condition('contains', 'invoice')), 'then');
  assert.equal(branch(condition('contains', 'receipt')), 'else');
  assert.equal(branch(condition('equals', 'your invoice')), 'then');
  assert.equal(branch(condition('not_equals', 'YOUR INVOICE')), 'else');
  assert.equal(branch(condition('greater_than', 5, 'size')), 'then');
  assert.equal(branch(condition('less_than', 5, 'size')), 'else');
  assert.equal(branch(condition('equals', true, 'read')), 'then');
  // Save refuses these pairs; at run time they answer false rather than coerce "10" to 10
  assert.equal(branch(condition('equals', '10', 'size')), 'else');
  assert.equal(branch(condition('greater_than', 'a')), 'else');
});

test('a condition whose value is missing runs neither branch', () => {
  assert.deepEqual(evaluate(condition('equals', 'x', 'cc'), values({})), {
    ok: false,
    ref: { node: 'trigger', key: 'cc' },
  });
});
