// Replaces the key paths of a node's parameters with the values earlier nodes published: data in, data out, never code.
// Rules: docs/architecture/workflow-model.md ("Key path syntax", "Where key paths may appear", missing values).
import type { Params, Value } from '../contract/index.ts';
import { parseTemplate, type KeyRef } from './format.ts';

/** What the nodes of a run published so far, by node id (`trigger`, `node_2`…). */
export type Values = ReadonlyMap<string, Readonly<Record<string, Value>>>;

export type Substituted =
  | { ok: true; params: Record<string, Value> }
  | { ok: false; code: 'missing_value'; ref: KeyRef }
  | { ok: false; code: 'key_path_unclosed' | 'key_path_malformed'; param: string };

/** The value a key path names, or undefined: own keys only, so `{{ trigger.constructor }}` is never found. */
export function lookup(values: Values, ref: KeyRef): Value | undefined {
  const outputs = values.get(ref.node);
  return outputs && Object.hasOwn(outputs, ref.key) ? outputs[ref.key] : undefined;
}

/**
 * Builds the parameters a node receives from its stored ones. A declared parameter left out gets its default. A text
 * parameter gets its text with each key path replaced; a number or yes/no parameter holding a key path gets the value
 * itself. Each value is inserted once and never read again, so a value holding `{{ }}` or code stays text.
 */
export function substitute(
  stored: Readonly<Record<string, Value>>,
  specs: Params,
  values: Values,
): Substituted {
  const params: Record<string, Value> = {};

  for (const [name, spec] of Object.entries(specs)) {
    const raw = Object.hasOwn(stored, name) ? stored[name] : spec.default;
    if (raw === undefined) continue;
    if (typeof raw !== 'string') {
      params[name] = raw;
      continue;
    }

    const parsed = parseTemplate(raw);
    if (!parsed.ok) return { ok: false, code: parsed.code, param: name };

    const texts: string[] = [];
    let only: Value | undefined;
    for (const part of parsed.parts) {
      if ('text' in part) {
        texts.push(part.text);
        continue;
      }
      const value = lookup(values, part.ref);
      if (value === undefined) return { ok: false, code: 'missing_value', ref: part.ref };
      only = value;
      texts.push(String(value));
    }
    // Save allows a number or yes/no parameter only a constant or exactly one key path of its type
    params[name] =
      spec.type !== 'string' && parsed.parts.length === 1 && only !== undefined
        ? only
        : texts.join('');
  }

  return { ok: true, params };
}
