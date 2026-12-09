// Generates the client's API types from the server's OpenAPI file; `--check` fails when the committed types are out of date.
// Usage: node scripts/api-types.ts [--check] (npm run api:types, npm run api:check). `check` runs it, so a contract change cannot merge unnoticed.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import openapiTS, { astToString } from 'openapi-typescript';

const SPEC = new URL('../../server/openapi.json', import.meta.url);
const TYPES = new URL('../src/shared/api/schema.d.ts', import.meta.url);

const HEADER = `// Types of the server's API, generated from server/openapi.json by scripts/api-types.ts: never edit by hand.\n`;

const generated = HEADER + astToString(await openapiTS(SPEC));

if (process.argv.includes('--check')) {
  const committed = readFileSync(TYPES, 'utf8');
  if (committed !== generated) {
    console.error(
      `${fileURLToPath(TYPES)} does not match server/openapi.json.\nThe server's contract changed: run "npm run api:types -w client", then fix the screens that no longer compile.`,
    );
    process.exit(1);
  }
} else {
  writeFileSync(TYPES, generated);
}
