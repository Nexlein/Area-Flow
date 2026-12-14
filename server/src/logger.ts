// The server's logger: every line is scrubbed of tokens, passwords and keys before it is written (SYS-SECRETS).
import type { PinoLoggerOptions } from 'fastify/types/logger.js';

const REDACTED = '[redacted]';

/** A name that holds a secret, whatever its case or separators: password, refresh_token, clientSecret, X-Api-Key… */
const SECRET_NAME = /token|secret|passw|api[-_]?key|cookie|authorization|code[-_]?verifier/i;
/** Names that hold a secret only as an OAuth query or form value (?code=…&state=…): elsewhere a code is an error code. */
const OAUTH_PARAM = /^(code|state)$/i;

const keepIfSecret =
  (redact: (name: string) => string) =>
  (match: string, name: string): string =>
    SECRET_NAME.test(name) ? redact(name) : match;

// Applied to the finished JSON line, so a secret is caught at any depth, in any message, URL or error stack, and in
// lines whose shape nobody planned (a Service's ctx.log, an error a library wrote). Each rule names what it catches.
// The line holds untrusted input (the request URL is logged before auth), so every rule runs in linear time: names
// and URL parts are bounded, alternatives never overlap, and no unbounded run is followed by a search
// (a timing test in logger.test.ts guards it).
type Rule = [RegExp, string | ((match: string, ...groups: string[]) => string)];
const RULES: Rule[] = [
  // A JSON field named like a secret: "password":"…", "refresh_token":"…", headers included
  [/"([^"\\]{1,64})":"(?:[^"\\]|\\.)*"/g, keepIfSecret((name) => `"${name}":"${REDACTED}"`)],
  // The same, as JSON escaped inside a string: a message quoting a provider's answer, {\"access_token\":\"…\"}
  [
    /\\"([^"\\]{1,64})\\":\\"(?:[^"\\]|\\\\|\\[^"\\])*\\"/g,
    keepIfSecret((name) => String.raw`\"${name}\":\"${REDACTED}\"`),
  ],
  // A bearer or basic credential written in text: 8 characters at least, one of them not a lowercase letter,
  // so "Basic auth not supported" stays readable
  [
    /\b((?i:bearer|basic))\s+(?=[\w.~+/=-]{8})(?=[\w.~+/=-]*[\dA-Z.~+/=_-])[\w.~+/=-]+/g,
    `$1 ${REDACTED}`,
  ],
  // The user and password of a URL: postgres://area:secret@db, smtps://user:pass@relay
  [/(?<![a-z\d+.-])([a-z][a-z\d+.-]{0,31}:\/\/)[^\s/@"]{1,512}@/gi, `$1${REDACTED}@`],
  // A query or form value named like a secret: token=…, client_secret=…, code_verifier=…; code and state only
  // after ? or &, as in an OAuth callback, so "code=1" in a sentence stays
  [
    /(?<![\w-])([\w-]{1,64})=[^&\s"\\]+/g,
    (match, name, offset, line) => {
      const after = String(line)[Number(offset) - 1];
      const oauth = OAUTH_PARAM.test(name) && (after === '?' || after === '&');
      return oauth || SECRET_NAME.test(name) ? `${name}=${REDACTED}` : match;
    },
  ],
];

export function scrubLogLine(line: string): string {
  return RULES.reduce(
    (text, [pattern, replacement]) =>
      // One call per type, so TypeScript picks the matching overload of replace
      typeof replacement === 'string'
        ? text.replace(pattern, replacement)
        : text.replace(pattern, replacement),
    line,
  );
}

/** Fastify's logger options: pino writes each line through scrubLogLine to `destination`. */
export function loggerOptions(
  destination: { write(line: string): unknown } = process.stdout,
): PinoLoggerOptions & { stream: { write(line: string): void } } {
  return {
    level: 'info',
    stream: {
      write: (line) => {
        destination.write(scrubLogLine(line));
      },
    },
  };
}
