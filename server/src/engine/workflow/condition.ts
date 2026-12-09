// Decides which branch of a workflow's condition runs. Rules: docs/architecture/workflow-model.md ("Condition types").
import type { Value } from '../contract/index.ts';
import type { Condition, KeyRef, Operator } from './format.ts';
import { lookup, type Values } from './substitute.ts';

export type Branch = { ok: true; branch: 'then' | 'else' } | { ok: false; ref: KeyRef };

/** Compares the published value `left` with the constant `right`; a missing `left` runs neither branch. */
export function evaluate(condition: Condition, values: Values): Branch {
  const left = lookup(values, condition.left);
  if (left === undefined) return { ok: false, ref: condition.left };
  return { ok: true, branch: compare(left, condition.operator, condition.right) ? 'then' : 'else' };
}

/** Save makes `right` the type of `left`; a pair of other types still answers false instead of coercing. */
function compare(left: Value, operator: Operator, right: Value): boolean {
  if (typeof left !== typeof right) return false;
  switch (operator) {
    case 'equals':
      return fold(left) === fold(right);
    case 'not_equals':
      return fold(left) !== fold(right);
    case 'contains':
      return (
        typeof left === 'string' && typeof right === 'string' && fold(left).includes(fold(right))
      );
    case 'greater_than':
      return typeof left === 'number' && typeof right === 'number' && left > right;
    case 'less_than':
      return typeof left === 'number' && typeof right === 'number' && left < right;
  }
}

/** "Invoice" matches "invoice"; not locale-dependent, so every server compares the same way. */
function fold<T extends Value>(value: T): T {
  return (typeof value === 'string' ? value.toLowerCase() : value) as T;
}
