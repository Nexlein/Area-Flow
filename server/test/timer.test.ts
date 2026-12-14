// Tests of the Timer Service: ticks on the clock, one key per tick, one event after a long stop.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import type { NodeContext } from '../src/engine/contract/index.ts';
import { every } from '../src/services/timer/every.ts';

const ctx = {} as NodeContext;
const at = (iso: string) => mock.timers.setTime(Date.parse(iso));

test.beforeEach(() => mock.timers.enable({ apis: ['Date'] }));
test.afterEach(() => mock.timers.reset());

test('the first poll returns no event, only now as the cursor', async () => {
  at('2026-12-14T10:07:00.000Z');
  assert.deepEqual(await every.poll(ctx, { minutes: 15 }, null), {
    events: [],
    cursor: '2026-12-14T10:07:00.000Z',
  });
});

test('a tick passed since the cursor is one event, keyed by its time', async () => {
  at('2026-12-14T10:15:30.000Z');
  const polled = await every.poll(ctx, { minutes: 15 }, '2026-12-14T10:14:30.000Z');
  assert.deepEqual(polled, {
    events: [
      {
        key: '2026-12-14T10:15:00.000Z',
        outputs: { time: '2026-12-14T10:15:00.000Z', hour: 10, minute: 15 },
      },
    ],
    cursor: '2026-12-14T10:15:30.000Z',
  });
});

test('no tick since the cursor, no event', async () => {
  at('2026-12-14T10:16:30.000Z');
  const polled = await every.poll(ctx, { minutes: 15 }, '2026-12-14T10:15:30.000Z');
  assert.deepEqual(polled.events, []);
});

test('a poll repeated from the same cursor gives the same key', async () => {
  at('2026-12-14T10:15:30.000Z');
  const first = await every.poll(ctx, { minutes: 15 }, '2026-12-14T10:14:30.000Z');
  at('2026-12-14T10:16:30.000Z');
  const again = await every.poll(ctx, { minutes: 15 }, '2026-12-14T10:14:30.000Z');
  assert.equal(again.events[0]?.key, first.events[0]?.key);
});

test('after three hours stopped, only the latest missed tick fires', async () => {
  at('2026-12-14T13:05:00.000Z');
  const polled = await every.poll(ctx, { minutes: 15 }, '2026-12-14T10:05:00.000Z');
  assert.deepEqual(
    polled.events.map((event) => event.key),
    ['2026-12-14T13:00:00.000Z'],
  );
});

test('minutes must be a whole number from 1 to 1440', () => {
  for (const minutes of [1, 15, 1440]) assert.deepEqual(every.validate?.({ minutes }), []);
  for (const minutes of [0, -5, 2.5, 1441]) {
    assert.deepEqual(every.validate?.({ minutes }), [{ param: 'minutes', code: 'out_of_range' }]);
  }
});
