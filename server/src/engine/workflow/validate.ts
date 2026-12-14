// The save check: refuses a workflow the engine could not run, before it is stored, and names every faulty place at once.
// Rules: docs/architecture/workflow-model.md ("Node types", "Where key paths may appear", "Condition types").
import type { Outputs, ParamSpec, Registry, Value, ValueType } from '../contract/index.ts';
import {
  parseTemplate,
  type Condition,
  type KeyRef,
  type NodeInstance,
  type Operator,
  type Workflow,
} from './format.ts';

/**
 * `fields` maps a place of the document (`steps.0.params.message`, `condition.left`) to a stable lowercase code the
 * client translates, the shape of the API's save error (#127). One code per place, the first found.
 */
export type SaveCheck = { ok: true } | { ok: false; fields: Record<string, string> };

/** What the nodes before a position published, by node id; `undefined` when the node's type is unknown (already reported). */
type Scope = Map<string, Outputs | undefined>;

type Resolved = { problem: string } | { type: ValueType | undefined };

type Checked = { problem: string } | { constant: boolean };

/** The operators each value type accepts (workflow-model.md, "Condition types"). */
const OPERATORS_OF: Record<ValueType, readonly Operator[]> = {
  string: ['equals', 'not_equals', 'contains'],
  number: ['equals', 'not_equals', 'greater_than', 'less_than'],
  boolean: ['equals', 'not_equals'],
};

