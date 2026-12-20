const globals = require('globals');
module.exports = [{ languageOptions: { globals: globals.node, sourceType: 'commonjs' },
  rules: { ...require('@eslint/js').configs.recommended.rules, 'no-empty': ['error', { allowEmptyCatch: true }] } }];
