import eslint from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import eslintConfigPrettier from 'eslint-config-prettier'
import pluginJsonc from 'eslint-plugin-jsonc'
import pluginVuetify from 'eslint-plugin-vuetify'
import globals from 'globals'
import { readyGlobs } from './scripts/vue3-ready/globs.mjs'

// Vue 3 migration ratchet (plan 3.3): the eslint-plugin-vuetify v2 -> v3 rules run as errors on the files that a phase
// has finished, listed in scripts/vue3-ready/*.txt. B11 turns them on for all of src.
const vue3ReadyFiles = readyGlobs().filter((glob) => glob.endsWith('.vue') || glob.endsWith('/**'))

export default defineConfigWithVueTs(
    {
        ignores: [
            'dist/',
            'dist-demo/',
            'dev-dist/',
            'i18n-extract/',
            'components.d.ts',
            'cypress/',
            'src/plugins/codemirror/lezer/*.parser.ts',
            'src/plugins/codemirror/lezer/*.terms.ts',
        ],
    },

    eslint.configs.recommended,
    ...pluginVue.configs['flat/recommended'],

    // TypeScript setup
    // base = parser setup for .ts and .vue files
    // eslintRecommended = disables core ESLint rules that conflict with TS
    vueTsConfigs.base,
    vueTsConfigs.eslintRecommended,
    vueTsConfigs.recommended,

    {
        languageOptions: {
            globals: {
                ...globals.browser,
                ...globals.es2021,
            },
        },
    },

    {
        files: ['scripts/**/*.js', 'scripts/**/*.mjs'],
        languageOptions: {
            globals: globals.node,
        },
    },

    {
        files: ['**/*.vue'],
        rules: {
            'vue/no-v-html': 'off',
            'vue/block-order': 'off',
            'vue/no-v-text-v-html-on-component': 'off',
            'vue/valid-v-slot': ['error', { allowModifiers: true }],
        },
    },

    ...pluginVuetify.configs['flat/recommended'].map((config) => ({
        ...config,
        files: vue3ReadyFiles.map((glob) => (glob.endsWith('/**') ? `${glob}/*.vue` : glob)),
    })),

    ...pluginJsonc.configs['flat/base'],
    {
        files: ['src/locales/*.json'],
        rules: {
            'jsonc/no-dupe-keys': 'error',
            'jsonc/sort-keys': ['error', 'asc', { caseSensitive: false, natural: false }],
        },
    },

    // Prettier must be last (disables conflicting rules)
    eslintConfigPrettier
)
