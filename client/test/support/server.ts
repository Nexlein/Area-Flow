// Stand-in for the network in tests: the typed client really runs, only the HTTP answer is scripted.
import { vi } from 'vitest';

/** Replaces `fetch`; returns the mock, whose calls hold the requests the client sent. */
export function stubServer(
  answer: (request: Request) => Response | Promise<Response>,
): ReturnType<typeof vi.fn<(request: Request) => Promise<Response>>> {
  const fetchMock = vi.fn(async (request: Request) => answer(request));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
