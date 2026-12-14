// A Service for the engine's tests only: an Action fed by the test and REActions that echo, fail, hang or misbehave.
// Never listed in src/services/index.ts: a shipped Service serves a real use case.
import {
  defineReaction,
  type ActionEvent,
  type ActionType,
  type ServiceDefinition,
  type Text,
} from '../../src/engine/contract/index.ts';

const text = (en: string): Text => ({ en, fr: `${en} (fr)` });

const echoParams = {
  text: { type: 'string', required: true, label: text('Text'), description: text('Echoed') },
  size: { type: 'number', required: false, label: text('Size'), description: text('Echoed') },
} as const;
const echoOutputs = {
  text: { type: 'string', label: text('Text') },
  size: { type: 'number', label: text('Size'), optional: true },
} as const;

export interface TestService {
  service: ServiceDefinition;
  /** Events the next poll returns, then forgets. */
  queue(...events: ActionEvent[]): void;
  /** Makes the next poll throw. */
  failNextPoll(): void;
  /** Runs `act` while the next poll is in progress, before it answers. */
  duringNextPoll(act: () => Promise<void>): void;
  /** Every echo call: its parameters and idempotency key, in order. */
  echoed: { params: Record<string, unknown>; idempotencyKey: string }[];
  polls: (string | null)[];
}

/** `id` lets a test run two Services side by side: `a.tick`, `b.echo`. */
export function createTestService(id = 'test'): TestService {
  let queued: ActionEvent[] = [];
  let failPoll = false;
  let during: (() => Promise<void>) | null = null;
  let cursor = 0;
  const echoed: TestService['echoed'] = [];
  const polls: TestService['polls'] = [];

  // Declared with the erased type: the test queues any outputs, even wrong ones, to check the engine refuses them
  const tick: ActionType = {
    name: 'tick',
    label: text('Tick'),
    description: text('Fires the events the test queues'),
    params: {},
    outputs: {
      subject: { type: 'string', label: text('Subject') },
      size: { type: 'number', label: text('Size') },
      cc: { type: 'string', label: text('Copy'), optional: true },
    },
    poll: async (_ctx, _params, from) => {
      polls.push(from);
      const act = during;
      during = null;
      if (act) await act();
      if (failPoll) {
        failPoll = false;
        return Promise.reject(new Error('the Service is down'));
      }
      // First poll: no event, only a cursor marking now (contract)
      if (from === null) {
        // Events queued before the first poll happened before "now"
        queued = [];
        return Promise.resolve({ events: [], cursor: String(cursor) });
      }
      const events = queued;
      queued = [];
      cursor += events.length;
      return Promise.resolve({ events, cursor: String(cursor) });
    },
  };

  const echo = defineReaction({
    name: 'echo',
    label: text('Echo'),
    description: text('Returns its parameters'),
    params: echoParams,
    outputs: echoOutputs,
    run: (ctx, params) => {
      echoed.push({ params: { ...params }, idempotencyKey: ctx.idempotencyKey });
      ctx.log(`echo ${params.text}`);
      return Promise.resolve(
        params.size === undefined
          ? { text: params.text }
          : { text: params.text, size: params.size },
      );
    },
  });

  const reaction = (name: string, run: () => Promise<never> | Promise<{ text: string }>) =>
    defineReaction({
      name,
      label: text(name),
      description: text(name),
      params: echoParams,
      outputs: { text: { type: 'string', label: text('Text') } },
      run,
    });

  const service: ServiceDefinition = {
    id,
    name: 'Test',
    description: text('Nodes for the engine tests'),
    auth: { kind: 'none' },
    origins: ['https://example.com'],
    actions: [tick],
    reactions: [
      echo,
      reaction('fail', () => Promise.reject(new Error('the Service refused: 403'))),
      reaction('hang', () => new Promise<never>(() => {})),
      // A node bug: an output of the wrong type
      reaction('bad', () => Promise.resolve({ text: 42 } as unknown as { text: string })),
      // Third-party text passed on uncleaned: a NUL character in its log line and its output
      defineReaction({
        name: 'garbled',
        label: text('garbled'),
        description: text('garbled'),
        params: echoParams,
        outputs: { text: { type: 'string', label: text('Text') } },
        run: (ctx) => {
          ctx.log('a\0b');
          return Promise.resolve({ text: 'a\0b' });
        },
      }),
    ],
  };

  return {
    service,
    queue: (...events) => queued.push(...events),
    failNextPoll: () => {
      failPoll = true;
    },
    duringNextPoll: (act) => {
      during = act;
    },
    echoed,
    polls,
  };
}
