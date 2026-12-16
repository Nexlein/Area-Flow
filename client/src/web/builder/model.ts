// Holds the workflow being built and the rules of the "+" buttons: where a block may be added, moved or removed, and what an earlier block publishes.
// Pure functions on a draft, no screen: the draft is not the stored document, since the user holds half-built blocks (a Service chosen, no action yet).
import { findNode, type About, type CatalogueNode } from './catalogue.ts';

export type ParamValue = string | number | boolean;

/** Where a reaction can go: the chain, or one of the condition's two branches. */
export type Place = 'steps' | 'then' | 'else';

export interface DraftNode {
  /** `trigger`, or `node_<n>`: given once, kept when the block moves, never reused. */
  id: string;
  /** The Service the user picked first; `null` while the block is empty. */
  service: string | null;
  /** `<service>.<name>`; `null` until the user picks the Action or REAction inside the block. */
  type: string | null;
  params: Record<string, ParamValue>;
}

export interface DraftCondition {
  /** The published key compared; `null` until the user picks one. */
  left: { node: string; key: string } | null;
  operator: Operator;
  right: ParamValue;
  then: DraftNode[];
  else: DraftNode[];
}

export interface Draft {
  name: string;
  trigger: DraftNode;
  /** The reactions in order; the condition, when there is one, comes after the last. */
  steps: DraftNode[];
  condition: DraftCondition | null;
  /** The number the next block is given: only grows, so an id is never reused after a deletion. */
  nextNumber: number;
}

// The stored document and its operators, as docs/architecture/workflow-model.md fixes them (server/src/engine/workflow/format.ts).
// Narrower local copies of the OpenAPI's `Workflow`: the typecheck of the save call (screens/workflowsApi.ts) keeps them compatible.
export const OPERATORS = ['equals', 'not_equals', 'contains', 'greater_than', 'less_than'] as const;
export type Operator = (typeof OPERATORS)[number];

export interface DocumentNode {
  id: string;
  type: string;
  params: Record<string, ParamValue>;
}

export interface WorkflowDocument {
  version: 1;
  trigger: DocumentNode;
  steps: DocumentNode[];
  condition: {
    left: { node: string; key: string };
    operator: Operator;
    right: ParamValue;
    then: DocumentNode[];
    else: DocumentNode[];
  } | null;
}

function emptyNode(id: string): DraftNode {
  return { id, service: null, type: null, params: {} };
}

/** A new workflow: one empty trigger block, waiting for its Service. */
export function emptyDraft(): Draft {
  return { name: '', trigger: emptyNode('trigger'), steps: [], condition: null, nextNumber: 2 };
}

/** Every block, in the order they run: the trigger, the chain, then `then` and `else`. */
export function nodesOf(draft: Draft): DraftNode[] {
  return [
    draft.trigger,
    ...draft.steps,
    ...(draft.condition?.then ?? []),
    ...(draft.condition?.else ?? []),
  ];
}

/** The block with this id, or `undefined` once it has been removed. */
export function nodeOf(draft: Draft, id: string): DraftNode | undefined {
  return nodesOf(draft).find((node) => node.id === id);
}

/** Where a block sits, or `undefined` when the draft has no such block. */
export function locate(
  draft: Draft,
  id: string,
): { place: 'trigger' | Place; index: number } | undefined {
  if (draft.trigger.id === id) return { place: 'trigger', index: 0 };
  for (const place of ['steps', 'then', 'else'] as const) {
    const index = listOf(draft, place).findIndex((node) => node.id === id);
    if (index !== -1) return { place, index };
  }
  return undefined;
}

function listOf(draft: Draft, place: Place): DraftNode[] {
  return place === 'steps' ? draft.steps : (draft.condition?.[place] ?? []);
}

function withList(draft: Draft, place: Place, list: DraftNode[]): Draft {
  if (place === 'steps') return { ...draft, steps: list };
  return draft.condition ? { ...draft, condition: { ...draft.condition, [place]: list } } : draft;
}

/** Applies `change` to the block with this id, wherever it is. */
function updateNode(draft: Draft, id: string, change: (node: DraftNode) => DraftNode): Draft {
  const apply = (node: DraftNode): DraftNode => (node.id === id ? change(node) : node);
  return {
    ...draft,
    trigger: apply(draft.trigger),
    steps: draft.steps.map(apply),
    condition: draft.condition && {
      ...draft.condition,
      then: draft.condition.then.map(apply),
      else: draft.condition.else.map(apply),
    },
  };
}

