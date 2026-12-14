// The builder's model: a workflow being edited, and the pure functions that change it, with no UI in them.
// The shape is the server's document (docs/architecture/workflow-model.md), so a save error's path names a place of it.
import type { components, paths } from '../../shared/api/schema.d.ts';

export type About = paths['/about.json']['get']['responses'][200]['content']['application/json'];
export type Workflow = components['schemas']['Workflow'];
export type NodeInstance = Workflow['trigger'];
export type Condition = NonNullable<Workflow['condition']>;
export type Operator = Condition['operator'];
export type Value = string | number | boolean;
export type ValueType = 'string' | 'number' | 'boolean';

type AboutService = About['services'][number];
/** A node type as `about.json` describes it: its labels in both languages, its parameters and the keys it publishes. */
export type AboutNode = AboutService['actions'][number];
export type Text = AboutNode['label'];

/** A workflow being edited. The trigger is chosen first, so until then it is `null`. */
export interface Draft {
  name: string;
  trigger: NodeInstance | null;
  steps: NodeInstance[];
  condition: Condition | null;
  /** The number the next node gets: ids are `node_<n>` and never reused, even after a node is removed. */
  nextNumber: number;
}

/** The three lists that hold reactions. */
export type List = 'steps' | 'then' | 'else';

/** A node of the draft: the trigger, or the reaction at an index of one list. */
export type NodeRef = { list: 'trigger' } | { list: List; index: number };

/** A node type of the catalogue, with the Service that offers it. */
export interface CatalogueEntry {
  service: AboutService;
  node: AboutNode;
}

export const OPERATORS: readonly Operator[] = [
  'equals',
  'not_equals',
  'contains',
  'greater_than',
  'less_than',
];

/** The operators each value type accepts: the server's rule, so the builder never offers one the save refuses. */
const OPERATORS_OF: Record<ValueType, readonly Operator[]> = {
  string: ['equals', 'not_equals', 'contains'],
  number: ['equals', 'not_equals', 'greater_than', 'less_than'],
  boolean: ['equals', 'not_equals'],
};

export function operatorsFor(type: ValueType): readonly Operator[] {
  return OPERATORS_OF[type];
}

// --- The catalogue -------------------------------------------------------------------------------------------------

/** Every Action the server offers: what a trigger can be. */
export function actionsOf(about: About): CatalogueEntry[] {
  return about.services.flatMap((service) => service.actions.map((node) => ({ service, node })));
}

/** Every REAction the server offers: what a reaction can be. */
export function reactionsOf(about: About): CatalogueEntry[] {
  return about.services.flatMap((service) => service.reactions.map((node) => ({ service, node })));
}

/** A node type by its id, `<service id>.<name>`; undefined when the server no longer offers it. */
export function findNode(about: About, typeId: string): CatalogueEntry | undefined {
  return [...actionsOf(about), ...reactionsOf(about)].find((entry) => entry.node.id === typeId);
}

/** What a new node starts with: the Service's defaults, and the first choice of a required parameter with fixed choices. */
function initialParams(node: AboutNode): Record<string, Value> {
  const params: Record<string, Value> = {};
  for (const [name, spec] of Object.entries(node.params)) {
    if (spec.default !== undefined) params[name] = spec.default;
    else if (spec.required && spec.choices?.[0]) params[name] = spec.choices[0].value;
  }
  return params;
}

// --- The draft -------------------------------------------------------------------------------------------------------

export function emptyDraft(): Draft {
  return { name: '', trigger: null, steps: [], condition: null, nextNumber: 2 };
}

/** A node without the parameters its Service no longer declares: they are hidden in the form, and the save refuses them. */
function declaredOnly(about: About, node: NodeInstance): NodeInstance {
  const entry = findNode(about, node.type);
  if (!entry) return node;
  return {
    ...node,
    params: Object.fromEntries(
      Object.entries(node.params).filter(([param]) => Object.hasOwn(entry.node.params, param)),
    ),
  };
}

