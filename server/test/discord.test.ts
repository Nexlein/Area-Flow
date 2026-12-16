// Tests of the Discord Service with Discord mocked: what each node asks, what it returns, and what fails its step.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createRegistry, type ReactionContext } from '../src/engine/contract/index.ts';
import { checkOutputs, serviceFetch, serviceWebhook } from '../src/engine/run/index.ts';
import { discord } from '../src/services/discord/index.ts';
import { newServer } from '../src/services/discord/new_server.ts';
import { sendEmbed } from '../src/services/discord/send_embed.ts';
import { sendMessage } from '../src/services/discord/send_message.ts';
import { services } from '../src/services/index.ts';

const HOOK = 'https://discord.com/api/webhooks/1/s3cret';

function fakeDiscord(answer: () => Response) {
  const calls: { url: string; headers: Headers; json: unknown }[] = [];
  mock.method(globalThis, 'fetch', (input: URL, init: RequestInit) => {
    calls.push({
      url: input.href,
      headers: new Headers(init.headers),
      json: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    return Promise.resolve(answer());
  });
  return calls;
}

function context(): ReactionContext {
  const signal = new AbortController().signal;
  return {
    fetch: serviceFetch(discord.origins, signal, () => Promise.resolve('ada-token')),
    webhook: serviceWebhook(discord.origins, signal, () => Promise.resolve(HOOK)),
    signal,
    log: () => {},
    idempotencyKey: 'run-1:node_2',
  };
}

test('Discord is registered with one Action and two REActions', () => {
  const registry = createRegistry(services);
  assert.ok(registry.action('discord.new_server'));
  assert.ok(registry.reaction('discord.send_message'));
  assert.ok(registry.reaction('discord.send_embed'));
});

test('a card goes to the webhook with its title, text and link, and pings nobody', async (t) => {
  t.after(() => mock.restoreAll());
  const calls = fakeDiscord(() => Response.json({ id: '10', channel_id: '20' }));
  const outputs = await sendEmbed.run(context(), {
    title: 'a'.repeat(300),
    description: 'What moved',
    url: 'https://example.com/1',
  });
  await sendEmbed.run(context(), { title: 'Alone', description: undefined, url: undefined });

  assert.deepEqual(outputs, { message_id: '10', channel_id: '20' });
  assert.equal(checkOutputs(sendEmbed.outputs, outputs), null);
  const sent = calls[0]?.json as { embeds: { title: string }[]; allowed_mentions: object };
  assert.equal(sent.embeds[0]?.title.length, 256);
  assert.deepEqual(sent.allowed_mentions, { parse: [] });
  assert.deepEqual(calls[1]?.json, {
    embeds: [{ title: 'Alone' }],
    allowed_mentions: { parse: [] },
  });
});

test('a card with no title or a link that is not http is refused', async (t) => {
  t.after(() => mock.restoreAll());
  const calls = fakeDiscord(() => Response.json({ id: '10', channel_id: '20' }));
  const bad = { title: '', description: undefined, url: 'javascript:alert(1)' };

  assert.deepEqual(sendEmbed.validate?.(bad), [
    { param: 'title', code: 'invalid_title' },
    { param: 'url', code: 'invalid_url' },
  ]);
  await assert.rejects(sendEmbed.run(context(), bad), /title is empty/);
  await assert.rejects(sendEmbed.run(context(), { ...bad, title: 'x' }), /not an http/);
  assert.deepEqual(calls, []);
});

test('a message goes to the webhook, pings nobody and publishes its ids', async (t) => {
  t.after(() => mock.restoreAll());
  const calls = fakeDiscord(() => Response.json({ id: '10', channel_id: '20' }));
  const outputs = await sendMessage.run(context(), { message: 'hello @everyone' });

  assert.deepEqual(outputs, { message_id: '10', channel_id: '20' });
  assert.equal(checkOutputs(sendMessage.outputs, outputs), null);
  assert.equal(calls[0]?.url, `${HOOK}?wait=true`);
  assert.equal(calls[0]?.headers.has('authorization'), false, 'the user token stays out');
  assert.deepEqual(calls[0]?.json, {
    content: 'hello @everyone',
    allowed_mentions: { parse: [] },
  });
});

test('a long message is cut to the limit, an empty one refused', async (t) => {
  t.after(() => mock.restoreAll());
  const calls = fakeDiscord(() => Response.json({ id: '10', channel_id: '20' }));
  await sendMessage.run(context(), { message: 'a'.repeat(2500) });
  assert.equal((calls[0]?.json as { content: string }).content.length, 2000);

  await assert.rejects(sendMessage.run(context(), { message: '' }), /empty/);
  assert.deepEqual(sendMessage.validate?.({ message: 'a'.repeat(2001) }), [
    { param: 'message', code: 'invalid_message' },
  ]);
});

test('a refusal fails the step without the webhook URL', async (t) => {
  t.after(() => mock.restoreAll());
  fakeDiscord(() => new Response('nope', { status: 404 }));
  await assert.rejects(sendMessage.run(context(), { message: 'hi' }), {
    message: 'Discord answered 404',
  });
});

test('the first poll marks the servers, a later one returns the joined ones', async (t) => {
  t.after(() => mock.restoreAll());
  let list = [{ id: '1', name: 'Old' }];
  const calls = fakeDiscord(() => Response.json(list));

  const first = await newServer.poll(context(), {}, null);
  assert.deepEqual(first.events, []);
  assert.equal(calls[0]?.headers.get('authorization'), 'Bearer ada-token');

  list = [...list, { id: '2', name: 'New' }];
  const second = await newServer.poll(context(), {}, first.cursor);
  assert.deepEqual(second.events, [{ key: '2', outputs: { server_id: '2', name: 'New' } }]);
  assert.deepEqual((await newServer.poll(context(), {}, second.cursor)).events, []);
});
