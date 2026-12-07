// ESLint configuration of the server, with type-aware rules.
import js from '@eslint/js';
import type { Linter } from 'eslint';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

// Dependency direction (ADR 0005): the engine never knows a Service, a Service knows only the contract.
const engineBoundary: Linter.Config = {
  files: ['src/engine/**/*.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['**/services', '**/services/**', '**/api', '**/api/**'],
            message: 'The engine depends on the contract only, never on a Service or a route.',
          },
        ],
      },
    ],
  },
};

const serviceBoundary: Linter.Config = {
  files: ['src/services/*/**/*.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['**/engine/**', '!**/engine/contract.ts', '**/api', '**/api/**'],
            message: 'A Service imports only engine/contract.ts.',
          },
        ],
      },
    ],
  },
};

export default defineConfig(
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  engineBoundary,
  serviceBoundary,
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
