import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CODEMODS, runAll } from '../../scripts/vue3-codemods/run-all.mjs'

const PANEL = `<template>
    <v-card>
        <v-toolbar flat dense :height="toolbarHeight">
            <v-btn small>{{ label }}</v-btn>
        </v-toolbar>
        <v-text-field :rules="nameRules" dense />
        <template v-for="item in items">
            <v-divider :key="'d' + item.id" />
            <v-list-item :key="item.id">{{ item.name }}</v-list-item>
        </template>
        <span :style="{ color: warning }">x</span>
    </v-card>
</template>
<script lang="ts">
import Component from 'vue-class-component'
import { Mixins } from 'vue-property-decorator'

@Component
export default class Panel extends Mixins(BaseMixin) {
    private toolbarHeight = 48
    private items: Item[] = []
    private label = 'a'
    private internal = 1

    nameRules = [(value: string) => !!value || this.$t('Files.InvalidNameEmpty')]

    get warning(): string {
        return this.$vuetify?.theme?.currentTheme?.warning?.toString() ?? '#ff8300'
    }
}
</script>
`

describe('run-all with the B0 rules', () => {
    let dir: string
    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codemods-b0-'))
        fs.writeFileSync(path.join(dir, 'Panel.vue'), PANEL)
    })
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

    it('registers the new codemods after class-components, which they rely on', () => {
        const names = CODEMODS.map((c: { name: string }) => c.name)
        expect(names).toEqual(expect.arrayContaining(['class-field-this', 'template-v-for-key', 'private-members']))
        expect(names.indexOf('class-field-this')).toBeGreaterThan(names.indexOf('class-components'))
        expect(names.indexOf('private-members')).toBeGreaterThan(names.indexOf('class-components'))
    })

    it('a dry run counts every rule and writes nothing', () => {
        const result = runAll([dir], { write: false })
        expect(result.counts['class-field-this/getter']).toBe(1)
        expect(result.counts['template-v-for-key/differing']).toBe(1)
        expect(result.counts['vuetify-template/dense-height']).toBe(1)
        expect(result.counts['private-members/made-public']).toBe(3)
        expect(fs.readFileSync(path.join(dir, 'Panel.vue'), 'utf8')).toBe(PANEL)
    })

    it('--write applies them together, and a second run changes nothing', () => {
        runAll([dir], { write: true })
        const out = fs.readFileSync(path.join(dir, 'Panel.vue'), 'utf8')
        // toolbar keeps its height, the text field gets density
        expect(out).toContain('<v-toolbar flat :height="toolbarHeight">')
        expect(out).toContain('<v-text-field :rules="nameRules" density="compact" />')
        expect(out).toContain(`<template v-for="item in items" :key="'d' + item.id">`)
        expect(out).toContain('<v-list-item>{{ item.name }}</v-list-item>')
        expect(out).toContain('get nameRules() {')
        expect(out).toContain('this.$vuetify?.theme?.current?.colors?.warning')
        expect(out).toContain('    toolbarHeight = 48')
        expect(out).toContain('    private internal = 1')
        expect(runAll([dir], { write: true }).changed).toEqual([])
    })
})
