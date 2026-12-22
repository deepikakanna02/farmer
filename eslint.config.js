const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
    { ignores: ['node_modules', 'coverage', 'farm-market-client', 'uploads'] },
    js.configs.recommended,
    {
        languageOptions: { ecmaVersion: 2023, sourceType: 'commonjs', globals: globals.node },
        rules: { eqeqeq: 'error', 'no-var': 'error', 'prefer-const': 'error' }
    },
    { files: ['tests/**'], languageOptions: { globals: globals.jest } }
];
