// The stored shape of a workflow, as one TypeBox schema: the route schemas validate requests with it, the OpenAPI
// publishes it, and the TypeScript types derive from it. Rules: docs/architecture/workflow-model.md.
// The shape holds the subject's bounds: a trigger, a linear chain, then at most one two-branch condition, nothing after.
import { Type, type Static } from 'typebox';
import { NAME } from '../contract/index.ts';

/** NAME without its anchors, to build longer patterns. */
const NAME_BODY = NAME.source.slice(1, -1);

const Name = Type.String({ pattern: NAME.source });

/** A parameter value: a constant, or text holding key paths (`"Mail from {{ trigger.from }}"`). */
// One `type` list, not a union of schemas: the validator coerces a value to the first schema of a union that accepts
// it, so a number would become text; with a list, a value of one of the types is left as it is.
const ParamValue = Type.Unsafe<string | number | boolean>({
  type: ['string', 'number', 'boolean'],
});

/** One placed node. */
export const NodeInstance = Type.Object(
  {
    /** `trigger` for the trigger; otherwise `node_<n>`, unique in the workflow and kept when the node moves. */
    id: Name,
    /** A registered node type id, `<service id>.<name>`. */
    type: Type.String({ pattern: `^${NAME_BODY}\\.${NAME_BODY}$` }),
    params: Type.Record(Type.String(), ParamValue),
  },
  { additionalProperties: false },
);
export type NodeInstance = Static<typeof NodeInstance>;

export const OPERATORS = ['equals', 'not_equals', 'contains', 'greater_than', 'less_than'] as const;
export type Operator = (typeof OPERATORS)[number];

/** A published key of an earlier node. */
export const KeyRef = Type.Object({ node: Name, key: Name }, { additionalProperties: false });
export type KeyRef = Static<typeof KeyRef>;

/** Built into the engine, not a node type: it compares a published value with a constant. */
export const Condition = Type.Object(
  {
    left: KeyRef,
    // Type.Enum keeps the literal types; a Union of a mapped array would type the operator as never
    operator: Type.Enum(OPERATORS),
    right: ParamValue,
    then: Type.Array(NodeInstance),
    else: Type.Array(NodeInstance),
  },
  { additionalProperties: false },
);
export type Condition = Static<typeof Condition>;

export const Workflow = Type.Object(
  {
    /** Bumped when this shape changes, so stored workflows can be migrated. */
    version: Type.Literal(1),
    trigger: NodeInstance,
    /** Reactions run in order; no maximum. */
    steps: Type.Array(NodeInstance),
    condition: Type.Union([Condition, Type.Null()]),
  },
  { $id: 'Workflow', additionalProperties: false },
);
export type Workflow = Static<typeof Workflow>;

/** A text parameter cut into plain text and key paths, in order. */
export type TemplatePart = { text: string } | { ref: KeyRef };

/** `code` goes in the save error's `fields` (#127): clients translate it. */
export type ParsedTemplate =
  | { ok: true; parts: TemplatePart[] }
  | { ok: false; code: 'key_path_unclosed' | 'key_path_malformed' };

const REF = new RegExp(`^(${NAME_BODY})\\.(${NAME_BODY})$`);

/** Reads the key paths of a text parameter; every `{{` opens one (workflow-model.md, "Key path syntax"). */
export function parseTemplate(text: string): ParsedTemplate {
  const parts: TemplatePart[] = [];
  let rest = text;
  for (let open = rest.indexOf('{{'); open !== -1; open = rest.indexOf('{{')) {
    const close = rest.indexOf('}}', open + 2);
    if (close === -1) return { ok: false, code: 'key_path_unclosed' };
    const match = REF.exec(rest.slice(open + 2, close).trim());
    if (!match) return { ok: false, code: 'key_path_malformed' };
    if (open > 0) parts.push({ text: rest.slice(0, open) });
    parts.push({ ref: { node: match[1] ?? '', key: match[2] ?? '' } });
    rest = rest.slice(close + 2);
  }
  if (rest !== '') parts.push({ text: rest });
  return { ok: true, parts };
}
