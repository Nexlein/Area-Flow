// The typed client every screen calls the server through: paths and bodies are checked against the OpenAPI, the token is added, a refused token logs out.
import createClient from 'openapi-fetch';
import { session } from '../session/session.ts';
import { ApiRequestError, toRequestError, type ApiError } from './errors.ts';
import type { paths } from './schema.d.ts';

// Same origin by default: the dev server and the production proxy forward `/api` to the server, so the browser needs no CORS and the token never goes cross-site
const configured: unknown = import.meta.env['VITE_API_URL'];
const configuredBase = typeof configured === 'string' && configured !== '' ? configured : '/api';
// Absolute, because a `Request` is built outside the page and cannot resolve `/api` by itself (tests, and the WebView of Android)
export const API_BASE_URL = new URL(configuredBase, window.location.origin)
  .toString()
  .replace(/\/$/, '');

/** `GET`, `POST`... typed by the server's OpenAPI: a path or field it does not declare fails the typecheck. */
export const api = createClient<paths>({
  baseUrl: API_BASE_URL,
  // Looked up at each call, so a test can replace the network without touching the client
  fetch: (request) => globalThis.fetch(request),
});

api.use({
  onRequest({ request }) {
    const token = session.token();
    if (token !== null) request.headers.set('Authorization', `Bearer ${token}`);
    return request;
  },
  onResponse({ request, response }) {
    // The server refused our token (expired, revoked): the route guard then leads to login. A 401 without a token is a login attempt failing, left to its screen.
    // Only the token this request carried counts: a late 401 for an old token must not end a session started since
    const current = session.token();
    if (
      response.status === 401 &&
      current !== null &&
      request.headers.get('Authorization') === `Bearer ${current}`
    ) {
      session.end();
    }
  },
});

/** What `api.GET(...)` and the like resolve to: a body or the server's error. */
interface Reply<Data> {
  data?: Data;
  error?: unknown;
  response: Response;
}

function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'code' in value &&
    typeof value.code === 'string' &&
    'message' in value &&
    typeof value.message === 'string'
  );
}

/**
 * Turns a call into its body, or throws an `ApiRequestError`: the one way a screen reads the server, so every failure
 * (an error answer, a lost network) reaches the screen the same way. Use: `await call(api.GET('/me'))`.
 */
export async function call<Data>(request: Promise<Reply<Data>>): Promise<Data> {
  let reply: Reply<Data>;
  try {
    reply = await request;
  } catch (failure) {
    throw toRequestError(failure);
  }
  if (reply.error !== undefined) {
    throw isApiError(reply.error)
      ? new ApiRequestError(reply.response.status, reply.error)
      : new ApiRequestError(reply.response.status, {
          code: 'UNKNOWN',
          message: `Unexpected answer (HTTP ${reply.response.status})`,
        });
  }
  return reply.data as Data;
}
