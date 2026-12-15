// Tests of the gallery's stand-in server: it answers after its delay, with an error only when the name is blank.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { saveProfile, SERVER_DELAY_MS } from '../src/web/screens/galleryApi.ts';

// Fake timers: the delay is checked without waiting for it
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('answers only once its delay has passed', async () => {
  const answered = vi.fn();
  void saveProfile({ name: 'Ada' }).then(answered);

  await vi.advanceTimersByTimeAsync(SERVER_DELAY_MS - 1);
  expect(answered).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(1);
  expect(answered).toHaveBeenCalledWith({ errors: [] });
});

test('a blank name is refused with the code the screen translates', async () => {
  const answer = saveProfile({ name: '   ' });

  await vi.advanceTimersByTimeAsync(SERVER_DELAY_MS);

  await expect(answer).resolves.toEqual({ errors: [{ field: 'name', code: 'nameMissing' }] });
});
