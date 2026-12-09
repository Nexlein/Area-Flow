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
