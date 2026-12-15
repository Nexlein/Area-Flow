// The engine's store kept in memory, for the engine's tests: the same promises as the PostgreSQL store
// (src/runs/store.ts), which engine-store.test.ts checks on both.
import { randomUUID } from 'node:crypto';
import type { ActionEvent, Value } from '../../src/engine/contract/index.ts';
import type { EngineStore } from '../../src/engine/hooks/index.ts';
import type { QueuedRun, RunFailure, StepResult } from '../../src/engine/run/index.ts';
import type { Workflow } from '../../src/engine/workflow/index.ts';

export interface StoredStep {
  nodeId: string;
  status: 'running' | StepResult['status'];
  outputs?: Readonly<Record<string, Value>>;
  error?: string;
  logs: readonly string[];
  startedAt: Date;
  finishedAt: Date | null;
}

export interface StoredRun {
  id: string;
  workflowId: string;
  document: Workflow;
  status: 'waiting' | 'running' | 'succeeded' | 'failed';
  failure: RunFailure | null;
  steps: StoredStep[];
  startedAt: Date;
  finishedAt: Date | null;
}

export interface MemoryStore extends EngineStore {
  /** Adds or replaces a workflow and resets its trigger, as the workflow API does on a trigger edit. */
  putWorkflow(id: string, document: Workflow, enabled?: boolean): void;
  /** As the workflow API: enabling a disabled workflow resets its trigger. */
  setEnabled(id: string, enabled: boolean): void;
  isEnabled(id: string): boolean;
  /** Every run, oldest first. */
  runs(): readonly StoredRun[];
}

export function createMemoryStore(): MemoryStore {
  const workflows = new Map<string, { document: Workflow; enabled: boolean; version: number }>();
  const cursors = new Map<string, string>();
  const seen = new Map<string, { workflowId: string; seenAt: number }>();
  const runs: StoredRun[] = [];
  let versions = 0;

  const resetTrigger = (id: string) => {
    cursors.delete(id);
    for (const [key, occurrence] of seen) if (occurrence.workflowId === id) seen.delete(key);
  };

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
      resetTrigger(id);
      workflows.set(id, { document, enabled, version: ++versions });
    },
    setEnabled(id, enabled) {
      const workflow = workflows.get(id);
      if (!workflow) return;
      if (enabled && !workflow.enabled) resetTrigger(id);
      Object.assign(workflow, { enabled, version: ++versions });
    },
    isEnabled: (id) => workflows.get(id)?.enabled ?? false,
    runs: () => runs,

    enabledWorkflows: () =>
      Promise.resolve(
        [...workflows]
          .filter(([, w]) => w.enabled)
          .map(([id, w]) => ({ id, document: w.document, version: String(w.version) })),
      ),
    cursor: (workflowId) => Promise.resolve(cursors.get(workflowId) ?? null),

    recordEvents({ id: workflowId, document, version }, events: readonly ActionEvent[], cursor) {
      const now = workflows.get(workflowId);
      if (!now?.enabled || String(now.version) !== version) return Promise.resolve(null);
      let created = 0;
      for (const event of events) {
        const key = JSON.stringify([workflowId, event.key]);
        if (seen.has(key)) continue;
        seen.set(key, { workflowId, seenAt: Date.now() });
        runs.push({
          id: randomUUID(),
          workflowId,
          document: structuredClone(document),
          status: 'waiting',
          failure: null,
          steps: [
            {
              nodeId: 'trigger',
              status: 'succeeded',
              outputs: { ...event.outputs },
              logs: [],
              startedAt: new Date(),
              finishedAt: new Date(),
            },
          ],
          startedAt: new Date(),
          finishedAt: null,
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
        const last = r.steps.find((s) => s.status === 'running') ?? r.steps.at(-1);
        if (last?.status === 'running')
          Object.assign(last, {
            status: 'failed',
            error: 'the server stopped during this step',
            finishedAt: new Date(),
          });
        r.status = 'failed';
        r.finishedAt = new Date();
        r.failure = {
          code: 'interrupted',
          node: last?.nodeId ?? 'trigger',
          message: 'the server stopped during this run',
        };
      }
      return Promise.resolve(running.length);
    },

    startStep(runId, nodeId) {
      run(runId).steps.push({
        nodeId,
        status: 'running',
        logs: [],
        startedAt: new Date(),
        finishedAt: null,
      });
      return Promise.resolve();
    },
    finishStep(runId, nodeId, result) {
      const finished = step(runId, nodeId);
      if (finished.status === 'running')
        Object.assign(finished, result, { finishedAt: new Date() });
      return Promise.resolve();
    },
    finishRun(runId, failure) {
      const finished = run(runId);
      if (finished.status === 'running') {
        Object.assign(finished, {
          status: failure ? 'failed' : 'succeeded',
          failure,
          finishedAt: new Date(),
        });
      }
      return Promise.resolve();
    },
    disableWorkflow(workflowId) {
      const workflow = workflows.get(workflowId);
      if (workflow) Object.assign(workflow, { enabled: false, version: ++versions });
      return Promise.resolve();
    },
    forgetSeenBefore(before) {
      let forgotten = 0;
      for (const [key, occurrence] of seen) {
        if (occurrence.seenAt < before.getTime()) {
          seen.delete(key);
          forgotten++;
        }
      }
      return Promise.resolve(forgotten);
    },
  };
}
