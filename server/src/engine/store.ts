// What the hook loop and the run loop need stored, as one interface: memory-store.ts here, PostgreSQL in H1 and H2.
// The flow it serves: "Life of an event" in docs/architecture/README.md.
import type { ActionEvent, Value } from './contract.ts';
import type { Workflow } from './format.ts';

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
    | 'interrupted';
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

export interface EngineStore extends RunRecorder {
  enabledWorkflows(): Promise<{ id: string; document: Workflow }[]>;
  /** null until the first poll; reset to null when the workflow is enabled again or its trigger edited (H1). */
  cursor(workflowId: string): Promise<string | null>;
  /**
   * One transaction: each event not seen before for this workflow (unique key) becomes a waiting run with a copy of
   * `document` and a `trigger` step holding the event's outputs; then the cursor is saved. Returns the new runs' count.
   * All or nothing, so a crash neither loses an event nor runs one twice.
   */
  recordEvents(
    workflowId: string,
    document: Workflow,
    events: readonly ActionEvent[],
    cursor: string,
  ): Promise<number>;
  /** The oldest waiting run, marked running; null when none waits. */
  takeWaitingRun(): Promise<QueuedRun | null>;
  /** At startup: runs left running by a stop fail with `interrupted`, never run twice (until ENG-RETRY). */
  failInterrupted(): Promise<number>;
}
