// Tests that the committed OpenAPI description matches the routes, and that it is served.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildApp } from '../src/app.ts';
import { isDocsRoute } from '../src/api/openapi.ts';
import { createRegistry } from '../src/engine/contract/index.ts';
import { OPENAPI_FILE } from '../scripts/openapi.ts';

test('only /docs and what is under it is a docs route', () => {
  assert.equal(isDocsRoute('/docs'), true);
  assert.equal(isDocsRoute('/docs/'), true);
  assert.equal(isDocsRoute('/docs/json'), true);
  // A future route must not become public by sharing the first letters
  assert.equal(isDocsRoute('/docs-export'), false);
  assert.equal(isDocsRoute('/documents'), false);
});

const registry = createRegistry([]);

interface Operation {
  responses: Record<string, unknown>;
  security?: unknown[];
}
type Spec = { paths: Record<string, Record<string, Operation>> };

async function generated(): Promise<Spec> {
  const app = await buildApp({ registry });
  await app.ready();
  const spec = app.swagger() as unknown as Spec;
  await app.close();
  return spec;
}

test('server/openapi.json matches the routes (else: npm run openapi -w server)', async () => {
  const committed: unknown = JSON.parse(readFileSync(OPENAPI_FILE, 'utf8'));
  assert.deepEqual(committed, JSON.parse(JSON.stringify(await generated())));
});

test('every operation documents a success and its errors', async () => {
  for (const [path, methods] of Object.entries((await generated()).paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      const at = `${method.toUpperCase()} ${path}`;
      const statuses = Object.keys(operation.responses);
      // A redirect is the success of a route the browser opens (the OAuth2 callback)
      assert.ok(
        statuses.some((s) => s.startsWith('2') || s.startsWith('3')),
        `${at} has no success response`,
      );
      assert.ok(statuses.includes('500'), `${at} does not document 500`);
      if (operation.security) assert.ok(statuses.includes('401'), `${at} does not document 401`);
    }
  }
});

test('the browsable description is served without a session', async (t) => {
  const app = await buildApp({ registry });
  t.after(() => app.close());

  const ui = await app.inject({ method: 'GET', url: '/docs/' });
  const json = await app.inject({ method: 'GET', url: '/docs/json' });

  assert.equal(ui.statusCode, 200);
  assert.equal(json.statusCode, 200);
  assert.ok(json.json<Spec>().paths['/me']?.get?.security);
});
