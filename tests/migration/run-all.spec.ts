import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runAll } from '../../scripts/vue3-codemods/run-all.mjs'
import {
    MISSING_PLUGIN_MESSAGE,
    buildConfig,
    runEslintVuetify,
    summarize,
} from '../../scripts/vue3-codemods/run-eslint-vuetify.mjs'
import { parseArgs } from '../../scripts/vue3-codemods/lib/run.mjs'

const PANEL = `<template>
    <v-menu offset-y>
        <template #activator="{ on, attrs }">
            <v-btn outlined small v-bind="attrs" v-on="on">{{ $vuetify.breakpoint.mdAndUp }}</v-btn>
        </template>
    </v-menu>
    <settings-row :value="x" @input="x = $event" />
</template>
<script lang="ts">
import Component from 'vue-class-component'
import { Mixins } from 'vue-property-decorator'

@Component
export default class Panel extends Mixins(BaseMixin) {}
</script>
`

const ROW = `<script lang="ts">
import { Component, VModel } from 'vue-property-decorator'
@Component
export default class SettingsRow extends Vue {
    @VModel({ type: String }) value!: string
}
</script>
`

describe('run-all', () => {
    let dir: string
    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codemods-'))
        fs.writeFileSync(path.join(dir, 'Panel.vue'), PANEL)
        fs.writeFileSync(path.join(dir, 'SettingsRow.vue'), ROW)
    })
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

    it('a dry run reports changes and writes nothing', () => {
        const result = runAll([dir], { write: false })
        expect(result.files).toBe(2)
        expect(result.changed.length).toBe(2)
        expect(result.counts['class-components:files']).toBe(2)
        expect(result.counts['activator-slots:files']).toBe(1)
        expect(result.counts['model-props:files']).toBe(1)
        expect(fs.readFileSync(path.join(dir, 'Panel.vue'), 'utf8')).toBe(PANEL)
    })

    it('--write applies every codemod in order, and a second run changes nothing', () => {
        runAll([dir], { write: true })
        const out = fs.readFileSync(path.join(dir, 'Panel.vue'), 'utf8')
        expect(out).toContain("import { Component, mixins, toNative } from 'vue-facing-decorator'")
        expect(out).toContain('#activator="{ props }"')
        expect(out).toContain('v-bind="props"')
        expect(out).toContain('variant="outlined" size="small"')
        expect(out).toContain('$vuetify.display.mdAndUp')
        expect(out).toContain('<settings-row v-model="x" />')
        expect(out).not.toContain('<v-menu offset-y')
        const second = runAll([dir], { write: true })
        expect(second.changed).toEqual([])
    })

    it('parses CLI arguments and rejects unknown options', () => {
        expect(parseArgs(['--dry', 'src'])).toMatchObject({ write: false, paths: ['src'] })
        expect(parseArgs(['--write', '--report', 'r.json', 'a', 'b'])).toMatchObject({
            write: true,
            report: 'r.json',
            paths: ['a', 'b'],
        })
        expect(() => parseArgs(['--nope'])).toThrow()
    })
})

describe('run-eslint-vuetify', () => {
    it('fails with a clear message while eslint-plugin-vuetify is not installed', async () => {
        const importer = () => Promise.reject(new Error('not found'))
        await expect(runEslintVuetify(['src'], { importer })).rejects.toThrow(MISSING_PLUGIN_MESSAGE)
    })

    it('builds the flat config from the plugin base and recommended configs', () => {
        const plugin = { configs: { 'flat/base': [{ name: 'base' }], 'flat/recommended': [{ name: 'recommended' }] } }
        expect(buildConfig(plugin)).toEqual([{ name: 'base' }, { name: 'recommended' }])
    })

    it('summarises what is left after the fix', () => {
        const summary = summarize([
            { filePath: 'a.vue', messages: [{ ruleId: 'vuetify/no-deprecated-props', line: 3, message: 'x' }] },
            { filePath: 'b.vue', output: 'fixed', messages: [] },
            { filePath: 'c.vue', messages: [{ ruleId: null, line: 1, message: 'parse' }] },
        ])
        expect(summary.fixedFiles).toBe(1)
        expect(summary.counts).toEqual({
            'eslint-vuetify/vuetify/no-deprecated-props': 1,
            'eslint-vuetify/parse-error': 1,
        })
    })
})
