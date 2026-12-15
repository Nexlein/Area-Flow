// Tests that every failure answers in the one error shape.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { Type } from 'typebox';
import { buildApp } from '../src/app.ts';
import { createRegistry } from '../src/engine/contract/index.ts';
import { errorResponses, HttpError, type ApiError } from '../src/api/errors.ts';

const registry = createRegistry([]);

async function appWithTestRoutes(): Promise<FastifyInstance> {
  const app = await buildApp({ registry });
  const config = { public: true };
  app.post(
    '/echo',
    {
      config,
      schema: {
        body: Type.Object({ name: Type.String({ minLength: 1 }), age: Type.Integer() }),
        response: { 200: Type.Object({}) },
      },
    },
    () => ({}),
  );
  app.get('/declared', { config, schema: { response: errorResponses(404) } }, () => {
    throw new HttpError(404, 'THING_NOT_FOUND', 'No such thing');
  });
  app.get('/undeclared', { config }, () => {
    throw new HttpError(409, 'CONFLICT', 'Not in the schema');
  });
  app.get('/crash', { config }, () => {
    throw new Error('secret detail');
  });
  return app;
}

test('invalid input answers 400 with each field and the rule it broke', async (t) => {
  const app = await appWithTestRoutes();
  t.after(() => app.close());

  const response = await app.inject({
    method: 'POST',
    url: '/echo',
    payload: { name: '', age: 1 },
  });

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.json(), {
    code: 'VALIDATION_FAILED',
    message: 'Invalid body',
    fields: { name: 'minLength' },
  });
});

test('a missing field is named by its path', async (t) => {
  const app = await appWithTestRoutes();
  t.after(() => app.close());

  const response = await app.inject({ method: 'POST', url: '/echo', payload: { name: 'a' } });

  assert.deepEqual(response.json<ApiError>().fields, { age: 'required' });
});

test('malformed JSON answers 400 BAD_REQUEST', async (t) => {
  const app = await appWithTestRoutes();
  t.after(() => app.close());

  const response = await app.inject({
    method: 'POST',
    url: '/echo',
    headers: { 'content-type': 'application/json' },
    payload: '{',
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.json<ApiError>().code, 'BAD_REQUEST');
});

test('a declared HttpError answers with its status and code', async (t) => {
  const app = await appWithTestRoutes();
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/declared' });

  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.json(), { code: 'THING_NOT_FOUND', message: 'No such thing' });
});

test('an HttpError the schema does not declare becomes a 500', async (t) => {
  const app = await appWithTestRoutes();
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/undeclared' });

  assert.equal(response.statusCode, 500);
});

test('an unexpected error answers 500 without its details', async (t) => {
  const app = await appWithTestRoutes();
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/crash' });

  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.json(), { code: 'INTERNAL', message: 'Internal server error' });
});
