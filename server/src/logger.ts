// The server's logger: every line is scrubbed of tokens, passwords and keys before it is written (SYS-SECRETS).
import type { PinoLoggerOptions } from 'fastify/types/logger.js';

const REDACTED = '[redacted]';

// Applied to the finished JSON line, so a secret is caught at any depth, in any message, URL or error stack, and in
// lines whose shape nobody planned (a Service's ctx.log, an error a library wrote). Each rule names what it catches.
const RULES: [RegExp, string][] = [
  // A JSON field named like a secret: "password":"…", "accessToken":"…", headers included
  [
    /"(password|passwordHash|token|tokenHash|accessToken|refreshToken|secret|clientSecret|apiKey|authorization|cookie)":"(?:[^"\\]|\\.)*"/gi,
    `"$1":"${REDACTED}"`,
  ],
  // A bearer or basic credential written in text
  [/\b(Bearer|Basic)\s+[\w.~+/=-]+/g, `$1 ${REDACTED}`],
  // The user and password of a URL: postgres://area:secret@db, smtps://user:pass@relay
  [/\b([a-z][a-z\d+.-]*:\/\/)[^\s/@"]+@/gi, `$1${REDACTED}@`],
  // A query or form value named like a secret: ?code=…&state=… of an OAuth callback, token=…, password=…
  [
    /\b(code|state|token|access_token|refresh_token|password|secret|client_secret|api_key|apikey)=[^&\s"\\]+/gi,
    `$1=${REDACTED}`,
  ],
];

export function scrubLogLine(line: string): string {
  return RULES.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), line);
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
