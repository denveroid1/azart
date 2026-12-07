// ESLint: flat config. TypeScript — через typescript-eslint, хуки — react-hooks.
// Deno-файлы (supabase/functions) не линтим: у них свои globals, там deno lint.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', '.wrangler', 'supabase/functions/**'] },
  {
    // prebuild-скрипты выполняются в Node: process / console / URL — globals, а не undefined.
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
      // Аргументы/переменные с _ — намеренно неиспользуемые: сигнатура
      // fake-клиента и createElement в тестах должны совпадать с реальной.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
);
