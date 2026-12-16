// Saves the builder's workflow on the server: the first save creates it, later saves replace that same one.
// The save check belongs to the server: a refusal arrives as an `ApiRequestError`, which the builder shows on its blocks.
import { api, call } from '../../shared/api/client.ts';
import type { WorkflowDocument } from '../builder/model.ts';

/**
 * A save for one workflow. It remembers the id the server gave, so pressing Save again never makes a copy.
 * Given the id of a stored workflow, every save replaces that one.
 */
export function createWorkflowSaver(
  existing?: string,
): (name: string, document: WorkflowDocument) => Promise<void> {
  let id = existing;

  return async (name, document) => {
    const body = { name, document };
    if (id === undefined) {
      id = (await call(api.POST('/workflows', { body }))).id;
    } else {
      await call(api.PUT('/workflows/{id}', { params: { path: { id } }, body }));
    }
  };
}
