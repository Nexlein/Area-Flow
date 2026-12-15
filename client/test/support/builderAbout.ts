// A small about.json for the builder's tests: a Service with a trigger that publishes two keys, and one with a reaction that takes a text.
import type { About } from '../../src/web/builder/catalogue.ts';

const text = (en: string, fr: string = en) => ({ en, fr });

export const about: About = {
  version: 1,
  services: [
    {
      id: 'mail',
      name: 'Mail',
      description: text('Mail'),
      auth: 'none',
      actions: [
        {
          id: 'mail.new_email',
          label: text('New email', 'Nouvel email'),
          description: text('Starts when an email arrives.', 'Démarre à la réception d’un email.'),
          params: {},
          outputs: {
            subject: { type: 'string', label: text('Subject', 'Objet'), optional: false },
            cc: { type: 'string', label: text('CC'), optional: true },
          },
        },
      ],
      reactions: [],
    },
    {
      id: 'chat',
      name: 'Chat',
      description: text('Chat'),
      auth: 'none',
      actions: [],
      reactions: [
        {
          id: 'chat.send',
          label: text('Send a message', 'Envoyer un message'),
          description: text('Posts in a channel.', 'Publie dans un canal.'),
          params: {
            message: {
              type: 'string',
              required: true,
              label: text('Message'),
              description: text('What to post.', 'Ce qu’il faut publier.'),
            },
          },
          outputs: { message_id: { type: 'string', label: text('Id'), optional: false } },
        },
      ],
    },
  ],
};
