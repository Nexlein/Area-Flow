// A second Service for the save check's tests: a parameter with choices, a yes/no one, and a node of the wrong kind.
// Never listed in src/services/index.ts.
import {
  defineReaction,
  type ServiceDefinition,
  type Text,
} from '../../src/engine/contract/index.ts';

const text = (en: string): Text => ({ en, fr: `${en} (fr)` });

const pick = defineReaction({
  name: 'pick',
  label: text('Pick'),
  description: text('Takes a choice, a yes/no and a number'),
  params: {
    color: {
      type: 'string',
      required: true,
      label: text('Color'),
      description: text('Red or green'),
      choices: [
        { value: 'red', label: text('Red') },
        { value: 'green', label: text('Green') },
      ],
    },
    loud: { type: 'boolean', required: false, label: text('Loud'), description: text('Yes or no') },
    count: {
      type: 'number',
      required: false,
      label: text('Count'),
      description: text('Even numbers only'),
    },
  },
  outputs: { done: { type: 'boolean', label: text('Done') } },
  validate: ({ count }) =>
    count === undefined || count % 2 === 0 ? [] : [{ param: 'count', code: 'not_even' }],
  run: () => Promise.resolve({ done: true }),
});

export const labService: ServiceDefinition = {
  id: 'lab',
  name: 'Lab',
  description: text('Nodes for the save check tests'),
  auth: { kind: 'none' },
  origins: [],
  actions: [],
  reactions: [pick],
};
