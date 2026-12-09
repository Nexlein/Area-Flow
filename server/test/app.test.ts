// Tests of the public routes and the not-found answer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app.ts';
import { createRegistry } from '../src/engine/contract/index.ts';
import type { ApiError } from '../src/api/errors.ts';

const registry = createRegistry([]);

test('GET /health answers 200 with status ok', async (t) => {
  const app = await buildApp({ registry });
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/health' });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: 'ok' });
});

test('an unknown route answers 404 in the error shape', async (t) => {
  const app = await buildApp({ registry });
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/nope' });

  assert.equal(response.statusCode, 404);
  assert.equal(response.json<ApiError>().code, 'NOT_FOUND');
});
