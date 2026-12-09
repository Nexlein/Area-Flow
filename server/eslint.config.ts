// ESLint configuration of the server, with type-aware rules.
import js from '@eslint/js';
import type { Linter } from 'eslint';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

// Dependency direction (ADR 0005), exported for test/boundaries.test.ts. Only the entry point imports the list of
// Services and passes the registry on, so no other file depends on a Service.
export const onlyEntryImportsServices: Linter.Config = {
  files: ['src/**/*.ts'],
  ignores: ['src/server.ts', 'src/services/**'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['**/services', '**/services/**'],
            message:
              'Only src/server.ts imports the Services; receive the Registry as a parameter.',
          },
        ],
      },
    ],
  },
};

// A Service is a flat folder (test/boundaries.test.ts checks it). It imports its own files and the contract only:
// not another Service, the server's files, a database client or the environment.
export const serviceStaysInItsFolder: Linter.Config = {
  files: ['src/services/**/*.ts'],
  ignores: ['src/services/index.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            // Any path leaving the folder, except the contract
            regex: /^\.\.\/(?!\.\.\/engine\/contract\.ts$)/.source,
            message: 'A Service imports only its own files and ../../engine/contract.ts.',
          },
          {
            group: ['pg', 'pg/*', '@prisma/*', '**/generated/prisma', '**/generated/prisma/**'],
            message:
              'A Service never reads the database: it gets its parameters and returns values.',
          },
        ],
      },
    ],
    'no-restricted-properties': [
      'error',
      {
        object: 'process',
        property: 'env',
        message: 'A Service reads no environment: secrets and settings stay in src/config.ts.',
      },
    ],
  },
};

export default defineConfig(
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  onlyEntryImportsServices,
  serviceStaysInItsFolder,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // The test runner awaits node:test's promises itself
      '@typescript-eslint/no-floating-promises': [
        'error',
        {
          allowForKnownSafeCalls: [
            { from: 'package', package: 'node:test', name: ['test', 'it', 'describe', 'suite'] },
          ],
        },
      ],
    },
  },
);
