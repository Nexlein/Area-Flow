// Runs a workflow for one occurrence: reactions in order with key paths substituted, then stores the run and one result per node.
import type { PrismaClient } from './db.ts';
import { registry, type Occurrence, type Params, type Values } from './nodes.ts';
import { render } from './template.ts';

export type StoredNode = { id: number; position: number; type: string; params: unknown };
export type StoredWorkflow = { id: number; nodes: StoredNode[] };

export async function runWorkflow(
  prisma: PrismaClient,
  workflow: StoredWorkflow,
  occurrence: Occurrence,
): Promise<void> {
  const scope: Record<string, Values> = { trigger: occurrence.data };
  const results: { nodeId: number; status: string; output: string }[] = [];
  let status = 'success';

  // Nodes come ordered by position; position 0 is the trigger.
  for (const node of workflow.nodes.slice(1)) {
    const def = registry.get(node.type);
    try {
      if (def?.kind !== 'reaction') throw new Error(`Unknown reaction "${node.type}"`);
      const params = Object.fromEntries(
        Object.entries(node.params as Params).map(([name, value]) => [
          name,
          render(String(value), scope),
        ]),
      );
      const output = await def.run(params);
      scope[`node_${node.position}`] = output;
      results.push({ nodeId: node.id, status: 'success', output: JSON.stringify(output) });
    } catch (error) {
      // A failed reaction stops the run: later nodes may depend on its output.
      status = 'failed';
      results.push({
        nodeId: node.id,
        status: 'failed',
        output: error instanceof Error ? error.message : String(error),
      });
      break;
    }
  }

  await prisma.run.create({
    data: {
      workflowId: workflow.id,
      occurrenceId: occurrence.id,
      status,
      endedAt: new Date(),
      results: { create: results },
    },
  });
}
