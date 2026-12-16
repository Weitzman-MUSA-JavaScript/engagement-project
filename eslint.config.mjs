import js from '@eslint/js';
import vue from 'eslint-plugin-vue';
import globals from 'globals';
import stylistic from '@stylistic/eslint-plugin';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  { ignores: ['dist/**', 'emulator-data/**'] },
  ...vue.configs['flat/essential'],
  stylistic.configs.customize({
    indent: 2,
    quotes: 'single',
    semi: true,
    jsx: false,
  }),
  {
    files: ['**/*.{js,mjs,cjs,vue}'],
    plugins: { js, '@stylistic': stylistic },
    extends: ['js/recommended'],
    ignores: ['examples/**/*.js', 'dist/**'],
    languageOptions: {
      globals: {
        L: 'readonly',
        bb: 'readonly',
        d3: 'readonly',
        ...globals.browser,
      },
    },
    rules: {
      'no-unused-vars': ['off'],
      '@stylistic/arrow-parens': ['error', 'always'],
      '@stylistic/brace-style': ['error', '1tbs', { 'allowSingleLine': true }],
      '@stylistic/max-len': ['off'],
      '@stylistic/max-statements-per-line': ['off'],
      '@stylistic/operator-linebreak': ['error', 'after', { 'overrides': { '?': 'ignore', ':': 'ignore' } }],
      '@stylistic/quote-props': ['error', 'consistent'],
      '@stylistic/quotes': ['error', 'single', { 'avoidEscape': true, 'allowTemplateLiterals': 'always' }],
    },
  },
]);
