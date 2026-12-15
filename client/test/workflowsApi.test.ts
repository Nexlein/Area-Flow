// Tests of the builder's stand-in save: it answers after its delay, and refuses a workflow with no reaction in the server's shape.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ApiRequestError } from '../src/shared/api/errors.ts';
import type { WorkflowDocument } from '../src/web/builder/model.ts';
import { saveWorkflow, SERVER_DELAY_MS } from '../src/web/screens/workflowsApi.ts';

// Fake timers: the delay is checked without waiting for it
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const workflow = (steps: number): WorkflowDocument => ({
  version: 1,
  trigger: { id: 'trigger', type: 'mail.new_email', params: {} },
  steps: Array.from({ length: steps }, (_, i) => ({ id: `s${i}`, type: 'chat.send', params: {} })),
  condition: null,
});

test('accepts a workflow with a reaction, only once its delay has passed', async () => {
  const done = vi.fn();
  void saveWorkflow('Mine', workflow(1)).then(done);

  await vi.advanceTimersByTimeAsync(SERVER_DELAY_MS - 1);
  expect(done).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(1);
  expect(done).toHaveBeenCalled();
});

test('refuses a workflow with no reaction, with the place and code the builder reads', async () => {
  const outcome = saveWorkflow('Mine', workflow(0)).catch((error: unknown) => error);

  await vi.advanceTimersByTimeAsync(SERVER_DELAY_MS);

  const error = await outcome;
  expect(error).toBeInstanceOf(ApiRequestError);
  expect(error).toMatchObject({ code: 'WORKFLOW_INVALID', fields: { steps: 'no_reaction' } });
});
