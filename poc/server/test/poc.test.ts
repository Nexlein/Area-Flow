// Tests of the save-time check, the key path substitution and the OpenAPI description; none needs a database.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app.ts';
import type { PrismaClient } from '../src/db.ts';
import { render } from '../src/template.ts';
import { validateWorkflow, type WorkflowInput } from '../src/validate.ts';

const valid: WorkflowInput = {
  name: 'Heartbeat',
  nodes: [
    { type: 'timer.every', params: { seconds: 10 } },
    { type: 'log.write', params: { message: 'Tick {{ trigger.tick }} at {{ trigger.time }}' } },
    { type: 'log.write', params: { message: 'Previous line: {{ node_1.line }}' } },
  ],
};

const withMessage = (message: string): WorkflowInput => ({
  name: 'x',
  nodes: [valid.nodes[0]!, { type: 'log.write', params: { message } }],
});

test('a valid workflow has no save error', () => {
  assert.deepEqual(validateWorkflow(valid), []);
});

test('a key the node does not publish is rejected at save', () => {
  const errors = validateWorkflow(withMessage('{{ trigger.subject }}'));
  assert.deepEqual(errors, [
    {
      path: 'nodes[1].params.message',
      message: '{{ trigger.subject }}: trigger publishes time, tick',
    },
  ]);
});

test('a reference to the node itself or a later node is rejected', () => {
  const errors = validateWorkflow(withMessage('{{ node_1.line }}'));
  assert.equal(errors.length, 1);
  assert.match(errors[0]!.message, /not an earlier node/);
});

test('malformed key paths, unknown types and missing parameters are all reported', () => {
  const errors = validateWorkflow({
    name: 'x',
    nodes: [
      { type: 'timer.every', params: { seconds: 2 } },
      { type: 'log.write', params: { message: '{{ trigger }} {{ constructor.constructor }}' } },
      { type: 'nope', params: {} },
      { type: 'discord.send', params: { webhook_url: '{{ trigger.time }}' } },
    ],
  });
  assert.deepEqual(
    errors.map((e) => e.path),
    [
      'nodes[0].params.seconds',
      'nodes[1].params.message',
      'nodes[1].params.message',
      'nodes[2].type',
      'nodes[3].params.webhook_url',
      'nodes[3].params.content',
    ],
  );
});

test('substitution replaces data, leaves missing values empty and never expands a substituted value', () => {
  const scope = { trigger: { time: 'noon', tick: '{{ node_1.line }}' } };
  assert.equal(render('At {{ trigger.time }}, {{trigger.missing}}!', scope), 'At noon, !');
  assert.equal(
    render('{{ trigger.tick }}', { ...scope, node_1: { line: 'leak' } }),
    '{{ node_1.line }}',
  );
  assert.equal(render('{{ trigger.constructor }}', scope), '');
});

test('the OpenAPI description lists every route with its error responses', async () => {
  const app = await buildApp({} as PrismaClient, []);
  await app.ready();
  const paths = (
    app.swagger() as unknown as { paths: Record<string, Record<string, { responses: object }>> }
  ).paths;
  const operations = Object.entries(paths).flatMap(([path, ops]) =>
    Object.entries(ops).map(
      ([method, op]) => `${method.toUpperCase()} ${path} ${Object.keys(op.responses).join(',')}`,
    ),
  );
  assert.deepEqual(operations.sort(), [
    'DELETE /workflows/{id} 204,400,404',
    'GET /about.json 200',
    'GET /workflows 200',
    'PATCH /workflows/{id} 200,400,404',
    'POST /workflows 201,400',
  ]);
  await app.close();
});
