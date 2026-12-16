// Turns the server's refusal of a workflow into errors on the blocks they concern, and each rule it names into a sentence.
// The codes are the ones of docs/architecture/workflow-model.md (Workflow API and save check); `incomplete` is the builder's own.
import type { PlainMessageKey } from '../../shared/i18n/i18n.tsx';
import type { BlockError } from './BuilderContext.ts';
import { targetOfField, type Draft } from './model.ts';

export const SAVE_CODES = [
  'unknown_node_type',
  'wrong_node_kind',
  'param_required',
  'unknown_param',
  'invalid_param_type',
  'invalid_choice',
  'invalid_text',
  'invalid_topic',
  'key_path_malformed',
  'key_path_unclosed',
  'key_path_in_trigger',
  'unknown_node',
  'node_not_earlier',
  'unknown_key',
  'key_type_mismatch',
  'operator_not_for_type',
  'right_type_mismatch',
  'empty_condition',
  'no_reaction',
  'duplicate_node_id',
  'invalid_node_id',
  'incomplete',
] as const;
export type SaveCode = (typeof SAVE_CODES)[number];

/** The text of a rule; a code the client does not know (a Service's own `validate` adds some) gets the general sentence. */
export function saveErrorKey(code: string): PlainMessageKey {
  return (SAVE_CODES as readonly string[]).includes(code)
    ? (`builder.error.${code as SaveCode}` as const)
    : 'builder.error.unknown';
}

/** Groups the places of a refusal (`steps.0.params.message`) by the block they belong to; `draft` is the one that was sent. */
export function errorsByBlock(
  draft: Draft,
  fields: Readonly<Record<string, string>>,
): Map<string, BlockError[]> {
  const byBlock = new Map<string, BlockError[]>();
  for (const [field, code] of Object.entries(fields)) {
    const target = targetOfField(draft, field);
    const error: BlockError =
      'param' in target && target.param ? { param: target.param, code } : { code };
    byBlock.set(target.node, [...(byBlock.get(target.node) ?? []), error]);
  }
  return byBlock;
}

/** The blocks the user has not finished, as the errors of an attempt to save: nothing is sent to the server. */
export function incompleteErrors(ids: readonly string[]): Map<string, BlockError[]> {
  return new Map(ids.map((id) => [id, [{ code: 'incomplete' }]]));
}
