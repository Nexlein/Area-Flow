// The run history of a user's workflows, read from PostgreSQL: a workflow's runs, newest first, and one run in full.
import type { Db } from '../db.ts';
import type { Value } from '../engine/contract/index.ts';
import type { RunFailure } from '../engine/run/index.ts';
import type { Workflow } from '../engine/workflow/index.ts';

export type RunStatus = 'waiting' | 'running' | 'succeeded' | 'failed';
export type StepStatus = 'running' | 'succeeded' | 'failed';

export interface RunSummary {
  id: string;
  workflowId: string;
  status: RunStatus;
  failure: RunFailure | null;
  startedAt: Date;
  finishedAt: Date | null;
}

export interface RunStep {
  nodeId: string;
  status: StepStatus;
  outputs: Readonly<Record<string, Value>> | null;
  error: string | null;
  logs: readonly string[];
  startedAt: Date;
  finishedAt: Date | null;
}

export interface RunDetail extends RunSummary {
  /** The copy of the workflow the run started with. */
  document: Workflow;
  /** In the order they ran, the trigger first. */
  steps: RunStep[];
}

export interface RunPage {
  runs: RunSummary[];
  /** Pass as `before` for the next page; `null` on the last one. */
  next: string | null;
}

export interface RunHistory {
  /** Up to `limit` runs started before the run `before`, newest first; `null` when the workflow is not the user's. */
  list(
    userId: string,
    workflowId: string,
    page: { before?: string; limit: number },
  ): Promise<RunPage | null>;
  /** `null` when the run does not exist or belongs to another user's workflow. */
  find(userId: string, runId: string): Promise<RunDetail | null>;
}

/** Cuts one extra row off `rows` to tell whether another page follows. */
export function toPage(rows: RunSummary[], limit: number): RunPage {
  const runs = rows.slice(0, limit);
  return { runs, next: rows.length > limit ? (runs.at(-1)?.id ?? null) : null };
}

export function prismaRunHistory(db: Db): RunHistory {
  const summary = {
    id: true,
    workflowId: true,
    status: true,
    failure: true,
    startedAt: true,
    finishedAt: true,
  } as const;

  return {
    async list(userId, workflowId, { before, limit }) {
      const owned = await db.workflow.count({ where: { id: workflowId, userId } });
      if (owned === 0) return null;
      // Run ids are UUIDv7: their order is the order the runs were recorded in
      const rows = await db.run.findMany({
        where: { workflowId, ...(before && { id: { lt: before } }) },
        orderBy: { id: 'desc' },
        take: limit + 1,
        select: summary,
      });
      return toPage(rows as RunSummary[], limit);
    },

    async find(userId, runId) {
      const run = await db.run.findFirst({
        where: { id: runId, workflow: { userId } },
        select: {
          ...summary,
          document: true,
          steps: {
            orderBy: { startedAt: 'asc' },
            select: {
              nodeId: true,
              status: true,
              outputs: true,
              error: true,
              logs: true,
              startedAt: true,
              finishedAt: true,
            },
          },
        },
      });
      return run as RunDetail | null;
    },
  };
}

export const offlineRunHistory: RunHistory = {
  list: offline,
  find: offline,
};

function offline(): Promise<never> {
  return Promise.reject(new Error('No run history: the app was built without a database'));
}
