// Key path substitution: `{{ trigger.time }}` or `{{ node_1.line }}` is replaced by data, never evaluated.
import type { Values } from './nodes.ts';

const ANY = /\{\{(.*?)\}\}/g;
const STRICT = /^\s*(trigger|node_[1-9][0-9]*)\.([a-z][a-z0-9_]*)\s*$/;

export type KeyPath = { raw: string; node: string; key: string };

// Every `{{ ... }}` in a text: the well-formed ones, and the raw text of the others.
export function parseKeyPaths(text: string): { paths: KeyPath[]; malformed: string[] } {
  const paths: KeyPath[] = [];
  const malformed: string[] = [];
  for (const [raw, inner = ''] of text.matchAll(ANY)) {
    const match = STRICT.exec(inner);
    if (match?.[1] && match[2]) paths.push({ raw, node: match[1], key: match[2] });
    else malformed.push(raw);
  }
  return { paths, malformed };
}

// One pass, so a substituted value that itself contains `{{ ... }}` is never expanded. A missing value becomes "".
export function render(text: string, scope: Record<string, Values>): string {
  return text.replace(ANY, (raw, inner: string) => {
    const match = STRICT.exec(inner);
    if (!match?.[1] || !match[2]) return raw;
    const values = scope[match[1]];
    return values && Object.hasOwn(values, match[2]) ? (values[match[2]] ?? '') : '';
  });
}
