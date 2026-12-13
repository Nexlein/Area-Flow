// Tests of the typed API client: it adds the token, turns every failure into one error type, and a refused token ends the session.
import { expect, test } from 'vitest';
import { api, call } from '../src/shared/api/client.ts';
import { ApiRequestError } from '../src/shared/api/errors.ts';
import { session } from '../src/shared/session/session.ts';
import { json, stubServer } from './support/server.ts';

test('a request carries the session token as a bearer', async () => {
  const server = stubServer(() => json(200, { id: 'u1', email: 'ada@example.com' }));
  session.start('secret-token');

  await expect(call(api.GET('/me'))).resolves.toEqual({ id: 'u1', email: 'ada@example.com' });

  expect(server.mock.calls[0]?.[0].headers.get('Authorization')).toBe('Bearer secret-token');
});

test('without a session, no Authorization header is sent', async () => {
  const server = stubServer(() => json(200, { status: 'ok' }));

  await call(api.GET('/health'));

  expect(server.mock.calls[0]?.[0].headers.has('Authorization')).toBe(false);
});

test('the call goes to the /api prefix of the page origin', async () => {
  const server = stubServer(() => json(200, { status: 'ok' }));

  await call(api.GET('/health'));

  expect(new URL(server.mock.calls[0]?.[0].url ?? '').pathname).toBe('/api/health');
});

test("the server's error keeps its status and code", async () => {
  stubServer(() => json(500, { code: 'INTERNAL', message: 'boom' }));

  const failure = await call(api.GET('/health')).catch((e: unknown) => e);

  expect(failure).toBeInstanceOf(ApiRequestError);
  expect(failure).toMatchObject({ status: 500, code: 'INTERNAL' });
});

test('an answer that is not the error shape becomes UNKNOWN', async () => {
  stubServer(() => json(500, { oops: true }));

  await expect(call(api.GET('/health'))).rejects.toMatchObject({ status: 500, code: 'UNKNOWN' });
});

test('a lost network becomes NETWORK with status 0', async () => {
  stubServer(() => Promise.reject(new TypeError('Failed to fetch')));

  await expect(call(api.GET('/health'))).rejects.toMatchObject({ status: 0, code: 'NETWORK' });
});

test('a 401 on a logged-in call ends the session', async () => {
  stubServer(() =>
    json(401, { code: 'UNAUTHENTICATED', message: 'A valid bearer session is required' }),
  );
  session.start('expired');

  await expect(call(api.GET('/me'))).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });

  expect(session.isLoggedIn()).toBe(false);
  expect(localStorage.getItem('area-flow.session')).toBeNull();
});

test('a late 401 for an old token does not end the session started since', async () => {
  stubServer(() => {
    session.start('fresh');
    return json(401, { code: 'UNAUTHENTICATED', message: 'A valid bearer session is required' });
  });
  session.start('old');

  await expect(call(api.GET('/me'))).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });

  expect(session.token()).toBe('fresh');
});

test('a path the OpenAPI does not declare fails the typecheck', async () => {
  stubServer(() => json(404, { code: 'NOT_FOUND', message: 'no such route' }));

  // @ts-expect-error `/nowhere` is not in server/openapi.json: this line compiling would mean the contract is no longer enforced
  await api.GET('/nowhere');
});
