// The engine's store kept in memory: what the server runs on until H1 and H2 store it in PostgreSQL, and what the
// engine's tests read. Lost on restart; the PostgreSQL store keeps the same promises across one.
import { randomUUID } from 'node:crypto';
import type { ActionEvent, Value } from '../contract/index.ts';
import type { QueuedRun, RunFailure, StepResult } from '../run/index.ts';
import type { Workflow } from '../workflow/index.ts';
import type { EngineStore } from './store.ts';

export interface StoredStep {
  nodeId: string;
  status: 'running' | StepResult['status'];
  outputs?: Readonly<Record<string, Value>>;
  error?: string;
  logs: readonly string[];
}

export interface StoredRun {
  id: string;
  workflowId: string;
  document: Workflow;
  status: 'waiting' | 'running' | 'succeeded' | 'failed';
  failure: RunFailure | null;
  steps: StoredStep[];
}

export interface MemoryStore extends EngineStore {
  /** Adds or replaces a workflow, as the workflow API will (W1). */
  putWorkflow(id: string, document: Workflow, enabled?: boolean): void;
  isEnabled(id: string): boolean;
  /** Every run, oldest first. */
  runs(): readonly StoredRun[];
}

export function createMemoryStore(): MemoryStore {
  const workflows = new Map<string, { document: Workflow; enabled: boolean }>();
  const cursors = new Map<string, string>();
  const seen = new Set<string>();
  const runs: StoredRun[] = [];

  const run = (id: string): StoredRun => {
    const found = runs.find((r) => r.id === id);
    if (!found) throw new Error(`no run ${id}`);
    return found;
  };
  const step = (runId: string, nodeId: string): StoredStep => {
    const found = run(runId).steps.find((s) => s.nodeId === nodeId);
    if (!found) throw new Error(`no step ${nodeId} in run ${runId}`);
    return found;
  };

  return {
    putWorkflow(id, document, enabled = true) {
      // Enabling again or editing resets the trigger, as H1 will (workflow-model.md, first poll)
      cursors.delete(id);
      workflows.set(id, { document, enabled });
    },
    isEnabled: (id) => workflows.get(id)?.enabled ?? false,
    runs: () => runs,

    enabledWorkflows: () =>
      Promise.resolve(
        [...workflows]
          .filter(([, w]) => w.enabled)
          .map(([id, w]) => ({ id, document: w.document })),
      ),
    cursor: (workflowId) => Promise.resolve(cursors.get(workflowId) ?? null),

    recordEvents(workflowId, document, events: readonly ActionEvent[], cursor) {
      let created = 0;
      for (const event of events) {
        const key = JSON.stringify([workflowId, event.key]);
        if (seen.has(key)) continue;
        seen.add(key);
        runs.push({
          id: randomUUID(),
          workflowId,
          document: structuredClone(document),
          status: 'waiting',
          failure: null,
          steps: [
            { nodeId: 'trigger', status: 'succeeded', outputs: { ...event.outputs }, logs: [] },
          ],
        });
        created++;
      }
      cursors.set(workflowId, cursor);
      return Promise.resolve(created);
    },

    takeWaitingRun() {
      const next = runs.find((r) => r.status === 'waiting');
      if (!next) return Promise.resolve(null);
      next.status = 'running';
      const queued: QueuedRun = {
        id: next.id,
        workflowId: next.workflowId,
        document: next.document,
        trigger: next.steps[0]?.outputs ?? {},
      };
      return Promise.resolve(queued);
    },

    failInterrupted() {
      const running = runs.filter((r) => r.status === 'running');
      for (const r of running) {
        const cut = r.steps.find((s) => s.status === 'running');
        if (cut)
          Object.assign(cut, { status: 'failed', error: 'the server stopped during this step' });
        r.status = 'failed';
        r.failure = {
          code: 'interrupted',
          node: cut?.nodeId ?? 'trigger',
          message: 'the server stopped during this run',
        };
      }
      return Promise.resolve(running.length);
    },

    startStep(runId, nodeId) {
      run(runId).steps.push({ nodeId, status: 'running', logs: [] });
      return Promise.resolve();
    },
    finishStep(runId, nodeId, result) {
      Object.assign(step(runId, nodeId), result);
      return Promise.resolve();
    },
    finishRun(runId, failure) {
      const finished = run(runId);
      finished.status = failure ? 'failed' : 'succeeded';
      finished.failure = failure;
      return Promise.resolve();
    },
    disableWorkflow(workflowId) {
      const workflow = workflows.get(workflowId);
      if (workflow) workflow.enabled = false;
      return Promise.resolve();
    },
  };
}
