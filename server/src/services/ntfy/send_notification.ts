// REAction that sends a push notification to an ntfy topic.
import { defineReaction } from '../../engine/contract/index.ts';
import { checkedTopic, checkTopic, NTFY_URL, topicParam } from './api.ts';

export const sendNotification = defineReaction({
  name: 'send_notification', // node type id: ntfy.send_notification
  label: { en: 'Send a notification', fr: 'Envoyer une notification' },
  description: {
    en: 'Pushes a message to the devices subscribed to a topic',
    fr: 'Envoie un message aux appareils abonnés à un sujet',
  },
  params: {
    topic: topicParam,
    message: {
      type: 'string',
      required: true,
      label: { en: 'Message', fr: 'Message' },
      description: { en: 'Text of the notification', fr: 'Texte de la notification' },
    },
    title: {
      type: 'string',
      required: false,
      label: { en: 'Title', fr: 'Titre' },
      description: { en: 'Line above the message', fr: 'Ligne au-dessus du message' },
    },
  },
  outputs: {
    message_id: {
      type: 'string',
      label: { en: 'Notification id', fr: 'Identifiant de la notification' },
    },
  },
  validate: checkTopic,
  async run(ctx, { topic, message, title }) {
    // Published as JSON on the root address: a title then holds any character, which an HTTP header cannot
    const response = await ctx.fetch(NTFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ topic: checkedTopic(topic), message, ...(title && { title }) }),
      signal: ctx.signal,
    });
    if (!response.ok) throw new Error(`ntfy answered ${response.status}`);
    const sent = (await response.json().catch(() => null)) as { id?: unknown } | null;
    if (typeof sent?.id !== 'string') throw new Error('ntfy answered without a message id');
    return { message_id: sent.id };
  },
});
