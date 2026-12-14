// What the workflow routes read and write, and its PostgreSQL implementation: a user's workflows, never another's.
import { isDeepStrictEqual } from 'node:util';
import { Check } from 'typebox/value';
import type { Db } from '../db.ts';
import { Workflow } from '../engine/workflow/index.ts';

export interface StoredWorkflow {
  id: string;
  name: string;
  document: Workflow;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Every method takes the owner: a workflow of another user is answered as if it did not exist (`null`, `false`), so
 * its id reveals nothing. The store saves what it is given: the save check (validateWorkflow) runs before it.
 */
export interface WorkflowStore {
  /** Saved disabled: the user enables it once it is ready. */
  create(userId: string, name: string, document: Workflow): Promise<StoredWorkflow>;
  get(userId: string, id: string): Promise<StoredWorkflow | null>;
  /** Newest first. */
  list(userId: string): Promise<StoredWorkflow[]>;
  /** Editing the trigger (its type or parameters) resets the trigger's cursor and seen events, as enabling does. */
  update(
    userId: string,
    id: string,
    name: string,
    document: Workflow,
  ): Promise<StoredWorkflow | null>;
  /** Going from off to on resets the trigger's cursor and seen events: the next poll is a first poll. */
  setEnabled(userId: string, id: string, enabled: boolean): Promise<StoredWorkflow | null>;
  /** Its runs go with it; false when there was no such workflow. */
  delete(userId: string, id: string): Promise<boolean>;
}

/** The trigger's type or parameters differ: the cursor it left means nothing to the new one (workflow-model.md). */
export function triggerChanged(before: Workflow, after: Workflow): boolean {
  return (
    before.trigger.type !== after.trigger.type ||
    !isDeepStrictEqual(before.trigger.params, after.trigger.params)
  );
}

interface Row {
  id: string;
  name: string;
  document: unknown;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

function toStored(row: Row): StoredWorkflow {
  // Saved only after the save check, so this guards a row edited by hand, not a client
  if (!Check(Workflow, row.document))
    throw new Error(`Workflow ${row.id} holds an invalid document`);
  return { ...row, document: row.document };
}

/** Where the store reports a row it skips; the server passes its logger. */
export type WorkflowLog = (details: { workflowId: string }, message: string) => void;

export function prismaWorkflowStore(db: Db, log: WorkflowLog = () => {}): WorkflowStore {
  return {
    create: async (userId, name, document) =>
      toStored(await db.workflow.create({ data: { userId, name, document } })),

    get: async (userId, id) => {
      const row = await db.workflow.findFirst({ where: { id, userId } });
      return row && toStored(row);
    },

    list: async (userId) => {
      const rows = await db.workflow.findMany({
        where: { userId },
        // Two saves in the same millisecond: the later id (uuidv7) comes first
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });
      // One invalid row (edited by hand) must not take the whole list down: skipped and logged
      return rows.flatMap((row) => {
        try {
          return [toStored(row)];
        } catch {
          log({ workflowId: row.id }, 'workflow skipped: its document is invalid');
          return [];
        }
      });
    },

    update: (userId, id, name, document) =>
      db.$transaction(async (tx) => {
        const before = await tx.workflow.findFirst({ where: { id, userId } });
        if (!before) return null;
        // Before the update, in the same transaction: the poll never sees the new trigger with the old cursor
        if (triggerChanged(toStored(before).document, document)) await resetTrigger(tx, id);
        return toStored(await tx.workflow.update({ where: { id }, data: { name, document } }));
      }),

    setEnabled: (userId, id, enabled) =>
      db.$transaction(async (tx) => {
        const before = await tx.workflow.findFirst({ where: { id, userId } });
        if (!before) return null;
        if (enabled && !before.enabled) await resetTrigger(tx, id);
        return toStored(await tx.workflow.update({ where: { id }, data: { enabled } }));
      }),

    delete: async (userId, id) => {
      const { count } = await db.workflow.deleteMany({ where: { id, userId } });
      return count > 0;
    },
  };
}

/** The transaction client, which has the same tables as `Db`. */
type Tx = Parameters<Parameters<Db['$transaction']>[0]>[0];

/** Forgets where the trigger was and which events it saw: the next poll returns no event, only a cursor. */
async function resetTrigger(tx: Tx, workflowId: string): Promise<void> {
  await tx.triggerState.deleteMany({ where: { workflowId } });
  await tx.seenOccurrence.deleteMany({ where: { workflowId } });
}

/** For building the app with no database: the OpenAPI script. Every call fails. */
export const offlineWorkflowStore: WorkflowStore = {
  create: offline,
  get: offline,
  list: offline,
  update: offline,
  setEnabled: offline,
  delete: offline,
};

function offline(): Promise<never> {
  return Promise.reject(new Error('No workflow store: the app was built without a database'));
}
