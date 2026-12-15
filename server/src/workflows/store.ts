// A user's workflows in PostgreSQL: the store the workflow API reads and writes, one JSON document per workflow.
// Trigger reset rules: docs/architecture/workflow-model.md ("Our decisions"); why a row is locked: docs/architecture/hooks.md.
import { isDeepStrictEqual } from 'node:util';
import type { Db } from '../db.ts';
import type { Workflow } from '../engine/workflow/index.ts';

export interface StoredWorkflow {
  id: string;
  name: string;
  enabled: boolean;
  document: Workflow;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Every method is scoped to the owner: another user's workflow is a null or a false, indistinguishable from none.
 * A workflow whose trigger is edited, or that is enabled again, gets a first poll next (no cursor, no seen event).
 */
export interface WorkflowStore {
  /** Newest first. */
  list(userId: string): Promise<StoredWorkflow[]>;
  find(userId: string, id: string): Promise<StoredWorkflow | null>;
  /** Created disabled. */
  create(userId: string, name: string, document: Workflow): Promise<StoredWorkflow>;
  update(
    userId: string,
    id: string,
    name: string,
    document: Workflow,
  ): Promise<StoredWorkflow | null>;
  /** Enabling an enabled workflow, or disabling a disabled one, changes nothing. */
  setEnabled(userId: string, id: string, enabled: boolean): Promise<StoredWorkflow | null>;
  /** With its runs and its trigger's state. */
  remove(userId: string, id: string): Promise<boolean>;
}

/** For building the app with no database: the OpenAPI script. Nothing is stored, and nothing can be. */
export const offlineWorkflowStore: WorkflowStore = {
  list: offline,
  find: offline,
  create: offline,
  update: offline,
  setEnabled: offline,
  remove: offline,
};

function offline(): Promise<never> {
  return Promise.reject(new Error('No workflows: the app was built without a database'));
}

interface Row {
  id: string;
  name: string;
  enabled: boolean;
  document: unknown;
  createdAt: Date;
  updatedAt: Date;
}

const stored = (row: Row): StoredWorkflow => ({ ...row, document: row.document as Workflow });

export function prismaWorkflowStore(db: Db): WorkflowStore {
  /**
   * Runs `change` on a workflow of this user with its row locked: a poll of the hook loop saves its events under the
   * same lock, so it sees the change (and drops its events) or finishes before it, never in between.
   */
  const locked = <T>(
    userId: string,
    id: string,
    change: (
      tx: Parameters<Parameters<Db['$transaction']>[0]>[0],
      current: StoredWorkflow,
    ) => Promise<T>,
  ): Promise<T | null> =>
    db.$transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id::text AS id FROM "Workflow"
        WHERE id = ${id}::uuid AND "userId" = ${userId}::uuid FOR UPDATE`;
      if (!locked) return null;
      const row = await tx.workflow.findUniqueOrThrow({ where: { id } });
      return change(tx, stored(row));
    });

  return {
    async list(userId) {
      return (await db.workflow.findMany({ where: { userId }, orderBy: { id: 'desc' } })).map(
        stored,
      );
    },

    async find(userId, id) {
      const row = await db.workflow.findFirst({ where: { id, userId } });
      return row && stored(row);
    },

    async create(userId, name, document) {
      return stored(await db.workflow.create({ data: { userId, name, document } }));
    },

    update: (userId, id, name, document) =>
      locked(userId, id, async (tx, current) => {
        if (!isDeepStrictEqual(current.document.trigger, document.trigger)) {
          await resetTrigger(tx, id);
        }
        return stored(await tx.workflow.update({ where: { id }, data: { name, document } }));
      }),

    setEnabled: (userId, id, enabled) =>
      locked(userId, id, async (tx, current) => {
        if (current.enabled === enabled) return current;
        if (enabled) await resetTrigger(tx, id);
        return stored(await tx.workflow.update({ where: { id }, data: { enabled } }));
      }),

    async remove(userId, id) {
      const { count } = await db.workflow.deleteMany({ where: { id, userId } });
      return count > 0;
    },
  };
}

/** The next poll is a first poll: it fires nothing for what happened while the trigger was another or was off. */
async function resetTrigger(
  tx: Parameters<Parameters<Db['$transaction']>[0]>[0],
  workflowId: string,
): Promise<void> {
  await tx.triggerState.deleteMany({ where: { workflowId } });
  await tx.seenOccurrence.deleteMany({ where: { workflowId } });
}
