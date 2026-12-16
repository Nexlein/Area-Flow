// REAction that posts a message in the Discord channel the user chose when connecting.
import { defineReaction } from '../../engine/contract/index.ts';
import { readAnswer, USER_AGENT } from './api.ts';

/** Discord's limit on the content of one message. */
const MAX_LENGTH = 2000;

export const sendMessage = defineReaction({
  name: 'send_message', // node type id: discord.send_message
  label: { en: 'Send a message', fr: 'Envoyer un message' },
  description: {
    en: 'Posts in the channel you chose when connecting Discord',
    fr: 'Publie dans le salon choisi en connectant Discord',
  },
  params: {
    message: {
      type: 'string',
      required: true,
      label: { en: 'Message', fr: 'Message' },
      description: { en: 'Up to 2000 characters', fr: '2000 caractères au plus' },
    },
  },
  outputs: {
    message_id: { type: 'string', label: { en: 'Message id', fr: 'Identifiant du message' } },
    channel_id: { type: 'string', label: { en: 'Channel id', fr: 'Identifiant du salon' } },
  },
  validate: ({ message }) =>
    message !== undefined && (message === '' || message.length > MAX_LENGTH)
      ? [{ param: 'message', code: 'invalid_message' }]
      : [],
  async run(ctx, { message }) {
    // Checked again: a key path can bring an empty or a long text
    if (message === '') throw new Error('the message is empty');
    // Cut, not refused: a long issue body should still be announced
    const content = message.length > MAX_LENGTH ? `${message.slice(0, MAX_LENGTH - 1)}…` : message;
    const response = await ctx.webhook(
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': USER_AGENT },
        // No mention pings anyone: the text may come from a stranger (an issue's title)
        body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
      },
      // `wait`: Discord answers with the message instead of an empty 204
      { wait: 'true' },
    );
    const sent = (await readAnswer(response)) as { id?: unknown; channel_id?: unknown } | null;
    if (typeof sent?.id !== 'string' || typeof sent.channel_id !== 'string') {
      throw new Error('Discord answered without the message');
    }
    return { message_id: sent.id, channel_id: sent.channel_id };
  },
});
