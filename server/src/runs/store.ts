// The engine's store in PostgreSQL: what the hook loop and the run loop keep across a restart (EngineStore).
// Why each write is shaped this way: docs/architecture/hooks.md.
import type { Db } from '../db.ts';
import type { EngineStore, PolledWorkflow } from '../engine/hooks/index.ts';
import type { Workflow } from '../engine/workflow/index.ts';

export function prismaEngineStore(db: Db): EngineStore {
  return {
    async enabledWorkflows() {
      const rows = await db.$queryRaw<{ id: string; document: unknown; version: string }[]>`
        SELECT id::text AS id, document, xmin::text AS version
        FROM "Workflow" WHERE enabled ORDER BY id`;
      return rows.map((row): PolledWorkflow => ({
        id: row.id,
        document: row.document as Workflow,
        version: row.version,
      }));
    },

    async cursor(workflowId) {
      const state = await db.triggerState.findUnique({ where: { workflowId } });
      return typeof state?.cursor === 'string' ? state.cursor : null;
    },

    recordEvents: ({ id, document, version }, events, cursor) =>
      db.$transaction(async (tx) => {
        const [current] = await tx.$queryRaw<{ enabled: boolean; version: string }[]>`
          SELECT enabled, xmin::text AS version FROM "Workflow" WHERE id = ${id}::uuid FOR UPDATE`;
        if (!current?.enabled || current.version !== version) return null;

        const fresh =
          events.length === 0
            ? []
            : await tx.seenOccurrence.createManyAndReturn({
                data: events.map((event) => ({ workflowId: id, occurrenceKey: event.key })),
                skipDuplicates: true,
                select: { occurrenceKey: true },
              });
        const isNew = new Set(fresh.map((row) => row.occurrenceKey));
        let created = 0;
        for (const event of events) {
          if (!isNew.delete(event.key)) continue;
          await tx.run.create({
            data: {
              workflowId: id,
              document,
              status: 'waiting',
              steps: {
                create: {
                  nodeId: 'trigger',
                  status: 'succeeded',
                  outputs: { ...event.outputs },
                  finishedAt: new Date(),
                },
              },
            },
          });
          created++;
        }

        await tx.triggerState.upsert({
          where: { workflowId: id },
          create: { workflowId: id, cursor },
          update: { cursor, polledAt: new Date() },
        });
        return created;
      }),

    async takeWaitingRun() {
      const [taken] = await db.$queryRaw<{ id: string; workflowId: string; document: unknown }[]>`
        UPDATE "Run" SET status = 'running'
        WHERE id = (
          SELECT id FROM "Run" WHERE status = 'waiting' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED
        )
        RETURNING id::text AS id, "workflowId"::text AS "workflowId", document`;
      if (!taken) return null;
      const trigger = await db.runStep.findUnique({
        where: { runId_nodeId: { runId: taken.id, nodeId: 'trigger' } },
        select: { outputs: true },
      });
      return {
        id: taken.id,
        workflowId: taken.workflowId,
        document: taken.document as Workflow,
        trigger: (trigger?.outputs ?? {}) as Record<string, string | number | boolean>,
      };
    },

    failInterrupted: () =>
      db.$transaction(async (tx) => {
        const running = await tx.run.findMany({
          where: { status: 'running' },
          select: {
            id: true,
            steps: { orderBy: { startedAt: 'desc' }, select: { nodeId: true, status: true } },
          },
        });
        const now = new Date();
        for (const run of running) {
          const last = run.steps.find((step) => step.status === 'running') ?? run.steps[0];
          const cut = last?.nodeId ?? 'trigger';
          if (last?.status === 'running') {
            await tx.runStep.update({
              where: { runId_nodeId: { runId: run.id, nodeId: cut } },
              data: {
                status: 'failed',
                error: 'the server stopped during this step',
                finishedAt: now,
              },
            });
          }
          await tx.run.update({
            where: { id: run.id },
            data: {
              status: 'failed',
              failure: {
                code: 'interrupted',
                node: cut,
                message: 'the server stopped during this run',
              },
              finishedAt: now,
            },
          });
        }
        return running.length;
      }),

    async forgetSeenBefore(before) {
      const { count } = await db.seenOccurrence.deleteMany({ where: { seenAt: { lt: before } } });
      return count;
    },

    async startStep(runId, nodeId) {
      await db.runStep.create({ data: { runId, nodeId, status: 'running' } });
    },

    async finishStep(runId, nodeId, result) {
      await db.runStep.updateMany({
        where: { runId, nodeId, status: 'running' },
        data:
          result.status === 'succeeded'
            ? {
                status: 'succeeded',
                outputs: { ...result.outputs },
                logs: [...result.logs],
                finishedAt: new Date(),
              }
            : {
                status: 'failed',
                error: result.error,
                logs: [...result.logs],
                finishedAt: new Date(),
              },
      });
    },

    async finishRun(runId, failure) {
      await db.run.updateMany({
        where: { id: runId, status: 'running' },
        data: {
          status: failure ? 'failed' : 'succeeded',
          failure: failure ? { ...failure } : undefined,
          finishedAt: new Date(),
        },
      });
    },

    async disableWorkflow(workflowId) {
      await db.workflow.updateMany({ where: { id: workflowId }, data: { enabled: false } });
    },
  };
}
