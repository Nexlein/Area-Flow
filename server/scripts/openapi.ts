// Writes server/openapi.json from the route schemas: npm run openapi -w server.
import { writeFileSync } from 'node:fs';
import { buildApp } from '../src/app.ts';
import { createRegistry } from '../src/engine/contract/index.ts';

export const OPENAPI_FILE = new URL('../openapi.json', import.meta.url);

if (import.meta.main) {
  const app = await buildApp({ registry: createRegistry([]) });
  await app.ready();
  writeFileSync(OPENAPI_FILE, `${JSON.stringify(app.swagger(), null, 2)}\n`);
  await app.close();
  console.log('Wrote server/openapi.json');
}
