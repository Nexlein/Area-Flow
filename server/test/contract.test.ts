// Tests of the typed helpers: tsc refuses a node that misreads its parameters or misses an output.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineAction, defineReaction, type Text } from '../src/engine/contract/index.ts';

const text = (en: string): Text => ({ en, fr: `${en} (fr)` });

// The @ts-expect-error lines are the test: npm run typecheck fails if one of them compiles
const send = defineReaction({
  name: 'send',
  label: text('Send'),
  description: text('Sends a message'),
  params: {
    channel: { type: 'string', required: true, label: text('Channel'), description: text('Where') },
    count: { type: 'number', required: false, label: text('Count'), description: text('How many') },
    loud: {
      type: 'boolean',
      required: false,
      default: false,
      label: text('Loud'),
      description: text('Notify everyone'),
    },
  },
  outputs: {
    message_id: { type: 'string', label: text('Message id') },
    thread: { type: 'string', label: text('Thread'), optional: true },
  },
  run: (_ctx, params) => {
    const channel: string = params.channel;
    // @ts-expect-error a parameter that is neither required nor has a default may be missing
    const count: number = params.count;
    // A default is filled in by the executor, so it is always there
    const loud: boolean = params.loud;
    // @ts-expect-error a typo in a parameter name does not compile
    void params.chanel;
    void [count, loud];
    return Promise.resolve({ message_id: channel });
  },
});

defineReaction({
  ...send,
  outputs: { message_id: { type: 'string', label: text('Message id') } },
  // @ts-expect-error a declared output that is not optional must be returned
  run: () => Promise.resolve({}),
});

defineReaction({
  ...send,
  outputs: { size: { type: 'number', label: text('Size') } },
  // @ts-expect-error an output of the wrong type does not compile
  run: () => Promise.resolve({ size: '3' }),
});

defineAction({
  name: 'tick',
  label: text('Tick'),
  description: text('Fires'),
  params: {},
  outputs: { at: { type: 'number', label: text('At') } },
  // @ts-expect-error an event carries the declared outputs
  poll: () => Promise.resolve({ events: [{ key: '1', outputs: { at: 'now' } }], cursor: '1' }),
});

test('the helpers return the declaration itself, for the registry to check', () => {
  assert.equal(defineReaction(send), send);
});
