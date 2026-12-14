// ESLint flat config. TypeScript is handled by typescript-eslint; hooks by react-hooks.
// Deno files (supabase/functions) are not linted here: they have their own globals and use deno lint.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', '.wrangler', 'supabase/functions/**'] },
  {
    // prebuild scripts run in Node: process / console / URL are globals, not undefined.
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly', URL: 'readonly' } },
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Arguments/variables prefixed with _ are intentionally unused: the signature
      // of the fake client and createElement in tests must match the real API.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // UI text lives in src/shared/i18n/i18n.ts (RU and EN). Russian text written directly in JSX would
      // show up in the English interface too (this is how the unit "см" slipped through).
      'no-restricted-syntax': [
        'error',
        {
          selector: 'JSXText[value=/[А-Яа-яЁё]/]',
          message:
            'Hardcoded Russian text in JSX: add a key to src/shared/i18n/i18n.ts and use t.<key>.',
        },
      ],
    },
  },
);
