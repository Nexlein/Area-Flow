// What one run records while the executor runs it: the part of the store the executor sees. The whole store: hooks/store.ts.
import type { Value } from '../contract/index.ts';
import type { Workflow } from '../workflow/index.ts';

/**
 * Why a run failed; `code` is stable and translated by the clients. Never a token or a whole response in `message`.
 * Codes and what the user sees: docs/architecture/workflow-model.md ("Failure semantics").
 */
export interface RunFailure {
  code:
    | 'workflow_outdated'
    | 'missing_value'
    | 'node_failed'
    | 'node_timeout'
    | 'invalid_output'
    | 'interrupted'
    /** The owner's account on the node's OAuth2 Service is missing or its token refused: they connect it again. */
    | 'not_connected';
  /** Where the run stopped: `trigger`, a `node_<n>`, or `condition` when its value was missing. */
  node: string;
  message: string;
}

/** A run waiting for the run loop: its copy of the workflow and what the trigger published. */
export interface QueuedRun {
  id: string;
  workflowId: string;
  document: Workflow;
  trigger: Readonly<Record<string, Value>>;
}

export type StepResult =
  | { status: 'succeeded'; outputs: Readonly<Record<string, Value>>; logs: readonly string[] }
  | { status: 'failed'; error: string; logs: readonly string[] };

/** What the executor writes while it runs one run. */
export interface RunRecorder {
  startStep(runId: string, nodeId: string): Promise<void>;
  finishStep(runId: string, nodeId: string, result: StepResult): Promise<void>;
  /** `null` when the run succeeded; a finished run is never changed again. */
  finishRun(runId: string, failure: RunFailure | null): Promise<void>;
  /** The user edits it, then enables it again (workflow-model.md, a workflow out of step with the registry). */
  disableWorkflow(workflowId: string, code: RunFailure['code']): Promise<void>;
}
