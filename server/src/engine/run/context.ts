// What a node gets from the engine to reach its Service: a fetch held to the Service's origins, and a deadline.
// Rules: docs/architecture/workflow-model.md ("Node types").
import type { NodeContext, ServiceDefinition } from '../contract/index.ts';

/** How long a single poll or run may take before its step fails; a slow Service never blocks a loop. */
export const NODE_TIMEOUT_MS = 30_000;

const MAX_REDIRECTS = 5;
const REDIRECT = new Set([301, 302, 303, 307, 308]);

export class TimeoutError extends Error {
  constructor() {
    super('the Service did not answer in time');
    this.name = 'TimeoutError';
  }
}

/** The owner has no usable account on the Service: never connected, disconnected, or its token refused for good. */
export class NotConnectedError extends Error {
  constructor(serviceName: string) {
    super(`connect the ${serviceName} account again`);
    this.name = 'NotConnectedError';
  }
}

/**
 * The access token of a workflow owner's account on an OAuth2 Service, refreshed when it expires; rejects with
 * NotConnectedError. Given by server.ts (src/subscriptions/credentials.ts): the engine never reads the database.
 */
export type Credentials = (workflowId: string, service: ServiceDefinition) => Promise<string>;

/** Without a credential source (tests, the memory store): every OAuth2 Service is not connected. */
export const noCredentials: Credentials = (_workflowId, service) =>
  Promise.reject(new NotConnectedError(service.name));

export class OriginError extends Error {
  constructor(origin: string) {
    super(`${origin} is not one of the Service's origins`);
    this.name = 'OriginError';
  }
}

/** The webhook URL of a workflow owner's account; rejects with NotConnectedError. Given like Credentials. */
export type Webhooks = Credentials;

/**
 * `ctx.webhook` for one Service: POSTs or whatever `init` says to the owner's stored webhook, on the Service's origins
 * only and with no redirect. The answer is copied without its URL, and a network error loses its cause: both would
 * carry the secret to the node, then to a run record.
 */
export function serviceWebhook(
  origins: readonly string[],
  signal: AbortSignal,
  url?: () => Promise<string>,
): NodeContext['webhook'] {
  return async (init, query = {}) => {
    if (!url) throw new Error('this Service has no webhook');
    const target = new URL(await url());
    if (!origins.includes(target.origin)) throw new OriginError(target.origin);
    for (const [name, value] of Object.entries(query)) target.searchParams.set(name, value);
    let response: Response;
    let body: ArrayBuffer;
    try {
      response = await fetch(target, {
        ...init,
        redirect: 'error',
        signal: init.signal ? AbortSignal.any([init.signal, signal]) : signal,
      });
      body = await response.arrayBuffer();
    } catch {
      throw new Error('the webhook could not be reached');
    }
    // A 204 answer takes no body, not even an empty one
    return new Response(body.byteLength === 0 ? null : body, {
      status: response.status,
      headers: response.headers,
    });
  };
}

/**
 * `ctx.fetch` for one Service: reaches only `origins`, follows a redirect only to one of them, and is aborted with the
 * step. For an OAuth2 Service, `authorize` gives the owner's token, added here: a node never holds it.
 */
export function serviceFetch(
  origins: readonly string[],
  signal: AbortSignal,
  authorize?: () => Promise<string>,
): NodeContext['fetch'] {
  return async (url, init = {}) => {
    let target = new URL(url);
    const headers = new Headers(init.headers);
    let request: RequestInit = {
      ...init,
      headers,
      redirect: 'manual',
      signal: init.signal ? AbortSignal.any([init.signal, signal]) : signal,
    };

    for (let hop = 0; ; hop++) {
      if (!origins.includes(target.origin)) throw new OriginError(target.origin);
      // After the origin check, so a URL the Service does not own never gets the token; ours replaces the node's own
      if (hop === 0 && authorize) headers.set('authorization', `Bearer ${await authorize()}`);
      const response = await fetch(target, request);
      const location = response.headers.get('location');
      if (!REDIRECT.has(response.status) || location === null) return response;
      if (hop === MAX_REDIRECTS) throw new Error(`more than ${MAX_REDIRECTS} redirects`);

      const from = target.origin;
      target = new URL(location, target);
      // Our token stays with the origin it was sent to, as browsers do: another origin of the Service (a CDN) gets none
      if (authorize && target.origin !== from) headers.delete('authorization');
      // As browsers do: 303, and 301 or 302 after a POST, continue as a GET without a body
      const method = (request.method ?? 'GET').toUpperCase();
      if (response.status === 303 || (method === 'POST' && response.status <= 302)) {
        request = { ...request, method: 'GET', body: null };
      }
    }
  };
}

/** Settles with `work`, or rejects when `signal` aborts, even if the node never looks at its signal. */
export function withDeadline<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new TimeoutError());
    if (signal.aborted) return onAbort();
    signal.addEventListener('abort', onAbort, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}
