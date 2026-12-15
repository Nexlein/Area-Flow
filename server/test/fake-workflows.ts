// In-memory workflow store for route tests: CI has no database. It follows the promises of the PostgreSQL store
// (src/workflows/store.ts): owner-scoped, created disabled, trigger reset on a trigger edit or a re-enable.
import { isDeepStrictEqual } from 'node:util';
import { randomUUID } from 'node:crypto';
import type { Workflow } from '../src/engine/workflow/index.ts';
import type { StoredWorkflow, WorkflowStore } from '../src/workflows/store.ts';

export interface FakeWorkflows extends WorkflowStore {
  rows: Map<string, StoredWorkflow & { userId: string }>;
  /** Ids whose trigger state was reset, in order. */
  resets: string[];
}

export function fakeWorkflows(): FakeWorkflows {
  const rows = new Map<string, StoredWorkflow & { userId: string }>();
  const resets: string[] = [];
  let clock = Date.UTC(2026, 11, 1);

  const owned = (userId: string, id: string) => {
    const row = rows.get(id);
    return row?.userId === userId ? row : null;
  };
  const view = (row: StoredWorkflow): StoredWorkflow => ({
    id: row.id,
    name: row.name,
    enabled: row.enabled,
    document: structuredClone(row.document),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });

  return {
    rows,
    resets,
    list: (userId) =>
      Promise.resolve(
        [...rows.values()]
          .filter((row) => row.userId === userId)
          .reverse()
          .map(view),
      ),
    find: (userId, id) => Promise.resolve(owned(userId, id) && view(owned(userId, id)!)),
    create: (userId, name, document) => {
      const now = new Date((clock += 1000));
      const row = {
        id: randomUUID(),
        userId,
        name,
        enabled: false,
        document: structuredClone(document),
        createdAt: now,
        updatedAt: now,
      };
      rows.set(row.id, row);
      return Promise.resolve(view(row));
    },
    update: (userId, id, name, document: Workflow) => {
      const row = owned(userId, id);
      if (!row) return Promise.resolve(null);
      if (!isDeepStrictEqual(row.document.trigger, document.trigger)) resets.push(id);
      Object.assign(row, {
        name,
        document: structuredClone(document),
        updatedAt: new Date(++clock),
      });
      return Promise.resolve(view(row));
    },
    setEnabled: (userId, id, enabled) => {
      const row = owned(userId, id);
      if (!row) return Promise.resolve(null);
      if (row.enabled !== enabled) {
        if (enabled) resets.push(id);
        Object.assign(row, { enabled, updatedAt: new Date(++clock) });
      }
      return Promise.resolve(view(row));
    },
    remove: (userId, id) => Promise.resolve(owned(userId, id) !== null && rows.delete(id)),
  };
}
