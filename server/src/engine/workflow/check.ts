// The save check: finds every reason a workflow cannot run, so the user fixes it before it ever fails.
// Rules: docs/architecture/workflow-model.md ("Node types", "Our decisions"); the shape itself is `format.ts`'s job.
import type { OutputSpec, Outputs, Params, Registry, Value, ValueType } from '../contract/index.ts';
import {
  parseTemplate,
  type Condition,
  type KeyRef,
  type NodeInstance,
  type Operator,
  type Workflow,
} from './format.ts';

/** Where the problem is (`steps.0.params.message`, `condition.left`) to the code the client translates. */
export type SaveProblems = Record<string, string>;

/** What the nodes before this one publish, by node id; null for a node whose type is unknown, so nothing is known. */
type Scope = ReadonlyMap<string, Outputs | null>;

const OPERATORS_OF: Record<ValueType, readonly Operator[]> = {
  string: ['equals', 'not_equals', 'contains'],
  number: ['equals', 'not_equals', 'greater_than', 'less_than'],
  boolean: ['equals', 'not_equals'],
};

/** Text PostgreSQL can store in a `jsonb` document: no NUL character, no lone surrogate. */
export function isStorable(text: string): boolean {
  return text.isWellFormed() && !text.includes('\0');
}

/**
 * Checks a workflow of the right shape against the registry and returns all its problems at once, empty when it can
 * run. The first problem found at a place is the one kept there.
 */
export function checkWorkflow(registry: Registry, workflow: Workflow): SaveProblems {
  const problems: SaveProblems = {};
  const add = (path: string, code: string): void => {
    problems[path] ??= code;
  };

  const everyNode = [
    workflow.trigger,
    ...workflow.steps,
    ...(workflow.condition?.then ?? []),
    ...(workflow.condition?.else ?? []),
  ];
  const known = new Set(everyNode.map((node) => node.id));
  const taken = new Set<string>();

  const checkId = (path: string, node: NodeInstance, expected: RegExp): void => {
    if (!expected.test(node.id)) add(`${path}.id`, 'invalid_node_id');
    else if (taken.has(node.id)) add(`${path}.id`, 'duplicate_node_id');
    taken.add(node.id);
  };

  /** Checks one node and returns what it publishes, to add to the scope of the nodes after it. */
  const checkNode = (
    path: string,
    node: NodeInstance,
    kind: 'trigger' | 'reaction',
    scope: Scope,
  ): Outputs | null => {
    checkId(path, node, kind === 'trigger' ? /^trigger$/ : /^node_\d+$/);
    const found = kind === 'trigger' ? registry.action(node.type) : registry.reaction(node.type);
    if (!found) {
      const other = kind === 'trigger' ? registry.reaction(node.type) : registry.action(node.type);
      add(`${path}.type`, other ? 'wrong_node_kind' : 'unknown_node_type');
      // Its parameters cannot be checked, and a later node cannot reference what it publishes
      return null;
    }

    const { params, outputs } = found.node;
    const constants = checkParams(path, node, params, kind === 'reaction' ? scope : null);
    for (const problem of found.node.validate?.(constants) ?? []) {
      add(`${path}.params.${problem.param}`, problem.code);
    }
    return outputs;
  };

  /** Checks the parameters; `scope` is null where key paths are not allowed. Returns the constants. */
  const checkParams = (
    path: string,
    node: NodeInstance,
    specs: Params,
    scope: Scope | null,
  ): Partial<Record<string, Value>> => {
    const constants: Partial<Record<string, Value>> = {};
    for (const name of Object.keys(node.params)) {
      if (!Object.hasOwn(specs, name)) add(`${path}.params.${name}`, 'unknown_param');
    }

    for (const [name, spec] of Object.entries(specs)) {
      const at = `${path}.params.${name}`;
      if (!Object.hasOwn(node.params, name)) {
        if (spec.required && spec.default === undefined) add(at, 'param_required');
        continue;
      }
      const value = node.params[name];
      if (value === undefined) continue;
      if (typeof value === 'string' && !isStorable(value)) {
        add(at, 'invalid_text');
        continue;
      }

      if (typeof value === 'string') {
        const parsed = parseTemplate(value);
        if (!parsed.ok) {
          add(at, parsed.code);
          continue;
        }
        const refs = parsed.parts.flatMap((part) => ('ref' in part ? [part.ref] : []));
        if (refs.length > 0) {
          // Nothing runs before the trigger; and a value from a key path cannot be one of fixed choices
          if (scope === null || spec.choices) {
            add(at, scope === null ? 'key_path_in_trigger' : 'invalid_choice');
            continue;
          }
          const published = refs.map((ref) => checkRef(at, ref, scope));
          // A number or yes/no parameter takes exactly one key path, to a key of its type
          if (spec.type !== 'string') {
            const [only] = published;
            if (parsed.parts.length !== 1 || (only !== undefined && only.type !== spec.type)) {
              add(at, 'key_type_mismatch');
            }
          }
          continue;
        }
      }

      if (typeof value !== spec.type) add(at, 'invalid_param_type');
      else if (spec.choices && !spec.choices.some((choice) => choice.value === value)) {
        add(at, 'invalid_choice');
      } else constants[name] = value;
    }
    return constants;
  };

  /** Checks that a key path names an earlier node and a key it declares; returns the key's declaration. */
  const checkRef = (at: string, ref: KeyRef, scope: Scope): OutputSpec | undefined => {
    if (!scope.has(ref.node)) {
      // Known but not in scope: itself, a later node, or a node of the other branch
      add(at, known.has(ref.node) ? 'node_not_earlier' : 'unknown_node');
      return undefined;
    }
    const outputs = scope.get(ref.node);
    if (!outputs) return undefined;
    if (!Object.hasOwn(outputs, ref.key)) {
      add(at, 'unknown_key');
      return undefined;
    }
    return outputs[ref.key];
  };

  const checkCondition = (condition: Condition, scope: Scope): void => {
    const left = checkRef('condition.left', condition.left, scope);
    if (typeof condition.right === 'string' && !isStorable(condition.right)) {
      add('condition.right', 'invalid_text');
    }
    if (!left) return;
    if (!OPERATORS_OF[left.type].includes(condition.operator)) {
      add('condition.operator', 'operator_not_for_type');
    }
    if (typeof condition.right === left.type) return;
    add('condition.right', 'right_type_mismatch');
  };

  const checkChain = (prefix: string, nodes: readonly NodeInstance[], from: Scope): Scope => {
    const scope = new Map(from);
    nodes.forEach((node, index) => {
      const outputs = checkNode(`${prefix}.${index}`, node, 'reaction', scope);
      // A duplicate id keeps the first node's keys: the problem is reported on the id
      if (!scope.has(node.id)) scope.set(node.id, outputs);
    });
    return scope;
  };

  const triggerScope = new Map<string, Outputs | null>([
    ['trigger', checkNode('trigger', workflow.trigger, 'trigger', new Map())],
  ]);
  const afterSteps = checkChain('steps', workflow.steps, triggerScope);

  const { condition } = workflow;
  if (condition) {
    checkCondition(condition, afterSteps);
    // Each branch sees the nodes before the condition and its own earlier nodes, never the other branch
    checkChain('condition.then', condition.then, afterSteps);
    checkChain('condition.else', condition.else, afterSteps);
    if (condition.then.length === 0 && condition.else.length === 0) {
      add('condition', 'empty_condition');
    }
  } else if (workflow.steps.length === 0) {
    add('steps', 'no_reaction');
  }

  return problems;
}
