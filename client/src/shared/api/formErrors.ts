// Turns a failed server call into the errors a Form shows: each broken rule next to its field, anything else above the form.
import type { PlainMessageKey as MessageKey, Translate } from '../i18n/i18n.tsx';
import { isKnownCode, toRequestError } from './errors.ts';

/** An error a form shows: declared here, with the logic that makes it, so the form component depends on this file and not the reverse. */
export interface FormError {
  /** `name` of the field the error belongs to, unique within its form; leave it out for an error about the whole form. */
  field?: string;
  /** What is wrong and how to fix it, in the current language. */
  message: string;
}

export interface FormErrorTexts {
  /** The screen's own error codes, e.g. `INVALID_CREDENTIALS`: shown above the form. */
  codes?: Readonly<Record<string, MessageKey>>;
  /** Per field `name`, per rule the server reports (`format`, `minLength`, `required`…): shown on that field. */
  fields?: Readonly<Record<string, Readonly<Record<string, MessageKey>>>>;
  /** For a field's rule with no text of its own. */
  fieldFallback: MessageKey;
}

/**
 * Call it at render time with the error kept in a signal, not once at submit: the texts then follow a language switch.
 * `undefined` (no failure yet) gives no errors.
 */
export function toFormErrors(failure: unknown, t: Translate, texts: FormErrorTexts): FormError[] {
  if (failure === undefined) return [];
  const error = toRequestError(failure);
  const fields = Object.entries(error.fields).filter(([field]) => texts.fields?.[field]);

  if (error.code === 'VALIDATION_FAILED' && fields.length > 0) {
    return fields.map(([field, rule]) => ({
      field,
      message: t(texts.fields?.[field]?.[rule] ?? texts.fieldFallback),
    }));
  }
  const own = texts.codes?.[error.code];
  if (own) return [{ message: t(own) }];
  // A code the client has no text for still gets a sentence, never a raw code
  return [{ message: t(isKnownCode(error.code) ? `error.${error.code}` : 'error.UNKNOWN') }];
}
