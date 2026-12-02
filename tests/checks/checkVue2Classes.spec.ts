import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkPaths, checkSource } from '../../scripts/checks/check-vue2-classes.mjs'

type Finding = { rule: string; line: number; text: string }
const found = (source: string, file = 'A.vue', allowed?: Set<string>) =>
    (checkSource(source, file, allowed) as Finding[]).map((f) => `${f.line}:${f.rule}:${f.text}`)

const bad = [
    '<template>',
    '    <v-row>',
    '        <v-col class="col-12 col-md-4 pt-0">a</v-col>',
    '        <v-col',
    '            class="d-flex',
    '                col-auto">b</v-col>',
    "        <v-col :class=\"active ? 'col' : 'col pt-0'\">c</v-col>",
    '        <span class="subtitle-2 caption">d</span>',
    '        <span :class="{ \'red--text\': warn }">e</span>',
    '        <v-checkbox class="shrink" />',
    '    </v-row>',
    '</template>',
    '<script lang="ts">',
    'export default {',
    '    computed: {',
    "        stateClass() { return ['text--disabled', 'error--text'] },",
    '        width() { return `col-12 col-md-${12 / 3}` },',
    '        html() { return \'<div class="row"><div class="col-auto">x</div></div>\' },',
    '    },',
    '}',
    '</script>',
    '<style scoped>',
    '.list ::v-deep td { padding: 0; }',
    '.list /deep/ .icon { padding: 0; }',
    '.consoleTableRow .col { padding: 2px; }',
    '.v-application .subtitle-1 { font-family: x; }',
    '</style>',
    '',
].join('\n')

