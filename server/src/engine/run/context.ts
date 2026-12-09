// What a node gets from the engine to reach its Service: a fetch held to the Service's origins, and a deadline.
// Rules: docs/architecture/workflow-model.md ("Node types").
import type { NodeContext } from '../contract/index.ts';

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

export class OriginError extends Error {
  constructor(origin: string) {
    super(`${origin} is not one of the Service's origins`);
    this.name = 'OriginError';
  }
}

/**
 * `ctx.fetch` for one Service: reaches only `origins`, follows a redirect only to one of them, and is aborted with the
 * step. The owner's credentials are added here for an OAuth2 Service (S1, #112), so a node never holds a token.
 */
export function serviceFetch(
  origins: readonly string[],
  signal: AbortSignal,
): NodeContext['fetch'] {
  return async (url, init = {}) => {
    let target = new URL(url);
    let request: RequestInit = {
      ...init,
      redirect: 'manual',
      signal: init.signal ? AbortSignal.any([init.signal, signal]) : signal,
    };

    for (let hop = 0; ; hop++) {
      if (!origins.includes(target.origin)) throw new OriginError(target.origin);
      const response = await fetch(target, request);
      const location = response.headers.get('location');
      if (!REDIRECT.has(response.status) || location === null) return response;
      if (hop === MAX_REDIRECTS) throw new Error(`more than ${MAX_REDIRECTS} redirects`);

      target = new URL(location, target);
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
