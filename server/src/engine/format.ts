// The stored shape of a workflow: a trigger, a linear chain, then at most one two-branch condition.
// The shape itself enforces the subject's bounds: no merge, no second or nested condition, nothing after a branch.
// Stored as one JSON document; each run keeps a copy of the version it started with. It never holds a credential:
// a node uses its owner's account for the node's Service.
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

/** A text parameter cut into plain text and key paths, e.g. `Mail from {{ trigger.from }}` → text, key path. */
export type TemplatePart = { text: string } | { ref: KeyRef };

export type ParsedTemplate = { ok: true; parts: TemplatePart[] } | { ok: false; error: string };

const REF = /^([a-z][a-z0-9_]*)\.([a-z][a-z0-9_]*)$/;

/**
 * Reads the key paths of a parameter. Every `{{` opens a key path, `{{ <node id>.<key> }}`, spaces optional inside
 * the braces; anything else between `{{` and `}}`, or a `{{` never closed, is an error, so the save check rejects a
 * typo instead of sending it as text. A literal `{{` cannot be written.
 * Substitution joins the parts and copies each value as data, never evaluating it: inside text, a number becomes its
 * decimal text and a boolean `true` or `false`.
 */
export function parseTemplate(text: string): ParsedTemplate {
  const parts: TemplatePart[] = [];
  let rest = text;
  for (let open = rest.indexOf('{{'); open !== -1; open = rest.indexOf('{{')) {
    const close = rest.indexOf('}}', open + 2);
    if (close === -1)
      return { ok: false, error: `"{{" at "${rest.slice(open, open + 20)}" is never closed` };
    const inside = rest.slice(open + 2, close).trim();
    const match = REF.exec(inside);
    if (!match) return { ok: false, error: `"{{ ${inside} }}" is not {{ <node id>.<key> }}` };
    if (open > 0) parts.push({ text: rest.slice(0, open) });
    parts.push({ ref: { node: match[1] ?? '', key: match[2] ?? '' } });
    rest = rest.slice(close + 2);
  }
  if (rest !== '') parts.push({ text: rest });
  return { ok: true, parts };
}
