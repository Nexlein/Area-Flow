// A small about.json for the builder's tests: one Service with a trigger, and two reactions of different parameter kinds.
import type { About } from '../../src/web/builder/model.ts';

const text = (en: string, fr: string) => ({ en, fr });

export const ABOUT: About = {
  version: 1,
  services: [
    {
      id: 'demo',
      name: 'Demo',
      description: text('Nodes for the tests', 'Nœuds pour les tests'),
      auth: 'none',
      actions: [
        {
          id: 'demo.new_email',
          label: text('New email', 'Nouvel email'),
          description: text('Fires on each email', 'Se déclenche à chaque email'),
          params: {},
          outputs: {
            subject: { type: 'string', label: text('Subject', 'Objet'), optional: false },
            size: { type: 'number', label: text('Size', 'Taille'), optional: false },
            urgent: { type: 'boolean', label: text('Urgent', 'Urgent'), optional: true },
          },
        },
        {
          id: 'demo.every',
          label: text('Every period', 'À chaque période'),
          description: text('Fires on a period', 'Se déclenche à chaque période'),
          params: {
            unit: {
              type: 'string',
              required: true,
              label: text('Unit', 'Unité'),
              description: text('The unit of the period', 'L’unité de la période'),
              choices: [
                { value: 'minutes', label: text('Minutes', 'Minutes') },
                { value: 'hours', label: text('Hours', 'Heures') },
              ],
            },
          },
          outputs: {},
        },
      ],
      reactions: [
        {
          id: 'demo.send',
          label: text('Send a message', 'Envoyer un message'),
          description: text('Sends a message', 'Envoie un message'),
          params: {
            text: {
              type: 'string',
              required: true,
              label: text('Message', 'Message'),
              description: text('What to send', 'Ce qu’il faut envoyer'),
            },
            size: {
              type: 'number',
              required: false,
              label: text('Size', 'Taille'),
              description: text('How big', 'De quelle taille'),
            },
            loud: {
              type: 'boolean',
              required: false,
              label: text('Loud', 'Fort'),
              description: text('Whether it is loud', 'S’il est fort'),
            },
          },
          outputs: {
            text: { type: 'string', label: text('Sent text', 'Texte envoyé'), optional: false },
          },
        },
        {
          id: 'demo.log',
          label: text('Write a line', 'Écrire une ligne'),
          description: text('Writes a line', 'Écrit une ligne'),
          params: {
            level: {
              type: 'string',
              required: true,
              label: text('Level', 'Niveau'),
              description: text('How important', 'Quelle importance'),
              default: 'info',
              choices: [
                { value: 'info', label: text('Info', 'Info') },
                { value: 'warn', label: text('Warning', 'Avertissement') },
              ],
            },
          },
          outputs: {},
        },
      ],
    },
  ],
};