describe('check-vue2-classes', () => {
    it('flags the Vuetify 2 classes and selectors in a component, with line numbers', () => {
        expect(found(bad)).toEqual([
            '3:grid:col-12',
            '3:grid:col-md-4',
            '6:grid:col-auto',
            '7:grid:col',
            '8:typography:subtitle-2',
            '8:typography:caption',
            '9:color:red--text',
            '10:grid:shrink',
            '16:color:text--disabled',
            '16:color:error--text',
            '17:grid:col-12',
            '18:grid:row',
            '18:grid:col-auto',
            '23:deep-selector:::v-deep',
            '24:deep-selector:/deep/',
            '25:grid:.col',
            '26:typography:.subtitle-1',
        ])
    })

    it('flags colour classes built in plain TypeScript (store HTML strings)', () => {
        const source = "const html = '<a class=\"command text--blue\">' + cmd + '</a>'\nconst c = 'primary--text'\n"
        expect(found(source, 'actions.ts')).toEqual(['1:color:text--blue', '2:color:primary--text'])
    })

    it('flags colour classes built at run time from a variable', () => {
        const source = [
            '<template>',
            '    <v-btn :class="`${messageType.color}--text my-1`" />',
            '    <span :class="`text--${tone}`" />',
            '</template>',
            '<script lang="ts">',
            'export default {',
            '    computed: {',
            "        buttonClasses() { return [this.color + '--text', 'my-1'] },",
            '    },',
            '}',
            '</script>',
            '',
        ].join('\n')
        expect(found(source)).toEqual(['2:color:${messageType.color}--text', '3:color:text--${', "8:color:+ '--text"])
    })

    it('flags Vuetify 2 colour names with a space modifier, in colour props and in script', () => {
        const source = [
            '<template>',
            '    <panel toolbar-color="orange darken-2" />',
            "    <v-btn :color=\"dark ? 'grey darken-3' : 'grey lighten-1'\" />",
            '</template>',
            '<script lang="ts">',
            "export const statusColor = (s: string) => (s === 'run' ? 'blue accent-3' : 'green')",
            "const typo = { 'grey lighten4': loaded }",
            '</script>',
            '',
        ].join('\n')
        expect(found(source)).toEqual([
            '2:color-modifier:darken-2',
            '3:color-modifier:darken-3',
            '3:color-modifier:lighten-1',
            '6:color-modifier:accent-3',
            '7:color-modifier:lighten4',
        ])
    })

    it('flags bare colour names used as classes in :class bindings and class getters', () => {
        const source = [
            '<template>',
            '    <span class="sensor primary" :class="{ success: on, error: !on }" />',
            '    <div class="bg-grey" :class="{ \'darken-3\': dark }" />',
            '</template>',
            '<script lang="ts">',
            'export default class A {',
            '    get sensorClasses() {',
            '        return {',
            '            success: this.on,',
            '            error: !this.on,',
            "            'grey lighten4': this.loaded,",
            '        }',
            '    }',
            '    get motorsOffClass() {',
            "        return [this.homed ? 'primary' : 'warning']",
            '    }',
            '    get options() {',
            "        return { error: this.failed, color: 'success' }",
            '    }',
            '}',
            '</script>',
            '',
        ].join('\n')
        expect(found(source)).toEqual([
            '2:color:primary',
            '2:color:success',
            '2:color:error',
            '3:color-modifier:darken-3',
            '9:color:success',
            '10:color:error',
            '11:color:grey',
            '11:color-modifier:lighten4',
            '15:color:primary',
            '15:color:warning',
        ])
    })

    it('accepts a colour-named class that the same file styles itself', () => {
        const source = [
            '<template><svg><a :class="motorsOffClass" /></svg></template>',
            '<script lang="ts">',
            'export default class A {',
            '    get motorsOffClass() {',
            "        return [this.homed ? 'primary' : 'warning']",
            '    }',
            '}',
            '</script>',
            '<style scoped>',
            'svg a.primary { fill: blue; }',
            'svg a.warning { fill: orange; }',
            '</style>',
            '',
        ].join('\n')
        expect(found(source)).toEqual([])
    })

    it('accepts the Vuetify 3 equivalents and ordinary words', () => {
        const good = [
            '<template>',
            '    <v-row no-gutters>',
            '        <v-col cols="12" md="4" class="text-subtitle-2 text-caption">a</v-col>',
            '        <v-col cols="auto" :class="active ? \'\' : \'pt-0\'">b</v-col>',
            '        <span :class="{ \'text-error\': warn }" class="text-medium-emphasis text-disabled">c</span>',
            '        <v-text-field :label="title" :hint="caption" />',
            '        <div class="v-row"><div class="v-col-auto">d</div></div>',
            '        <v-btn :class="`text-${color} my-1`" color="grey-darken-3" toolbar-color="orange-darken-2" />',
            "        <span :class=\"{ 'bg-success': on, 'bg-grey-darken-3': dark, active: on }\" />",
            '    </v-row>',
            '</template>',
            '<script lang="ts">',
            "const direction = 'row'",
            "const title = 'caption'",
            "const flex = { flexDirection: 'row', grow: 1 }",
            "const result = { success: true, error: '', color: 'blue-accent-3' }",
            "const bg = 'rgb(var(--v-theme-primary-lighten-1))'",
            '</script>',
            '<style scoped>',
            '.list :deep(td) { padding: 0; }',
            '.console-cell { padding: 2px; }',
            '/* .col and red--text in a comment are fine */',
            '.a { border: var(--shell--text); }',
            '</style>',
            '',
        ].join('\n')
        expect(found(good)).toEqual([])
    })

    it('leaves alone classes the project defines itself', () => {
        const source = '<template><span class="text--filament">x</span></template>\n'
        expect(found(source, 'A.vue', new Set(['text--filament']))).toEqual([])
        expect(found(source, 'A.vue')).toEqual(['1:color:text--filament'])
    })

    it('reads a directory and collects the project-defined classes from its styles', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vue2-classes-'))
        try {
            fs.writeFileSync(
                path.join(dir, 'Own.vue'),
                '<template><span class="text--filament" /></template>\n<style scoped>\n.text--filament { font-size: 1rem; }\n</style>\n'
            )
            fs.writeFileSync(path.join(dir, 'Bad.vue'), bad)
            fs.writeFileSync(path.join(dir, 'page.css'), ".gutter-2 > [class*='col-'] { padding: 1px; }\n")
            const result = checkPaths([dir]) as { files: number; findings: (Finding & { file: string })[] }
            expect(result.files).toBe(3)
            expect(result.findings.filter((f) => f.file.endsWith('Own.vue'))).toEqual([])
            expect(result.findings.filter((f) => f.file.endsWith('page.css')).map((f) => f.rule)).toEqual(['grid'])
            expect(result.findings.filter((f) => f.file.endsWith('Bad.vue'))).toHaveLength(17)
        } finally {
            fs.rmSync(dir, { recursive: true, force: true })
        }
    })

    it('finds nothing in src', () => {
        const result = checkPaths([path.resolve(__dirname, '../../src')]) as { findings: Finding[] }
        expect(result.findings).toEqual([])
    })
})
