import { describe, expect, it } from 'vitest'
import { checkSource } from '../../scripts/vue3-codemods/check-vue2-idioms.mjs'

const ids = (source: string, file: string) => checkSource(source, file).map((f: { rule: string }) => f.rule)

describe('check-vue2-idioms', () => {
    it('finds the class-component idioms in a .vue file, with line numbers', () => {
        const source = [
            '<template><div /></template>',
            '<script lang="ts">',
            "import Component from 'vue-class-component'",
            "import { Mixins } from 'vue-property-decorator'",
            '@Component',
            'export default class A extends Mixins(BaseMixin) {',
            '    beforeDestroy() {}',
            '}',
            '</script>',
            '',
        ].join('\n')
        const found = checkSource(source, 'A.vue')
        expect(found.map((f: { rule: string }) => f.rule)).toEqual([
            'class-component-import',
            'class-component-import',
            'mixins-call',
            'export-default-class',
            'destroy-hooks',
        ])
        expect(found.map((f: { line: number }) => f.line)).toEqual([3, 4, 6, 6, 7])
    })

    it('finds template idioms', () => {
        const source = [
            '<template>',
            '    <v-menu>',
            '        <template #activator="{ on, attrs }"><v-btn v-bind="attrs" v-on="on" /></template>',
            '    </v-menu>',
            '    <child :value="a" @input="b" :open.sync="o" @click.native="c" />',
            '    <span slot="x" />',
            '    <p>{{ price | currency }}</p>',
            '    <v-list-item-content />',
            '    <v-btn outlined />',
            '</template>',
            '',
        ].join('\n')
        expect(ids(source, 'T.vue')).toEqual(
            expect.arrayContaining([
                'activator-slot',
                'v-model-value-input',
                'sync-modifier',
                'native-modifier',
                'slot-attribute',
                'template-filter',
                'vuetify-v2-tag',
                'vuetify-v2-prop',
            ])
        )
    })

    it('finds Vue global API and Vuetify runtime idioms in .ts files', () => {
        const source = [
            "import Vue from 'vue'",
            'Vue.use(Vuex)',
            'new Vue({ render: (h) => h(App) })',
            'this.$set(a, "b", 1)',
            'bus.$on("x", f)',
            'const dark = this.$vuetify.theme.dark',
            'const mobile = this.$vuetify.breakpoint.mobile',
            '',
        ].join('\n')
        expect(ids(source, 'main.ts')).toEqual(
            expect.arrayContaining([
                'vue-import',
                'vue-global-api',
                'new-vue',
                'render-h',
                'instance-set-delete',
                'event-bus',
                'vuetify-theme-dark',
                'vuetify-breakpoint',
            ])
        )
    })

    it('finds style idioms only inside style blocks', () => {
        const source = [
            '<template><div class="a" /></template>',
            '<style lang="scss" scoped>',
            '.a ::v-deep .v-input__slot { color: var(--v-primary-base); }',
            '.theme--dark .a { color: red; }',
            '.fade-enter, .fade-leave-to { opacity: 0 }',
            '</style>',
            '',
        ].join('\n')
        expect(ids(source, 'S.vue')).toEqual(
            expect.arrayContaining([
                'deep-selector',
                'vuetify-internal-class',
                'vuetify-v2-var',
                'theme-class',
                'transition-class',
            ])
        )
    })

    it('reports nothing for a file that is already converted', () => {
        const source = [
            '<template>',
            '    <v-menu>',
            '        <template #activator="{ props }"><v-btn v-bind="props" variant="outlined" density="compact" /></template>',
            '    </v-menu>',
            '</template>',
            '<script lang="ts">',
            "import { Component, mixins, toNative } from 'vue-facing-decorator'",
            '@Component',
            'class A extends mixins(BaseMixin) {',
            '    beforeUnmount() {}',
            '}',
            'export default toNative(A)',
            '</script>',
            '',
        ].join('\n')
        expect(checkSource(source, 'A.vue')).toEqual([])
    })
})