/** The draft of a saved workflow; new nodes continue after the highest `node_<n>` it holds. */
export function fromDocument(name: string, document: Workflow, about: About): Draft {
  const nodes = [
    document.trigger,
    ...document.steps,
    ...(document.condition ? [...document.condition.then, ...document.condition.else] : []),
  ];
  const numbers = nodes.map((node) => Number(/^node_(\d+)$/.exec(node.id)?.[1] ?? 0));
  return {
    name,
    trigger: declaredOnly(about, document.trigger),
    steps: document.steps.map((node) => declaredOnly(about, node)),
    condition: document.condition && {
      ...document.condition,
      then: document.condition.then.map((node) => declaredOnly(about, node)),
      else: document.condition.else.map((node) => declaredOnly(about, node)),
    },
    nextNumber: Math.max(1, ...numbers) + 1,
  };
}

/** The document to save, or null while there is no trigger. */
export function toDocument(draft: Draft): Workflow | null {
  if (!draft.trigger) return null;
  return { version: 1, trigger: draft.trigger, steps: draft.steps, condition: draft.condition };
}

export function setName(draft: Draft, name: string): Draft {
  return { ...draft, name };
}

/** Picking another trigger starts it from its defaults: the old parameters belonged to another node type. */
export function setTrigger(draft: Draft, about: About, typeId: string): Draft {
  const entry = actionsOf(about).find((action) => action.node.id === typeId);
  if (!entry) return draft;
  return {
    ...draft,
    trigger: { id: 'trigger', type: typeId, params: initialParams(entry.node) },
  };
}

function listOf(draft: Draft, list: List): NodeInstance[] {
  if (list === 'steps') return draft.steps;
  return draft.condition?.[list] ?? [];
}

/** The same draft with one list replaced; a branch of a draft with no condition has nowhere to go. */
function withList(draft: Draft, list: List, nodes: NodeInstance[]): Draft {
  if (list === 'steps') return { ...draft, steps: nodes };
  if (!draft.condition) return draft;
  return { ...draft, condition: { ...draft.condition, [list]: nodes } };
}

/** Adds a reaction at the end of a list, with the next id. */
export function addNode(draft: Draft, about: About, list: List, typeId: string): Draft {
  const entry = reactionsOf(about).find((reaction) => reaction.node.id === typeId);
  if (!entry || (list !== 'steps' && !draft.condition)) return draft;
  const node: NodeInstance = {
    id: `node_${draft.nextNumber}`,
    type: typeId,
    params: initialParams(entry.node),
  };
  return {
    ...withList(draft, list, [...listOf(draft, list), node]),
    nextNumber: draft.nextNumber + 1,
  };
}

export function removeNode(draft: Draft, list: List, index: number): Draft {
  return withList(
    draft,
    list,
    listOf(draft, list).filter((_node, at) => at !== index),
  );
}

/** Moves a reaction one place up (`-1`) or down (`1`) in its list; the id stays, so key paths still point to it. */
export function moveNode(draft: Draft, list: List, index: number, by: -1 | 1): Draft {
  const nodes = [...listOf(draft, list)];
  const target = index + by;
  const node = nodes[index];
  const other = nodes[target];
  if (!node || !other) return draft;
  nodes[index] = other;
  nodes[target] = node;
  return withList(draft, list, nodes);
}

/** Sets one parameter of a node; `undefined` removes it, so the save says it is missing instead of reading "". */
export function setParam(
  draft: Draft,
  ref: NodeRef,
  name: string,
  value: Value | undefined,
): Draft {
  const change = (node: NodeInstance): NodeInstance => {
    const others = Object.fromEntries(Object.entries(node.params).filter(([key]) => key !== name));
    return { ...node, params: value === undefined ? others : { ...others, [name]: value } };
  };
  if (ref.list === 'trigger') {
    return draft.trigger ? { ...draft, trigger: change(draft.trigger) } : draft;
  }
  return withList(
    draft,
    ref.list,
    listOf(draft, ref.list).map((node, at) => (at === ref.index ? change(node) : node)),
  );
}

// --- The condition ---------------------------------------------------------------------------------------------------

/** What a new condition holds: the first key published before it, compared with an empty value of its type. */
export function addCondition(draft: Draft, about: About): Draft {
  if (draft.condition) return draft;
  const left = keysBefore(draft, about, 'condition')[0];
  if (!left) return draft;
  return {
    ...draft,
    condition: {
      left: { node: left.node, key: left.key },
      operator: 'equals',
      right: emptyValue(left.type),
      then: [],
      else: [],
    },
  };
}

export function removeCondition(draft: Draft): Draft {
  return { ...draft, condition: null };
}

