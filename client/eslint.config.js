// ESLint 9 flat config del cliente (FRONTEND_STANDARD): recommended + hooks + sonarjs como advertencias.
import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import sonarjs from 'eslint-plugin-sonarjs';
import prettier from 'eslint-config-prettier';

const asWarnings = (rules) =>
  Object.fromEntries(Object.entries(rules).map(([rule, level]) => [rule, level === 'off' || level === 0 ? 'off' : 'warn']));

export default [
  { ignores: ['dist/', 'node_modules/'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } }
    },
    settings: { react: { version: 'detect' } },
    plugins: { react, 'react-hooks': reactHooks, 'react-refresh': reactRefresh, sonarjs },
    rules: {
      'react/jsx-uses-vars': 'error',
      'react/jsx-uses-react': 'off',
      ...reactHooks.configs.recommended.rules,
      ...asWarnings(sonarjs.configs.recommended.rules),
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]', argsIgnorePattern: '^_', ignoreRestSiblings: true }]
    }
  },
  // Los contextos exportan el Provider y el Context: es su forma normal.
  { files: ['src/contexts/**'], rules: { 'react-refresh/only-export-components': 'off' } },
  { files: ['vite.config.js', 'eslint.config.js'], languageOptions: { globals: { ...globals.node } } },
  // Tests: los helpers exportan funciones junto a componentes (no hay recarga en caliente ahí).
  { files: ['test/**'], rules: { 'react-refresh/only-export-components': 'off' } },
  prettier
];
