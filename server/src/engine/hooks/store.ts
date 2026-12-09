// What the hook loop and the run loop need stored, as one interface: memory-store.ts here, PostgreSQL in H1 and H2.
// The flow it serves: "Life of an event" in docs/architecture/README.md.
import type { ActionEvent } from '../contract/index.ts';
import type { QueuedRun, RunRecorder } from '../run/index.ts';
import type { Workflow } from '../workflow/index.ts';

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
