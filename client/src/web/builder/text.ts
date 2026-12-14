// Words of the builder: a Service's texts in the current language, and the sentence for each code of a save error.
import { isKnownCode, toRequestError } from '../../shared/api/errors.ts';
import type { Locale, MessageKey, Translate } from '../../shared/i18n/i18n.tsx';
import type { Text } from './model.ts';

/** A text the server gives in both languages (about.json), in the current one. */
export function localized(text: Text, locale: Locale): string {
  return text[locale];
}

/** The codes of a save error the builder has a sentence for (workflow-model.md, "Workflow API and save check"). */
const SAVE_CODES = [
  'name_required',
  'right_required',
  'trigger_required',
  'unknown_node_type',
  'wrong_node_kind',
  'param_required',
  'unknown_param',
  'invalid_param_type',
  'invalid_choice',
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
] as const;
type SaveCode = (typeof SAVE_CODES)[number];

function isSaveCode(code: string): code is SaveCode {
  return (SAVE_CODES as readonly string[]).includes(code);
}

/** What a code of a save error says, in the current language; a code from a node's own check gets the general sentence. */
export function saveMessage(t: Translate, code: string): string {
  return t(
    isSaveCode(code) ? (`builder.error.${code}` satisfies MessageKey) : 'builder.error.unknown',
  );
}

/** What a failed call says, as every other screen words it: one sentence per error code of the server. */
export function failureMessage(t: Translate, failure: unknown): string {
  const { code } = toRequestError(failure);
  return t(isKnownCode(code) ? (`error.${code}` satisfies MessageKey) : 'error.UNKNOWN');
}