/** Checks the workflow against the Services' declarations. The shape itself (the bounds) is the schema's job, done before. */
export function validateWorkflow(workflow: Workflow, registry: Registry): SaveCheck {
  const fields: Record<string, string> = {};
  const report = (path: string, code: string): void => {
    if (!Object.hasOwn(fields, path)) fields[path] = code;
  };

  // Every id of the document: a key path to a node that exists but comes later is told apart from one to no node
  const allIds = new Set<string>([
    workflow.trigger.id,
    ...nodesOf(workflow).map((node) => node.id),
  ]);
  const seenIds = new Set<string>();

  function resolve(ref: KeyRef, scope: Scope): Resolved {
    if (!scope.has(ref.node)) {
      return { problem: allIds.has(ref.node) ? 'node_not_earlier' : 'unknown_node' };
    }
    const outputs = scope.get(ref.node);
    // The node's type was refused already: its keys are unknown, so no second error
    if (outputs === undefined) return { type: undefined };
    const output = Object.hasOwn(outputs, ref.key) ? outputs[ref.key] : undefined;
    return output === undefined ? { problem: 'unknown_key' } : { type: output.type };
  }

  function checkValue(value: Value, spec: ParamSpec, scope: Scope, allowRefs: boolean): Checked {
    // A parameter with fixed choices takes one of them, as a constant: the builder shows a list
    if (spec.choices) {
      return spec.choices.some((choice) => choice.value === value)
        ? { constant: true }
        : { problem: 'invalid_choice' };
    }
    if (typeof value !== 'string') {
      return typeof value === spec.type ? { constant: true } : { problem: 'invalid_param_type' };
    }

    const parsed = parseTemplate(value);
    if (!parsed.ok) return { problem: parsed.code };
    const refs = parsed.parts.flatMap((part) => ('ref' in part ? [part.ref] : []));
    if (refs.length === 0) {
      return spec.type === 'string' ? { constant: true } : { problem: 'invalid_param_type' };
    }
    // Nothing runs before the trigger, so its parameters hold constants only
    if (!allowRefs) return { problem: 'key_path_in_trigger' };
    // A number or yes/no parameter takes exactly one key path and nothing around it
    if (spec.type !== 'string' && parsed.parts.length !== 1)
      return { problem: 'invalid_param_type' };

    for (const ref of refs) {
      const found = resolve(ref, scope);
      if ('problem' in found) return found;
      if (spec.type !== 'string' && found.type !== undefined && found.type !== spec.type) {
        return { problem: 'key_type_mismatch' };
      }
    }
    return { constant: false };
  }

  /** Checks one placed node, and returns what it publishes for the nodes after it. */
  function checkNode(
    path: string,
    node: NodeInstance,
    kind: 'action' | 'reaction',
    scope: Scope,
  ): Outputs | undefined {
    const found = kind === 'action' ? registry.action(node.type) : registry.reaction(node.type);
    if (!found) {
      const other = kind === 'action' ? registry.reaction(node.type) : registry.action(node.type);
      report(`${path}.type`, other ? 'wrong_node_kind' : 'unknown_node_type');
      return undefined;
    }

    const specs = found.node.params;
    for (const name of Object.keys(node.params)) {
      if (!Object.hasOwn(specs, name)) report(`${path}.params.${name}`, 'unknown_param');
    }

    // What the node's own check may read: constants only, a key path is known at run time
    const constants: Record<string, Value> = {};
    for (const [name, spec] of Object.entries(specs)) {
      const where = `${path}.params.${name}`;
      const value = Object.hasOwn(node.params, name) ? node.params[name] : undefined;
      // The executor fills in a default for a parameter left out
      if (value === undefined) {
        if (spec.required && spec.default === undefined) report(where, 'param_required');
        // The node's own check sees what the executor will pass
        else if (spec.default !== undefined) constants[name] = spec.default;
        continue;
      }
      const checked = checkValue(value, spec, scope, kind === 'reaction');
      if ('problem' in checked) report(where, checked.problem);
      else if (checked.constant) constants[name] = value;
    }

    for (const problem of found.node.validate?.(constants) ?? []) {
      report(`${path}.params.${problem.param}`, problem.code);
    }
    return found.node.outputs;
  }

  function checkChain(path: string, nodes: readonly NodeInstance[], scope: Scope): void {
    nodes.forEach((node, index) => {
      const where = `${path}.${index}`;
      const outputs = checkNode(where, node, 'reaction', scope);
      if (seenIds.has(node.id)) report(`${where}.id`, 'duplicate_node_id');
      else scope.set(node.id, outputs);
      // `node_<n>` only: `condition` is the id the executor gives the condition in run records
      if (!/^node_\d+$/.test(node.id)) report(`${where}.id`, 'invalid_node_id');
      seenIds.add(node.id);
    });
  }

  function checkCondition(condition: Condition, scope: Scope): void {
    const left = resolve(condition.left, scope);
    if ('problem' in left) {
      report('condition.left', left.problem);
    } else if (left.type !== undefined) {
      if (!OPERATORS_OF[left.type].includes(condition.operator)) {
        report('condition.operator', 'operator_not_for_type');
      }
      if (typeof condition.right !== left.type) report('condition.right', 'right_type_mismatch');
    }

    if (condition.then.length === 0 && condition.else.length === 0) {
      report('condition', 'empty_condition');
    }
    // A branch sees the trigger, the steps and its own earlier nodes, never the other branch
    checkChain('condition.then', condition.then, new Map(scope));
    checkChain('condition.else', condition.else, new Map(scope));
  }

  if (workflow.trigger.id !== 'trigger') report('trigger.id', 'invalid_node_id');
  seenIds.add(workflow.trigger.id);
  const scope: Scope = new Map([
    [workflow.trigger.id, checkNode('trigger', workflow.trigger, 'action', new Map())],
  ]);
  checkChain('steps', workflow.steps, scope);
  if (workflow.condition) checkCondition(workflow.condition, scope);
  else if (workflow.steps.length === 0) report('steps', 'no_reaction');

  return Object.keys(fields).length === 0 ? { ok: true } : { ok: false, fields };
}

/** Every node after the trigger, in document order. */
function nodesOf(workflow: Workflow): NodeInstance[] {
  return [
    ...workflow.steps,
    ...(workflow.condition ? [...workflow.condition.then, ...workflow.condition.else] : []),
  ];
}
