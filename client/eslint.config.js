import globals from 'globals';
import react from 'eslint-plugin-react';
import js from '@eslint/js';
export default [{ ignores: ['dist/**', 'test-results/**'] }, {
  files: ['**/*.{js,jsx}'], plugins: { react },
  languageOptions: { globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } },
  rules: { ...js.configs.recommended.rules, 'react/jsx-uses-vars': 'error', 'react/jsx-no-undef': 'error',
    'no-empty': ['error', { allowEmptyCatch: true }] }
}];
