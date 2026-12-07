// ESLint configuration of the server: JavaScript's recommended rules plus typescript-eslint's type-aware ones.
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(js.configs.recommended, tseslint.configs.recommendedTypeChecked, {
  // Type-aware rules (a forgotten await, a promise passed where a callback is expected) need the TypeScript project
  languageOptions: {
    parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
  },
  rules: {
    // node:test's test() returns a promise the runner awaits itself; any other floating promise stays an error
    '@typescript-eslint/no-floating-promises': [
      'error',
      {
        allowForKnownSafeCalls: [
          { from: 'package', package: 'node:test', name: ['test', 'it', 'describe', 'suite'] },
        ],
      },
    ],
  },
});