/** Picks the Service of a block. The Action and its parameters belong to the old Service, so they go. */
export function setService(draft: Draft, id: string, service: string): Draft {
  return updateNode(draft, id, (node) =>
    node.service === service ? node : { ...node, service, type: null, params: {} },
  );
}

/** Puts a block back to empty, to start again from the choice of a Service. */
export function clearService(draft: Draft, id: string): Draft {
  return updateNode(draft, id, (node) => emptyNode(node.id));
}

/** Picks the Action or REAction inside a block; the parameters of the old one go. */
export function setType(draft: Draft, id: string, type: string): Draft {
  return updateNode(draft, id, (node) =>
    node.type === type ? node : { ...node, type, params: {} },
  );
}

export function setParam(draft: Draft, id: string, name: string, value: ParamValue): Draft {
  return updateNode(draft, id, (node) => ({ ...node, params: { ...node.params, [name]: value } }));
}

export function setName(draft: Draft, name: string): Draft {
  return { ...draft, name };
}

/** The places a "+" can add a reaction to the list, as an index in it: before the first block, between two, or after the last. */
export function slotsOf(draft: Draft, place: Place): number[] {
  if (place !== 'steps' && !draft.condition) return [];
  return Array.from({ length: listOf(draft, place).length + 1 }, (_, index) => index);
}

/**
 * The condition is offered once, and only at the end of the chain: nothing may follow it (bound 4), so a "+" in the middle
 * would have to decide where the later reactions go. Branches never hold a condition (bound 3).
 */
export function canAddCondition(draft: Draft, place: Place, index: number): boolean {
  return place === 'steps' && draft.condition === null && index === draft.steps.length;
}

/** Adds an empty reaction block at this index of the list, with the next unused id. */
export function insertStep(draft: Draft, place: Place, index: number): Draft {
  const list = listOf(draft, place);
  if (index < 0 || index > list.length || (place !== 'steps' && !draft.condition)) return draft;
  const node = emptyNode(`node_${draft.nextNumber}`);
  const next = withList(draft, place, list.toSpliced(index, 0, node));
  return { ...next, nextNumber: draft.nextNumber + 1 };
}

/** Adds the condition at the end of the chain, with both branches empty. */
export function addCondition(draft: Draft): Draft {
  if (draft.condition) return draft;
  return {
    ...draft,
    condition: { left: null, operator: 'equals', right: '', then: [], else: [] },
  };
}

/** Removes the condition and, with it, the blocks of both branches. */
export function removeCondition(draft: Draft): Draft {
  return { ...draft, condition: null };
}

export function setCondition(
  draft: Draft,
  change: Partial<Omit<DraftCondition, 'then' | 'else'>>,
): Draft {
  return draft.condition ? { ...draft, condition: { ...draft.condition, ...change } } : draft;
}

/**
 * Removes a reaction. The trigger cannot be removed, only replaced. Key paths that pointed at the block stay in the text of
 * later blocks: the save check reports them (`unknown_node`), the builder never rewrites what the user typed.
 */
export function removeNode(draft: Draft, id: string): Draft {
  const at = locate(draft, id);
  if (!at || at.place === 'trigger') return draft;
  return withList(draft, at.place, listOf(draft, at.place).toSpliced(at.index, 1));
}

/** Moves a reaction one place up (-1) or down (+1) inside its own list; a block never changes list. */
export function moveNode(draft: Draft, id: string, direction: -1 | 1): Draft {
  const at = locate(draft, id);
  if (!at || at.place === 'trigger') return draft;
  const list = listOf(draft, at.place);
  const target = at.index + direction;
  const moved = list[at.index];
  if (!moved || target < 0 || target >= list.length) return draft;
  return withList(draft, at.place, list.toSpliced(at.index, 1).toSpliced(target, 0, moved));
}

/** The blocks whose published keys a block may use: the trigger, the chain before it, and for a branch the whole chain. */
export function nodesBefore(draft: Draft, id: string): DraftNode[] {
  if (id === 'condition') return [draft.trigger, ...draft.steps];
  const at = locate(draft, id);
  if (!at || at.place === 'trigger') return [];
  if (at.place === 'steps') return [draft.trigger, ...draft.steps.slice(0, at.index)];
  return [draft.trigger, ...draft.steps, ...listOf(draft, at.place).slice(0, at.index)];
}

export interface PublishedKey {
  node: string;
  key: string;
  type: 'string' | 'number' | 'boolean';
  label: { en: string; fr: string };
  optional: boolean;
}

