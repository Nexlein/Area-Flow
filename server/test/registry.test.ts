// Tests of the registry: which Service declarations start the server and which stop it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createRegistry,
  defineAction,
  type ParamSpec,
  type ReactionType,
  RegistryError,
  type ServiceDefinition,
  type Text,
} from '../src/engine/contract/index.ts';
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

const tick = defineAction({
  name: 'tick',
  label: text('Tick'),
  description: text('Never fires'),
  params: {},
  outputs: {},
  poll: (_ctx, _params, cursor) => Promise.resolve({ events: [], cursor: cursor ?? 'now' }),
});

const testService: ServiceDefinition = {
  id: 'test',
  name: 'Test',
  description: text('Nodes used by tests only'),
  auth: { kind: 'none' },
  origins: ['https://example.com'],
  actions: [tick],
  reactions: [echo],
};

const withNode = (node: Partial<ReactionType>): ServiceDefinition => ({
  ...testService,
  reactions: [{ ...echo, ...node }],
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

test('a node is found by <service id>.<name> and its kind, with its Service', () => {
  const found = createRegistry([testService]);

  assert.deepEqual(found.reaction('test.echo'), { service: testService, node: echo });
  assert.deepEqual(found.action('test.tick'), { service: testService, node: tick });
  assert.equal(found.reaction('test.nope'), undefined);
  // Asking for the wrong kind finds nothing, so a REAction can never be polled
  assert.equal(found.action('test.echo'), undefined);
  assert.equal(found.reaction('test.tick'), undefined);
  assert.deepEqual(found.services(), [testService]);
});

test('a Service or a node declared twice stops startup', () => {
  assert.throws(() => createRegistry([testService, testService]), /registered twice/);
  rejected({ ...testService, reactions: [echo, echo] }, /declared twice/);
  rejected(
    { ...testService, actions: [{ ...tick, name: 'echo' }] },
    /test\.echo is declared twice/,
  );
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

const oauth2 = {
  kind: 'oauth2',
  authorizeUrl: 'https://provider.example.com/oauth/authorize',
  tokenUrl: 'https://provider.example.com/oauth/token',
  scopes: ['repo', 'read:user'],
} as const;

test('an OAuth2 Service with HTTPS endpoints and valid scopes starts', () => {
  const registry = createRegistry([
    { ...testService, auth: { ...oauth2, revokeUrl: 'https://provider.example.com/revoke' } },
  ]);
  assert.equal(registry.services()[0]?.auth.kind, 'oauth2');
});

test('an OAuth2 endpoint that is not https:// stops startup: the code and the secret travel there', () => {
  for (const field of ['authorizeUrl', 'tokenUrl', 'revokeUrl'] as const) {
    for (const url of ['http://provider.example.com/token', 'provider.example.com/token']) {
      rejected(
        { ...testService, auth: { ...oauth2, [field]: url } },
        new RegExp(`${field} must be an https:// URL`),
      );
    }
  }
});

test('a scope that cannot travel in the space-separated scope list stops startup', () => {
  for (const scope of ['', 'two words', 'quote"d']) {
    rejected({ ...testService, auth: { ...oauth2, scopes: [scope] } }, /is not a valid scope/);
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
