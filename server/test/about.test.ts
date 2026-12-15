// Tests of about.json: the catalogue comes from the registry alone, is public, and shows nothing only the server needs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Check } from 'typebox/value';
import { buildApp } from '../src/app.ts';
import { About } from '../src/api/about.ts';
import { createRegistry } from '../src/engine/contract/index.ts';
import { createTestService } from './fixtures/test-service.ts';

async function getAbout() {
  const app = await buildApp({ registry: createRegistry([createTestService().service]) });
  // No Authorization header: the catalogue is public
  const response = await app.inject({ method: 'GET', url: '/about.json' });
  await app.close();
  return response;
}

test('every registered Action and REAction is listed, with no second catalogue', async () => {
  const response = await getAbout();
  assert.equal(response.statusCode, 200);
  const about = response.json<About>();

  assert.ok(Check(About, about));
  assert.equal(about.version, 1);
  const [service] = about.services;
  assert.deepEqual({ id: service?.id, auth: service?.auth }, { id: 'test', auth: 'none' });
  assert.deepEqual(
    service?.actions.map((a) => a.id),
    ['test.tick'],
  );
  assert.deepEqual(
    service?.reactions.map((r) => r.id),
    ['test.echo', 'test.fail', 'test.hang', 'test.bad', 'test.garbled'],
  );
});

test('parameters keep their declaration order; outputs say whether they may be missing', async () => {
  const echo = (await getAbout()).json<About>().services[0]?.reactions[0];

  assert.deepEqual(Object.keys(echo?.params ?? {}), ['text', 'size']);
  assert.deepEqual(echo?.params.text?.required, true);
  assert.deepEqual(echo?.outputs, {
    text: { type: 'string', label: { en: 'Text', fr: 'Text (fr)' }, optional: false },
    size: { type: 'number', label: { en: 'Size', fr: 'Size (fr)' }, optional: true },
  });
});

test('nothing only the server needs reaches a client: no code, no origins', async () => {
  const body = (await getAbout()).body;

  for (const internal of ['poll', 'run', 'validate', 'origins', 'https://example.com']) {
    assert.ok(!body.includes(`"${internal}`), `about.json holds ${internal}`);
  }
});

test('with no Service registered, about.json is an empty catalogue', async () => {
  const app = await buildApp({ registry: createRegistry([]) });
  const response = await app.inject({ method: 'GET', url: '/about.json' });
  await app.close();

  assert.deepEqual(response.json(), { version: 1, services: [] });
});