/** The keys a block may insert in a parameter, from the declarations of the blocks before it that already have an Action. */
export function keysBefore(draft: Draft, about: About, id: string): PublishedKey[] {
  return nodesBefore(draft, id).flatMap((node) => {
    const declared: CatalogueNode | undefined = node.type ? findNode(about, node.type) : undefined;
    return Object.entries(declared?.outputs ?? {}).map(([key, output]) => ({
      node: node.id,
      key,
      type: output.type,
      label: output.label,
      optional: output.optional,
    }));
  });
}

/** The block ids still missing their Service or their Action: the document cannot be built until these are filled. */
export function incompleteNodes(draft: Draft): string[] {
  return nodesOf(draft)
    .filter((node) => node.type === null)
    .map((node) => node.id);
}

function toDocumentNode(node: DraftNode, type: string): DocumentNode {
  // An empty text is a parameter left out: the Service's default applies, or the save check says it is required
  const params = Object.fromEntries(
    Object.entries(node.params).filter(([, value]) => value !== ''),
  );
  return { id: node.id, type, params };
}

/** The document to save, or the blocks that are not finished. */
export function toDocument(
  draft: Draft,
): { ok: true; document: WorkflowDocument } | { ok: false; incomplete: string[] } {
  const incomplete = incompleteNodes(draft);
  if (incomplete.length > 0) return { ok: false, incomplete };
  const build = (nodes: DraftNode[]): DocumentNode[] =>
    nodes.map((node) => toDocumentNode(node, node.type ?? ''));
  const { condition } = draft;
  if (condition && !condition.left) return { ok: false, incomplete: ['condition'] };
  return {
    ok: true,
    document: {
      version: 1,
      trigger: toDocumentNode(draft.trigger, draft.trigger.type ?? ''),
      steps: build(draft.steps),
      condition:
        condition && condition.left
          ? {
              left: condition.left,
              operator: condition.operator,
              right: condition.right,
              then: build(condition.then),
              else: build(condition.else),
            }
          : null,
    },
  };
}

function toDraftNode(node: DocumentNode): DraftNode {
  return {
    id: node.id,
    service: node.type.split('.')[0] ?? null,
    type: node.type,
    params: node.params,
  };
}

/** Opens a stored workflow in the builder. The next block number follows the highest one in use. */
export function fromDocument(name: string, document: WorkflowDocument): Draft {
  const { condition } = document;
  const draft: Draft = {
    name,
    trigger: toDraftNode(document.trigger),
    steps: document.steps.map(toDraftNode),
    condition: condition && {
      left: condition.left,
      operator: condition.operator,
      right: condition.right,
      then: condition.then.map(toDraftNode),
      else: condition.else.map(toDraftNode),
    },
    nextNumber: 2,
  };
  const used = nodesOf(draft).map((node) => Number(/^node_(\d+)$/.exec(node.id)?.[1] ?? 0));
  return { ...draft, nextNumber: Math.max(1, ...used) + 1 };
}

/** What a save error of the server points at: a block (and maybe one of its parameters), the condition, or the whole document. */
export type FieldTarget =
  { node: string; param?: string } | { node: 'condition' } | { node: 'document' };

/**
 * Reads a place of the server's `fields` (`steps.0.params.message`, `condition.then.1.type`, `condition.left`) as the block it
 * belongs to, so the builder shows the error on that block. The place is a path in the document sent, so the draft that was
 * saved is the one to read it against.
 */
export function targetOfField(draft: Draft, field: string): FieldTarget {
  const [head, ...rest] = field.split('.');
  const inBlock = (node: DraftNode | undefined, tail: string[]): FieldTarget => {
    if (!node) return { node: 'document' };
    return tail[0] === 'params' && tail[1] ? { node: node.id, param: tail[1] } : { node: node.id };
  };
  if (head === 'trigger') return inBlock(draft.trigger, rest);
  if (head === 'steps') return inBlock(draft.steps[Number(rest[0])], rest.slice(1));
  if (head === 'condition') {
    const [branch, index, ...tail] = rest;
    // A place naming a branch but no block (`condition.then`) is about the condition as a whole
    if ((branch === 'then' || branch === 'else') && draft.condition && index !== undefined) {
      return inBlock(draft.condition[branch][Number(index)], tail);
    }
    return draft.condition ? { node: 'condition' } : { node: 'document' };
  }
  return { node: 'document' };
}
