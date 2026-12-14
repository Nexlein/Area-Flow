// What the hook loop and the run loop need stored, as one interface: test/fixtures/memory-store.ts for the tests,
// src/runs/store.ts in PostgreSQL. The flow it serves: "Life of an event" in docs/architecture/README.md.
import type { ActionEvent } from '../contract/index.ts';
import type { QueuedRun, RunRecorder } from '../run/index.ts';
import type { Workflow } from '../workflow/index.ts';

/** An enabled workflow as one poll sees it. */
export interface PolledWorkflow {
  id: string;
  document: Workflow;
  /** Changes whenever the workflow is saved, enabled or disabled; opaque, compared for equality only. */
  version: string;
}

export interface EngineStore extends RunRecorder {
  enabledWorkflows(): Promise<PolledWorkflow[]>;
  /** null until the first poll; reset to null when the workflow is enabled again or its trigger edited. */
  cursor(workflowId: string): Promise<string | null>;
  /**
   * One transaction: each event not seen before for this workflow (unique key) becomes a waiting run with a copy of
   * the document and a `trigger` step holding the event's outputs; then the cursor is saved. Returns the new runs'
   * count. All or nothing, so a crash neither loses an event nor runs one twice.
   *
   * Returns null and saves nothing when the workflow is no longer enabled at `workflow.version`: it was disabled or
   * edited during the poll, and its next poll starts from the cursor it had, or from none after a reset.
   */
  recordEvents(
    workflow: PolledWorkflow,
    events: readonly ActionEvent[],
    cursor: string,
  ): Promise<number | null>;
  /** The oldest waiting run, marked running; null when none waits. */
  takeWaitingRun(): Promise<QueuedRun | null>;
  /** At startup: runs left running by a stop fail with `interrupted`, never run twice (until ENG-RETRY). */
  failInterrupted(): Promise<number>;
  /** Forgets occurrences seen before `before` (retention: docs/architecture/persistence-model.md). Returns the count. */
  forgetSeenBefore(before: Date): Promise<number>;
}
