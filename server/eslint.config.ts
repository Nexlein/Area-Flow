// ESLint configuration of the server, with type-aware rules.
import js from '@eslint/js';
import type { Linter } from 'eslint';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

// Dependency direction (ADR 0005). Only the entry point imports the list of Services and passes the registry on,
// so no other file depends on a Service.
const onlyEntryImportsServices: Linter.Config = {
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

// A Service reaches outside its own folder for the contract only: not another Service, the database or the config.
const serviceStaysInItsFolder: Linter.Config = {
  files: ['src/services/*/*.ts'],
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
        ],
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
