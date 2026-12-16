// What both ntfy nodes share: the server's address, the topic parameter and how a topic is checked.
import type { ParamProblem } from '../../engine/contract/index.ts';

export const NTFY_URL = 'https://ntfy.sh';

// ntfy's own rule for a topic name. It also keeps `.` and `..` out of the address
const TOPIC = /^[-_A-Za-z0-9]{1,64}$/;

/** A topic has no password: the description tells the user, who picks it. */
export const topicParam = {
  type: 'string',
  required: true,
  label: { en: 'Topic', fr: 'Sujet' },
  description: {
    en: 'Letters, digits, - and _. Anyone who knows it can read and write it: pick one hard to guess',
    fr: 'Lettres, chiffres, - et _. Qui le connaît peut le lire et y écrire : choisissez-le difficile à deviner',
  },
} as const;

/** Save check of a topic given as a constant; one a key path brings is checked by `checkedTopic` at run time. */
export function checkTopic(params: { topic?: string }): ParamProblem[] {
  return params.topic === undefined || TOPIC.test(params.topic)
    ? []
    : [{ param: 'topic', code: 'invalid_topic' }];
}

export function checkedTopic(topic: string): string {
  // The value is not repeated: it may come from a key path, a whole message
  if (!TOPIC.test(topic)) throw new Error('the topic is not an ntfy topic name');
  return topic;
}