/** Changes what the condition compares. A new left key of another type resets the operator and the value to fit it. */
export function setCondition(
  draft: Draft,
  about: About,
  change: { left?: { node: string; key: string }; operator?: Operator; right?: Value },
): Draft {
  const { condition } = draft;
  if (!condition) return draft;
  if (!change.left) {
    return {
      ...draft,
      condition: {
        ...condition,
        ...(change.operator && { operator: change.operator }),
        ...(change.right !== undefined && { right: change.right }),
      },
    };
  }
  const key = keysBefore(draft, about, 'condition').find(
    (candidate) => candidate.node === change.left?.node && candidate.key === change.left.key,
  );
  if (!key) return draft;
  const before = keysBefore(draft, about, 'condition').find(
    (candidate) => candidate.node === condition.left.node && candidate.key === condition.left.key,
  );
  const sameType = before?.type === key.type;
  return {
    ...draft,
    condition: {
      ...condition,
      left: change.left,
      operator: sameType ? condition.operator : 'equals',
      right: sameType ? condition.right : emptyValue(key.type),
    },
  };
}

export function emptyValue(type: ValueType): Value {
  if (type === 'number') return 0;
  if (type === 'boolean') return true;
  return '';
}

// --- Key paths -------------------------------------------------------------------------------------------------------

/** A value an earlier node publishes, which a later parameter or the condition can use. */
export interface ScopeKey {
  /** Id of the node that publishes it: `trigger`, `node_2`... */
  node: string;
  /** Where the node is, to name it for the user: the trigger, or a reaction of a list. */
  ref: NodeRef;
  nodeLabel: Text;
  key: string;
  label: Text;
  type: ValueType;
  optional: boolean;
}

/** The nodes in the order they run before a place: the trigger, the steps, then a branch's earlier nodes. */
function nodesBefore(
  draft: Draft,
  ref: NodeRef | 'condition',
): { node: NodeInstance; ref: NodeRef }[] {
  const all: { node: NodeInstance; ref: NodeRef }[] = [];
  if (draft.trigger) all.push({ node: draft.trigger, ref: { list: 'trigger' } });
  const steps = draft.steps.map((node, index) => ({
    node,
    ref: { list: 'steps', index } as const,
  }));
  if (ref === 'condition') return [...all, ...steps];
  if (ref.list === 'trigger') return [];
  if (ref.list === 'steps') return [...all, ...steps.slice(0, ref.index)];
  // A branch sees the trigger, every step and its own earlier nodes, never the other branch
  const own = listOf(draft, ref.list)
    .slice(0, ref.index)
    .map((node, index) => ({ node, ref: { list: ref.list, index } }));
  return [...all, ...steps, ...own];
}

/** The keys a place may read: those the nodes before it declare. */
export function keysBefore(draft: Draft, about: About, ref: NodeRef | 'condition'): ScopeKey[] {
  return nodesBefore(draft, ref).flatMap(({ node, ref: nodeRef }) => {
    const entry = findNode(about, node.type);
    if (!entry) return [];
    return Object.entries(entry.node.outputs).map(([key, output]) => ({
      node: node.id,
      ref: nodeRef,
      nodeLabel: entry.node.label,
      key,
      label: output.label,
      type: output.type,
      optional: output.optional,
    }));
  });
}

/** `{{ node.key }}`, as the server's text parameters read it. */
export function keyPathText(node: string, key: string): string {
  return `{{ ${node}.${key} }}`;
}

const WHOLE_KEY_PATH = /^\{\{\s*([a-z][a-z0-9_]*)\.([a-z][a-z0-9_]*)\s*\}\}$/;

/** The key a value is, when it is exactly one key path; how a number or yes/no parameter holds a value from a node. */
export function asKeyPath(value: Value | undefined): { node: string; key: string } | null {
  if (typeof value !== 'string') return null;
  const match = WHOLE_KEY_PATH.exec(value);
  return match?.[1] && match[2] ? { node: match[1], key: match[2] } : null;
}

// --- Where an error from the server points ---------------------------------------------------------------------------

/** The place of a node in the server's document, the start of every path in a save error: `steps.0`, `condition.then.1`. */
export function pathOf(ref: NodeRef): string {
  if (ref.list === 'trigger') return 'trigger';
  return ref.list === 'steps' ? `steps.${ref.index}` : `condition.${ref.list}.${ref.index}`;
}
