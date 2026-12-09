// In-memory workflow store for route tests: CI has no database. It answers as the PostgreSQL one does.
import { randomUUID } from 'node:crypto';
import type { Workflow } from '../src/engine/workflow/index.ts';
import { triggerChanged, type StoredWorkflow, type WorkflowStore } from '../src/workflows/store.ts';

export interface FakeWorkflows extends WorkflowStore {
  /** Ids whose trigger state was reset, in order: an edit of the trigger, or a workflow switched on. */
  resets: string[];
}

export function fakeWorkflows(): FakeWorkflows {
  const rows = new Map<string, StoredWorkflow & { userId: string }>();
  const resets: string[] = [];
  let tick = 0;

  // A clock that always moves forward, so "newest first" holds even when two saves share a millisecond
  const now = (): Date => new Date(Date.UTC(2026, 0, 1) + tick++);
  const owned = (userId: string, id: string) => {
    const row = rows.get(id);
    return row?.userId === userId ? row : undefined;
  };
  // Callers get copies: changing one must not change what is stored
  const copy = (row: StoredWorkflow & { userId: string }): StoredWorkflow =>
    structuredClone({
      id: row.id,
      name: row.name,
      document: row.document,
      enabled: row.enabled,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });

  return {
    resets,

    create: (userId, name, document) => {
      const created = now();
      const row = {
        id: randomUUID(),
        userId,
        name,
        document: structuredClone(document),
        enabled: false,
        createdAt: created,
        updatedAt: created,
      };
      rows.set(row.id, row);
      return Promise.resolve(copy(row));
    },

    get: (userId, id) => {
      const row = owned(userId, id);
      return Promise.resolve(row ? copy(row) : null);
    },

    list: (userId) =>
      Promise.resolve(
        [...rows.values()]
          .filter((row) => row.userId === userId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map(copy),
      ),

    update: (userId, id, name, document: Workflow) => {
      const row = owned(userId, id);
      if (!row) return Promise.resolve(null);
      if (triggerChanged(row.document, document)) resets.push(id);
      row.name = name;
      row.document = structuredClone(document);
      row.updatedAt = now();
      return Promise.resolve(copy(row));
    },

    setEnabled: (userId, id, enabled) => {
      const row = owned(userId, id);
      if (!row) return Promise.resolve(null);
      if (enabled && !row.enabled) resets.push(id);
      row.enabled = enabled;
      row.updatedAt = now();
      return Promise.resolve(copy(row));
    },

    delete: (userId, id) => Promise.resolve(owned(userId, id) ? rows.delete(id) : false),
  };
}
