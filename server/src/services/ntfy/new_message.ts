// Action that fires when a message is published on an ntfy topic.
import { defineAction } from '../../engine/contract/index.ts';
import { checkedTopic, checkTopic, NTFY_URL, topicParam } from './api.ts';

export const newMessage = defineAction({
  name: 'new_message', // node type id: ntfy.new_message
  label: { en: 'New message', fr: 'Nouveau message' },
  description: {
    en: 'A message is published on a topic, by a phone or a script',
    fr: 'Un message est publié sur un sujet, par un téléphone ou un script',
  },
  params: { topic: topicParam },
  outputs: {
    message: { type: 'string', label: { en: 'Message', fr: 'Message' } },
    title: { type: 'string', label: { en: 'Title', fr: 'Titre' }, optional: true },
  },
  validate: checkTopic,
  async poll(ctx, params, cursor) {
    const topic = checkedTopic(params.topic);
    // The cursor is a Unix time in seconds: a message id would be lost once ntfy drops it from its cache
    const since = cursor === null ? NaN : Number(cursor);
    if (!Number.isSafeInteger(since)) {
      return { events: [], cursor: String(Math.floor(Date.now() / 1000)) };
    }
    const response = await ctx.fetch(`${NTFY_URL}/${topic}/json?poll=1&since=${since}`, {
      signal: ctx.signal,
    });
    if (!response.ok) throw new Error(`ntfy answered ${response.status}`);

    // One JSON object a line, oldest first
    const events: { key: string; outputs: { message: string; title?: string } }[] = [];
    let latest = since;
    for (const line of (await response.text()).split('\n')) {
      if (line.trim() === '') continue;
      const { id, time, event, message, title } = readLine(line);
      if (event !== 'message') continue;
      if (typeof id !== 'string' || typeof time !== 'number' || typeof message !== 'string') {
        throw new Error('ntfy answered without the fields of a message');
      }
      // `since` includes its second: the message read last comes back, and the engine knows its id
      latest = Math.max(latest, time);
      events.push({
        key: id,
        outputs: { message, ...(typeof title === 'string' && { title }) },
      });
    }
    return { events, cursor: String(latest) };
  },
});

function readLine(line: string): Record<string, unknown> {
  try {
    return (JSON.parse(line) ?? {}) as Record<string, unknown>;
  } catch {
    // The parser's own error quotes the line
    throw new Error('ntfy answered with something other than JSON');
  }
}
