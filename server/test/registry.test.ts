// Tests of the registry: which Service declarations start the server and which stop it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ReactionType, ServiceDefinition } from '../src/engine/contract.ts';
import { createRegistry, RegistryError } from '../src/engine/registry.ts';
import { registry } from '../src/services/index.ts';

const echo: ReactionType = {
  kind: 'reaction',
  name: 'echo',
  description: 'Returns its text',
  params: { text: { type: 'string', required: true, description: 'Text to return' } },
  outputs: { text: { type: 'string', description: 'The same text' } },
  run: (_ctx, params) => Promise.resolve({ text: String(params.text) }),
};

const testService: ServiceDefinition = {
  id: 'test',
  name: 'Test',
  description: 'Nodes used by tests only',
  auth: { kind: 'none' },
  nodes: [echo],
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

test('a Service registered twice stops startup', () => {
  assert.throws(() => createRegistry([testService, testService]), RegistryError);
});

test('a node declared twice in a Service stops startup', () => {
  assert.throws(() => createRegistry([{ ...testService, nodes: [echo, echo] }]), RegistryError);
});

test('a name that is not lowercase stops startup', () => {
  const cases: ServiceDefinition[] = [
    { ...testService, id: 'Test' },
    { ...testService, nodes: [{ ...echo, name: 'send-message' }] },
    { ...testService, nodes: [{ ...echo, params: { Text: echo.params.text! } }] },
    { ...testService, nodes: [{ ...echo, outputs: { 'file.id': echo.outputs.text! } }] },
  ];
  for (const service of cases) {
    assert.throws(() => createRegistry([service]), RegistryError);
  }
});
