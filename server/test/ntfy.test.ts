// Tests of the ntfy Service with ntfy mocked: what each node asks, what it returns, and what fails its step.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createRegistry, type ReactionContext } from '../src/engine/contract/index.ts';
import { checkOutputs, serviceFetch } from '../src/engine/run/index.ts';
import { newMessage } from '../src/services/ntfy/new_message.ts';
import { ntfy } from '../src/services/ntfy/index.ts';
import { sendNotification } from '../src/services/ntfy/send_notification.ts';
import { services } from '../src/services/index.ts';

function fakeNtfy(answer: () => Response) {
  const calls: { url: string; json: unknown }[] = [];
  mock.method(globalThis, 'fetch', (input: URL, init: RequestInit) => {
    calls.push({
      url: input.href,
      json: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    return Promise.resolve(answer());
  });
  return calls;
}

function context(): ReactionContext {
  const signal = new AbortController().signal;
  return {
    fetch: serviceFetch(ntfy.origins, signal),
    webhook: () => Promise.reject(new Error('ntfy has no webhook')),
    signal,
    log: () => {},
    idempotencyKey: 'run-1:node_2',
  };
}

const line = (id: string, time: number, more: object = {}) =>
  JSON.stringify({ id, time, event: 'message', topic: 'alerts', message: `text ${id}`, ...more });

test('ntfy is registered with one Action and one REAction', () => {
  const registry = createRegistry(services);
  assert.ok(registry.action('ntfy.new_message'));
  assert.ok(registry.reaction('ntfy.send_notification'));
});

test('a notification is published as JSON, its title left out when empty', async (t) => {
  t.after(() => mock.restoreAll());
  const calls = fakeNtfy(() => Response.json({ id: 'abc' }));

  const outputs = await sendNotification.run(context(), {
    topic: 'alerts',
    message: 'Ticket ouvert',
    title: 'Démo',
  });
  assert.deepEqual(outputs, { message_id: 'abc' });
  assert.equal(checkOutputs(sendNotification.outputs, outputs), null);
  assert.equal(calls[0]?.url, 'https://ntfy.sh/');
  assert.deepEqual(calls[0]?.json, { topic: 'alerts', message: 'Ticket ouvert', title: 'Démo' });

  await sendNotification.run(context(), { topic: 'alerts', message: 'hi', title: '' });
  assert.deepEqual(calls[1]?.json, { topic: 'alerts', message: 'hi' });
});

test('a refusal or a topic that is no topic fails the step', async (t) => {
  t.after(() => mock.restoreAll());
  const calls = fakeNtfy(() => new Response('slow down', { status: 429 }));
  await assert.rejects(sendNotification.run(context(), { topic: 'alerts', message: 'hi' }), {
    message: 'ntfy answered 429',
  });
  for (const topic of ['..', 'a/b', '', 'x'.repeat(65)]) {
    await assert.rejects(sendNotification.run(context(), { topic, message: 'hi' }), /topic/);
    assert.deepEqual(sendNotification.validate?.({ topic }), [
      { param: 'topic', code: 'invalid_topic' },
    ]);
  }
  assert.equal(calls.length, 1, 'a bad topic sends nothing');
});

test('the first poll fires nothing and marks now, without a call', async (t) => {
  t.after(() => mock.restoreAll());
  t.mock.timers.enable({ apis: ['Date'], now: 5_000_000 });
  const calls = fakeNtfy(() => new Response(''));
  assert.deepEqual(await newMessage.poll(context(), { topic: 'alerts' }, null), {
    events: [],
    cursor: '5000',
  });
  assert.equal(calls.length, 0);
});

test('a later poll returns the messages since the cursor and moves it', async (t) => {
  t.after(() => mock.restoreAll());
  const calls = fakeNtfy(
    () =>
      new Response(
        `${line('a', 5001, { title: 'Door' })}\n{"event":"keepalive"}\n${line('b', 5009)}\n`,
      ),
  );
  const polled = await newMessage.poll(context(), { topic: 'alerts' }, '5000');

  assert.equal(calls[0]?.url, 'https://ntfy.sh/alerts/json?poll=1&since=5000');
  assert.equal(polled.cursor, '5009');
  assert.deepEqual(polled.events, [
    { key: 'a', outputs: { message: 'text a', title: 'Door' } },
    { key: 'b', outputs: { message: 'text b' } },
  ]);
});

test('no message keeps the cursor; an unreadable answer fails the poll', async (t) => {
  t.after(() => mock.restoreAll());
  let body = '';
  fakeNtfy(() => new Response(body));
  assert.equal((await newMessage.poll(context(), { topic: 'alerts' }, '5000')).cursor, '5000');
  body = '<html>';
  await assert.rejects(newMessage.poll(context(), { topic: 'alerts' }, '5000'), /other than JSON/);
});
