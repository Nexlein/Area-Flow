// The stored shape of a workflow: a trigger, a linear chain, then at most one two-branch condition.
// The shape itself enforces the subject's bounds: no merge, no second or nested condition, nothing after a branch.
// Stored as one JSON document; each run keeps a copy of the version it started with. It never holds a credential:
// a node uses its owner's account for the node's Service, so the document can be shared as a template.
import type { Value } from './contract.ts';

/**
 * One placed node. A parameter holds a constant, or key paths:
 * - a `string` parameter may mix text and key paths, e.g. `"Mail from {{ trigger.from }}"`;
 * - a `number` or `boolean` parameter holds a constant, or exactly one key path (`"{{ node_2.count }}"`) to a key of the same type.
 */
export interface NodeInstance {
  /** `trigger` for the trigger; otherwise `node_<n>`, unique in the workflow and kept when the node moves. */
  id: string;
  /** A registered node type id, e.g. `discord.send_message`. */
  type: string;
  params: Record<string, Value>;
}

export const OPERATORS = ['equals', 'not_equals', 'contains', 'greater_than', 'less_than'] as const;
export type Operator = (typeof OPERATORS)[number];

/** A published key of an earlier node. */
export interface KeyRef {
  node: string;
  key: string;
}

/** Built into the engine, not a node type: it compares a published value with a constant. */
export interface Condition {
  left: KeyRef;
  operator: Operator;
  right: Value;
  /** Runs when the comparison holds; may be empty, which ends the run. */
  then: NodeInstance[];
  /** Runs otherwise; may be empty, which ends the run. */
  else: NodeInstance[];
}

export interface Workflow {
  /** Bumped when this shape changes, so stored workflows can be migrated. */
  version: 1;
  trigger: NodeInstance;
  /** Reactions run in order; no maximum. */
  steps: NodeInstance[];
  condition: Condition | null;
}

/**
 * `{{ <node id>.<key> }}`; spaces inside the braces are optional. Substitution copies the value, never evaluates it:
 * inside text, a number becomes its decimal text and a boolean `true` or `false`.
 */
export const KEY_PATH = /\{\{\s*([a-z][a-z0-9_]*)\.([a-z][a-z0-9_]*)\s*\}\}/g;

/** The key paths a text references, in order of appearance. */
export function keyPathsIn(text: string): KeyRef[] {
  return [...text.matchAll(KEY_PATH)].map(([, node = '', key = '']) => ({ node, key }));
}
