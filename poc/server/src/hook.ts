// Hook loop: polls the Action of every enabled workflow; the hook_state primary key lets each occurrence run once, across restarts.
import type { FastifyBaseLogger } from 'fastify';
import type { PrismaClient } from './db.ts';
import { runWorkflow } from './engine.ts';
import { registry, type Params } from './nodes.ts';

export function startHooks(
  prisma: PrismaClient,
  log: FastifyBaseLogger,
  intervalMs = 2000,
): () => void {
  let busy = false;

  const tick = async () => {
    if (busy) return; // a slow tick never overlaps the next one
    busy = true;
    try {
      const workflows = await prisma.workflow.findMany({
        where: { enabled: true },
        include: { nodes: { orderBy: { position: 'asc' } } },
      });
      for (const workflow of workflows) {
        const trigger = workflow.nodes[0];
        const def = trigger && registry.get(trigger.type);
        if (!trigger || def?.kind !== 'action') continue;
        for (const occurrence of def.poll(trigger.params as Params, new Date())) {
          // Claim first: only the insert that creates the row runs the workflow (at most once).
          const { count } = await prisma.hookState.createMany({
            data: [{ workflowId: workflow.id, occurrenceId: occurrence.id }],
            skipDuplicates: true,
          });
          if (count === 1) await runWorkflow(prisma, workflow, occurrence);
        }
      }
    } catch (error) {
      log.error(error, 'hook tick failed');
    } finally {
      busy = false;
    }
  };

  const timer = setInterval(tick, intervalMs);
  return () => clearInterval(timer);
}
