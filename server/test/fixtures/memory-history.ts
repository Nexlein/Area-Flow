// The run history read from the memory store, for the tests: the same promises as the PostgreSQL one
// (src/runs/history.ts), which engine-store.test.ts checks on both.
import {
  toPage,
  type RunDetail,
  type RunHistory,
  type RunSummary,
} from '../../src/runs/history.ts';
import type { MemoryStore, StoredRun } from './memory-store.ts';

/** `ownerOf` gives a workflow's owner, or `null` for an unknown workflow. */
export function createMemoryHistory(
  store: MemoryStore,
  ownerOf: (workflowId: string) => string | null,
): RunHistory {
  const summary = (run: StoredRun): RunSummary => ({
    id: run.id,
    workflowId: run.workflowId,
    status: run.status,
    failure: run.failure,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
  });

  return {
    list(userId, workflowId, { before, limit }) {
      if (ownerOf(workflowId) !== userId) return Promise.resolve(null);
      const newestFirst = store
        .runs()
        .filter((run) => run.workflowId === workflowId)
        .reverse();
      const start = before ? newestFirst.findIndex((run) => run.id === before) + 1 : 0;
      return Promise.resolve(
        toPage(newestFirst.slice(start, start + limit + 1).map(summary), limit),
      );
    },

    find(userId, runId) {
      const run = store.runs().find((candidate) => candidate.id === runId);
      if (!run || ownerOf(run.workflowId) !== userId) return Promise.resolve(null);
      const detail: RunDetail = {
        ...summary(run),
        document: run.document,
        steps: run.steps.map((step) => ({
          nodeId: step.nodeId,
          status: step.status,
          outputs: step.outputs ?? null,
          error: step.error ?? null,
          logs: step.logs,
          startedAt: step.startedAt,
          finishedAt: step.finishedAt,
        })),
      };
      return Promise.resolve(detail);
    },
  };
}
