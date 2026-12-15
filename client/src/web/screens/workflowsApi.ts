// Stand-in for the workflow save endpoint, which dev does not have yet: a module of its own, so the builder screen swaps it for the real call in one place.
// The real save check belongs to the server; this stand-in only answers like it for the one rule worth showing, a workflow with nothing to do.
import { ApiRequestError } from '../../shared/api/errors.ts';
import type { WorkflowDocument } from '../builder/model.ts';

/** Long enough to see the busy state in the browser. */
export const SERVER_DELAY_MS = 400;

/** Pretends to store the workflow; refuses, in the server's shape, a document with no reaction. */
export async function saveWorkflow(_name: string, document: WorkflowDocument): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, SERVER_DELAY_MS));
  if (document.steps.length === 0 && document.condition === null) {
    throw new ApiRequestError(422, {
      code: 'WORKFLOW_INVALID',
      message: 'The workflow has no reaction',
      fields: { steps: 'no_reaction' },
    });
  }
}
