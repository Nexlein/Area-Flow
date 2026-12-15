// Tests of the dependency rules of ADR 0005: ESLint refuses each forbidden import, every Service is a flat folder, and
// each engine folder is used through its index.ts.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { importBoundaries, serviceStaysInItsFolder } from '../eslint.config.ts';

const serverDir = join(import.meta.dirname, '..');

// Only the boundary rules, without type information, so a file that does not exist can be linted
const eslint = new ESLint({
  cwd: serverDir,
  overrideConfigFile: true,
  overrideConfig: [
    { files: ['**/*.ts'], languageOptions: { parser: tseslint.parser } },
    ...importBoundaries,
    serviceStaysInItsFolder,
  ],
});

async function errorsIn(file: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: join(serverDir, file) });
  return (result?.messages ?? []).map((message) => message.ruleId ?? message.message);
}

test('a Service may import its own files and the contract', async () => {
  const code = [
    "import type { Value } from '../../engine/contract/index.ts';",
    "import { helper } from './helper.ts';",
    "import { createHash } from 'node:crypto';",
  ].join('\n');
  assert.deepEqual(await errorsIn('src/services/probe/node.ts', code), []);
});

test('a Service may not import another Service, the server, a database client or the environment', async () => {
  for (const code of [
    "import { other } from '../other/node.ts';",
    "import { services } from '../index.ts';",
    "import { createRegistry } from '../../engine/contract/registry.ts';",
    "import { executeRun } from '../../engine/run/index.ts';",
    "import { loadConfig } from '../../config.ts';",
    "import { HttpError } from '../../api/errors.ts';",
    "import pg from 'pg';",
    "import { PrismaClient } from '@prisma/client';",
    'export const key = process.env.SECRET;',
  ]) {
    assert.equal((await errorsIn('src/services/probe/node.ts', code)).length, 1, code);
  }
});

test('only src/server.ts imports the Services', async () => {
  const code = "import { services } from '../services/index.ts';";
  assert.equal((await errorsIn('src/engine/run/executor.ts', code)).length, 1);
  assert.equal((await errorsIn('src/api/workflows.ts', code)).length, 1);
  assert.deepEqual(
    await errorsIn('src/server.ts', "import { services } from './services/index.ts';"),
    [],
  );
});

test('every Service is a folder of files, with no subfolder', () => {
  const servicesDir = join(serverDir, 'src', 'services');
  for (const entry of readdirSync(servicesDir, { withFileTypes: true })) {
    if (entry.name === 'index.ts') continue;
    assert.ok(entry.isDirectory(), `src/services/${entry.name} must be a folder`);
    for (const inner of readdirSync(join(servicesDir, entry.name), { withFileTypes: true })) {
      assert.ok(inner.isFile(), `src/services/${entry.name}/${inner.name} must be a file`);
    }
  }
});

test('an engine folder is imported through its index.ts only, from outside or from a neighbour', async () => {
  for (const [file, code] of [
    ['src/api/about.ts', "import { createRegistry } from '../engine/contract/registry.ts';"],
    ['src/server.ts', "import { createEngine } from './engine/hooks/hooks.ts';"],
    ['src/engine/hooks/hooks.ts', "import { executeRun } from '../run/executor.ts';"],
  ]) {
    assert.equal((await errorsIn(file!, code!)).length, 1, `${file}: ${code}`);
  }
  for (const [file, code] of [
    ['src/api/about.ts', "import { createRegistry } from '../engine/contract/index.ts';"],
    ['src/server.ts', "import { createEngine } from './engine/hooks/index.ts';"],
    ['src/engine/hooks/hooks.ts', "import { executeRun } from '../run/index.ts';"],
    // Inside its own folder, a file imports its neighbours directly
    ['src/engine/run/executor.ts', "import { withDeadline } from './context.ts';"],
  ]) {
    assert.deepEqual(await errorsIn(file!, code!), [], `${file}: ${code}`);
  }
});
