// ESLint configuration of the client: the server's type-aware rules, plus Solid's reactivity rules and accessibility rules on JSX.
import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import solid from 'eslint-plugin-solid/configs/typescript';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  // Build output and the Android project that `cap add android` generates
  globalIgnores(['dist', 'build', 'android', 'src/shared/api/schema.d.ts']),
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  solid,
  jsxA11y.configs.strict,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    // Solid writes a label's target as `for`, where React writes `htmlFor`
    settings: { 'jsx-a11y-x': { attributes: { for: ['for'] } } },
  },
);
