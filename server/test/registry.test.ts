// Tests of the registry: which Service declarations start the server and which stop it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ParamSpec, ReactionType, ServiceDefinition, Text } from '../src/engine/contract.ts';
import { createRegistry, RegistryError } from '../src/engine/registry.ts';
import { services } from '../src/services/index.ts';

const text = (en: string): Text => ({ en, fr: `${en} (fr)` });
const noFrench = (en: string): Text => ({ en, fr: ' ' });

const unit: ParamSpec = {
  type: 'string',
  required: false,
  label: text('Unit'),
  description: text('A fixed choice'),
  choices: [
    { value: 'minutes', label: text('Minutes') },
    { value: 'hours', label: text('Hours') },
  ],
  default: 'minutes',
};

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
    unit,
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

const withNode = (node: Partial<ReactionType>): ServiceDefinition => ({
  ...testService,
  nodes: [{ ...echo, ...node }],
});
const withUnit = (spec: Partial<ParamSpec>): ServiceDefinition =>
  withNode({ params: { ...echo.params, unit: { ...unit, ...spec } } });

function rejected(service: ServiceDefinition, message: RegExp): void {
  assert.throws(
    () => createRegistry([service]),
    (error: unknown) => {
      assert.ok(error instanceof RegistryError);
      assert.match(error.message, message);
      return true;
    },
  );
}

test('the Services the server ships with are valid', () => {
  assert.doesNotThrow(() => createRegistry(services));
});

test('a node is found by <service id>.<name>, with its Service', () => {
  const found = createRegistry([testService]);

  assert.deepEqual(found.node('test.echo'), { service: testService, node: echo });
  assert.equal(found.node('test.nope'), undefined);
  assert.deepEqual(found.services(), [testService]);
});

test('a Service or a node declared twice stops startup', () => {
  assert.throws(() => createRegistry([testService, testService]), /registered twice/);
  rejected({ ...testService, nodes: [echo, echo] }, /declared twice/);
});

test('a name that is not lowercase, or is reserved, stops startup', () => {
  rejected({ ...testService, id: 'Test' }, /Service id Test must be lowercase/);
  rejected(withNode({ name: 'send-message' }), /node name must be lowercase/);
  rejected(withNode({ name: '' }), /node name must be lowercase/);
  rejected(withNode({ params: { Text: echo.params.text! } }), /parameter Text must be lowercase/);
  rejected(
    withNode({ outputs: { 'file.id': echo.outputs.text! } }),
    /output file\.id must be lowercase/,
  );
  rejected(
    withNode({ outputs: { constructor: echo.outputs.text! } }),
    /output constructor is reserved/,
  );
  rejected({ ...testService, name: ' ' }, /name is empty/);
});

test('a text missing in one language stops startup, wherever it is', () => {
  rejected({ ...testService, description: noFrench('Service') }, /description has no fr text/);
  rejected(withNode({ label: noFrench('Echo') }), /label has no fr text/);
  rejected(withUnit({ label: noFrench('Unit') }), /params\.unit: label has no fr text/);
  rejected(
    withUnit({ choices: [{ value: 'minutes', label: noFrench('Minutes') }] }),
    /choice label has no fr text/,
  );
  rejected(
    withNode({ outputs: { text: { type: 'string', label: noFrench('Same text') } } }),
    /outputs\.text: label has no fr text/,
  );
});

test('an origin that is not https://host stops startup', () => {
  for (const origin of [
    'http://example.com',
    'https://example.com/api',
    'example.com',
    'https://example.com/',
  ]) {
    rejected({ ...testService, origins: [origin] }, /must be https:\/\/host/);
  }
});

test('wrong choices or default stop startup', () => {
  rejected(withUnit({ default: 5 }), /default is not a string/);
  rejected(withUnit({ default: 'days' }), /default is not one of its choices/);
  rejected(
    withUnit({ choices: [{ value: 1, label: text('One') }], default: undefined }),
    /choice 1 is not a string/,
  );
  rejected(withUnit({ choices: [], default: undefined }), /choices is empty/);
  rejected(
    withUnit({
      choices: [
        { value: 'minutes', label: text('Minutes') },
        { value: 'minutes', label: text('Again') },
      ],
    }),
    /choice minutes is listed twice/,
  );
});
