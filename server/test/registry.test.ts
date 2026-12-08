// Tests of the registry: which Service declarations start the server and which stop it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ReactionType, ServiceDefinition, Text } from '../src/engine/contract.ts';
import { createRegistry, RegistryError } from '../src/engine/registry.ts';
import { registry } from '../src/services/index.ts';

const text = (en: string): Text => ({ en, fr: `${en} (fr)` });

const echo: ReactionType = {
  kind: 'reaction',
  name: 'echo',
  label: text('Echo'),
  description: text('Returns its text'),
  params: {
    text: {
      type: 'string',
      required: true,
      label: text('Text'),
      description: text('Text to return'),
    },
    unit: {
      type: 'string',
      required: false,
      label: text('Unit'),
      description: text('A fixed choice'),
      choices: [
        { value: 'minutes', label: text('Minutes') },
        { value: 'hours', label: text('Hours') },
      ],
      default: 'minutes',
    },
  },
  outputs: { text: { type: 'string', label: text('Same text') } },
  run: (_ctx, params) => Promise.resolve({ text: String(params.text) }),
};

const testService: ServiceDefinition = {
  id: 'test',
  name: 'Test',
  description: text('Nodes used by tests only'),
  auth: { kind: 'none' },
  origins: ['https://example.com'],
  nodes: [echo],
};

const rejected = (service: ServiceDefinition, why: string): void => {
  assert.throws(() => createRegistry([service]), RegistryError, why);
};

test('the Services the server ships with are valid', () => {
  assert.ok(registry.services());
});

test('a node is found by <service id>.<name>, with its Service', () => {
  const found = createRegistry([testService]);

  assert.deepEqual(found.node('test.echo'), { service: testService, node: echo });
  assert.equal(found.node('test.nope'), undefined);
  assert.deepEqual(found.services(), [testService]);
});

test('a Service or a node declared twice stops startup', () => {
  assert.throws(() => createRegistry([testService, testService]), RegistryError);
  rejected({ ...testService, nodes: [echo, echo] }, 'node twice');
});

test('a name that is not lowercase stops startup', () => {
  rejected({ ...testService, id: 'Test' }, 'Service id');
  rejected({ ...testService, nodes: [{ ...echo, name: 'send-message' }] }, 'node name');
  rejected(
    { ...testService, nodes: [{ ...echo, params: { Text: echo.params.text! } }] },
    'parameter',
  );
  rejected(
    { ...testService, nodes: [{ ...echo, outputs: { 'file.id': echo.outputs.text! } }] },
    'output',
  );
});

test('a text missing in one language stops startup', () => {
  rejected({ ...testService, description: { en: 'Only English', fr: '' } }, 'Service description');
  rejected({ ...testService, nodes: [{ ...echo, label: { en: 'Echo', fr: ' ' } }] }, 'node label');
});

test('an origin that is not https://host stops startup', () => {
  for (const origin of [
    'http://example.com',
    'https://example.com/api',
    'example.com',
    'https://example.com/',
  ]) {
    rejected({ ...testService, origins: [origin] }, origin);
  }
});

test('a default or a choice of the wrong type, or a default outside the choices, stops startup', () => {
  const unit = echo.params.unit!;
  const withUnit = (spec: typeof unit): ServiceDefinition => ({
    ...testService,
    nodes: [{ ...echo, params: { ...echo.params, unit: spec } }],
  });

  rejected(withUnit({ ...unit, default: 5 }), 'default type');
  rejected(withUnit({ ...unit, default: 'days' }), 'default outside choices');
  rejected(
    withUnit({ ...unit, choices: [{ value: 1, label: text('One') }], default: undefined }),
    'choice type',
  );
});
