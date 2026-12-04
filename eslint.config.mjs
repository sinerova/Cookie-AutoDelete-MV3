import eslintReact from '@eslint-react/eslint-plugin';
import eslintJs from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores([
    'builds/',
    'coverage/',
    'dist/',
    'extension/',
    'node_modules/',
  ]),
  {
    files: ['**/*.{js,cjs,mjs,ts,tsx}'],
    extends: [eslintJs.configs.recommended, tseslint.configs.recommended],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      'no-console': 'warn',
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [
      eslintReact.configs['recommended-typescript'],
      reactHooks.configs.flat.recommended,
    ],
    languageOptions: {
      globals: { ...globals.browser, ...globals.webextensions },
    },
  },
  {
    // The background has no DOM (service worker / event page) and must not
    // pull in the UI. tools/build.mjs also fails the build on UI imports.
    files: [
      'src/background.ts',
      'src/browser-shim.ts',
      'src/redux/**/*.ts',
      'src/services/**/*.ts',
      'src/typings/**/*.ts',
    ],
    rules: {
      'no-restricted-globals': [
        'error',
        ...[
          'window',
          'document',
          'localStorage',
          'sessionStorage',
          'Image',
        ].map((name) => ({
          name,
          message:
            'There is no DOM in the background. Use browser.scripting.executeScript for page-side work.',
        })),
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react-*',
                '**/ui/**',
                '@fortawesome/*',
                'bootstrap*',
              ],
              message: 'The background bundle must not import UI code.',
            },
          ],
        },
      ],
    },
  },
  {
    // A listener added after the script's first turn does not wake a suspended
    // background. Register it at the top level, wrapped in gated().
    files: ['src/background.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            ':matches(FunctionDeclaration, FunctionExpression, ArrowFunctionExpression)[async=true] CallExpression[callee.property.name="addListener"]',
          message:
            'Do not register browser listeners inside an async function: register them synchronously at the top level of background.ts.',
        },
      ],
    },
  },
  {
    files: ['__tests__/**/*.{js,ts}', 'jest.config.js'],
    languageOptions: {
      globals: { ...globals.node, ...globals.jest },
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  {
    files: ['tools/**/*.mjs', 'eslint.config.mjs'],
    languageOptions: { globals: globals.node },
    rules: { 'no-console': 'off' },
  },
  prettier,
);
