// ESLint configuration of the client: the server's type-aware rules, plus Solid's reactivity rules.
import js from '@eslint/js';
import solid from 'eslint-plugin-solid/configs/typescript';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  // Build output and the Android project that `cap add android` generates
  globalIgnores(['dist', 'build', 'android']),
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  solid,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
);
