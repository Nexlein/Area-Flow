// Tests of ctx.fetch: a node reaches only its Service's origins, redirects included, and stops at its deadline.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { OriginError, serviceFetch, TimeoutError, withDeadline } from '../src/engine/run/index.ts';

/** Replaces the global fetch with answers by URL; returns the URLs and methods asked, in order. */
function fakeFetch(answers: Record<string, () => Response>): string[] {
  const asked: string[] = [];
  mock.method(globalThis, 'fetch', (input: URL, init: RequestInit) => {
    asked.push(`${init.method ?? 'GET'} ${input.href}`);
    const answer = answers[input.href];
    return Promise.resolve(answer ? answer() : new Response('not found', { status: 404 }));
  });
  return asked;
}

const redirect =
  (to: string, status = 302) =>
  () =>
    new Response(null, { status, headers: { location: to } });

const ctxFetch = () => serviceFetch(['https://api.example.com'], new AbortController().signal);

test('a URL outside the Service origins is refused before any request', async (t) => {
  t.after(() => mock.restoreAll());
  const asked = fakeFetch({});

  for (const url of [
    'https://evil.com/',
    'https://api.example.com.evil.com/',
    'http://api.example.com/',
  ]) {
    await assert.rejects(ctxFetch()(url), OriginError, url);
  }
  assert.deepEqual(asked, []);
});

test('a redirect within the origins is followed; to another origin it is refused', async (t) => {
  t.after(() => mock.restoreAll());
  const asked = fakeFetch({
    'https://api.example.com/old': redirect('/new'),
    'https://api.example.com/new': () => new Response('ok'),
    'https://api.example.com/leak': redirect('https://evil.com/steal'),
  });

  assert.equal(await (await ctxFetch()('https://api.example.com/old')).text(), 'ok');
  await assert.rejects(ctxFetch()('https://api.example.com/leak'), OriginError);
  assert.deepEqual(asked, [
    'GET https://api.example.com/old',
    'GET https://api.example.com/new',
    'GET https://api.example.com/leak',
  ]);
});

test('a POST redirected with 303 continues as a GET; a redirect loop stops', async (t) => {
  t.after(() => mock.restoreAll());
  const asked = fakeFetch({
    'https://api.example.com/post': redirect('/done', 303),
    'https://api.example.com/done': () => new Response('ok'),
    'https://api.example.com/loop': redirect('/loop'),
  });

  await ctxFetch()('https://api.example.com/post', { method: 'POST', body: 'x' });
  assert.deepEqual(asked.slice(0, 2), [
    'POST https://api.example.com/post',
    'GET https://api.example.com/done',
  ]);
  await assert.rejects(ctxFetch()('https://api.example.com/loop'), /more than 5 redirects/);
});

test('a node that ignores its signal still stops at the deadline', async () => {
  const controller = new AbortController();
  const late = withDeadline(new Promise<never>(() => {}), controller.signal);
  controller.abort();
  await assert.rejects(late, TimeoutError);
});

test('for an OAuth2 Service the owner’s token is added after the origin check, and kept only on same-origin redirects', async (t) => {
  t.after(() => mock.restoreAll());
  const seen: (string | null)[] = [];
  mock.method(globalThis, 'fetch', (input: URL, init: RequestInit) => {
    seen.push(new Headers(init.headers).get('authorization'));
    if (input.pathname === '/old') return Promise.resolve(redirect('/new')());
    if (input.pathname === '/upload')
      return Promise.resolve(redirect('https://cdn.example.com/f')());
    return Promise.resolve(new Response('ok'));
  });
  let lookups = 0;
  const authorize = () => {
    lookups++;
    return Promise.resolve('owner-token');
  };
  const fetchAs = serviceFetch(
    ['https://api.example.com', 'https://cdn.example.com'],
    new AbortController().signal,
    authorize,
  );

  await assert.rejects(fetchAs('https://evil.com/'), OriginError);
  assert.equal(lookups, 0, 'a URL the Service does not own never gets the token');

  // A node's own Authorization header is replaced: it cannot pick whose account it uses
  await fetchAs('https://api.example.com/old', { headers: { authorization: 'Bearer forged' } });
  assert.deepEqual(seen, ['Bearer owner-token', 'Bearer owner-token']);
  assert.equal(lookups, 1, 'one lookup per call, not per redirect');

  // Another origin of the Service (a CDN, an upload host) never gets it, as browsers do (Fetch standard)
  seen.length = 0;
  await fetchAs('https://api.example.com/upload');
  assert.deepEqual(seen, ['Bearer owner-token', null]);
});

test('a Service with no account sends no Authorization header of ours', async (t) => {
  t.after(() => mock.restoreAll());
  const seen: (string | null)[] = [];
  mock.method(globalThis, 'fetch', (_input: URL, init: RequestInit) => {
    seen.push(new Headers(init.headers).get('authorization'));
    return Promise.resolve(new Response('ok'));
  });
  await ctxFetch()('https://api.example.com/', { headers: { 'x-api': '1' } });
  assert.deepEqual(seen, [null]);
});
