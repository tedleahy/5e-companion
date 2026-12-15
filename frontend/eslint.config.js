// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const blankLineBetweenAssertions = require('./eslint-rules/blank-line-between-assertions');
const noColorLiterals = require('./eslint-rules/no-color-literals');
const noFontWeight = require('./eslint-rules/no-font-weight');

module.exports = defineConfig([
    expoConfig,
    {
        plugins: {
            sheet: {
                rules: {
                    'blank-line-between-assertions': blankLineBetweenAssertions,
                    'no-color-literals': noColorLiterals,
                    'no-font-weight': noFontWeight,
                },
            },
        },
        rules: {
            'sheet/blank-line-between-assertions': 'error',
            'sheet/no-color-literals': 'error',
            'sheet/no-font-weight': 'error',
        },
    },
    {
        // The tokens are defined here, so the raw color values are the point of these files.
        files: ['src/theme/**'],
        rules: {
            'sheet/no-color-literals': 'off',
        },
    },
    {
        // These run in Node, Jest or Chromium, whose globals Expo's config doesn't declare, and the
        // rule against fontWeight has to name it.
        files: ['scripts/**', 'eslint-rules/**'],
        rules: {
            'no-redeclare': 'off',
            'no-undef': 'off',
            'sheet/no-font-weight': 'off',
        },
    },
    {
        ignores: ['dist/*'],
    },
]);
