// ntfy: push notifications through topics of ntfy.sh, with no account.
import type { ServiceDefinition } from '../../engine/contract/index.ts';
import { newMessage } from './new_message.ts';
import { sendNotification } from './send_notification.ts';

export const ntfy: ServiceDefinition = {
  id: 'ntfy', // node type ids ntfy.*
  name: 'ntfy',
  description: {
    en: 'Push notifications to your phone',
    fr: 'Des notifications sur votre téléphone',
  },
  auth: { kind: 'none' },
  origins: ['https://ntfy.sh'],
  actions: [newMessage],
  reactions: [sendNotification],
};
