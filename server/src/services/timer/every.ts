// Action that fires every N minutes, counted from midnight UTC each day: every 15 minutes is :00, :15, :30 and :45;
// every 100 minutes is 00:00, 01:40 … 23:20, then 00:00 again.
import { defineAction, type Text } from '../../engine/contract/index.ts';

const MINUTE_MS = 60_000;
const DAY_MS = 1440 * MINUTE_MS;

const text = (en: string, fr: string): Text => ({ en, fr });

export const every = defineAction({
  name: 'every',
  label: text('Every N minutes', 'Toutes les N minutes'),
  description: text(
    'Starts the workflow at fixed times, counted from midnight UTC each day',
    'Lance le workflow à heures fixes, comptées depuis minuit UTC chaque jour',
  ),
  params: {
    minutes: {
      type: 'number',
      required: true,
      default: 15,
      label: text('Minutes', 'Minutes'),
      description: text(
        'A whole number from 1 to 1440 (a day)',
        'Un nombre entier de 1 à 1440 (un jour)',
      ),
    },
  },
  outputs: {
    time: { type: 'string', label: text('Time (ISO 8601, UTC)', 'Heure (ISO 8601, UTC)') },
    hour: { type: 'number', label: text('Hour (UTC)', 'Heure (UTC)') },
    minute: { type: 'number', label: text('Minute', 'Minute') },
  },
  validate: ({ minutes }) =>
    minutes === undefined || (Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440)
      ? []
      : [{ param: 'minutes', code: 'out_of_range' }],
  /**
   * The cursor is the time of the last poll. Each event is the last tick since then, keyed by its time, so a
   * repeated poll finds the same key; after a long stop, only the latest missed tick fires.
   */
  poll: (_ctx, { minutes }, cursor) => {
    const now = Date.now();
    const next = new Date(now).toISOString();
    if (cursor === null) return Promise.resolve({ events: [], cursor: next });

    const period = minutes * MINUTE_MS;
    const day = Math.floor(now / DAY_MS) * DAY_MS;
    const tick = new Date(day + Math.floor((now - day) / period) * period);
    const events =
      tick.getTime() > Date.parse(cursor)
        ? [
            {
              key: tick.toISOString(),
              outputs: {
                time: tick.toISOString(),
                hour: tick.getUTCHours(),
                minute: tick.getUTCMinutes(),
              },
            },
          ]
        : [];
    return Promise.resolve({ events, cursor: next });
  },
});
