import { describe, expect, it } from 'vitest'
import { transform } from '../../scripts/vue3-codemods/template-v-for-key.mjs'
import { expectTransform, rules } from './util'

const wrap = (body: string) => `<template>\n${body}\n</template>\n`

// B0 finding C1: Vue 3 refuses `<template v-for>` whose key sits on a child element.
describe('template-v-for-key codemod', () => {
    it('moves the key from the children to the <template v-for>', () => {
        const result = expectTransform(
            transform,
            'List.vue',
            wrap(`
            <v-list>
                <template v-for="item in items">
                    <v-divider :key="item.id" />
                    <v-list-item :key="item.id">{{ item.name }}</v-list-item>
                </template>
            </v-list>
            `),
            wrap(`
            <v-list>
                <template v-for="item in items" :key="item.id">
                    <v-divider />
                    <v-list-item>{{ item.name }}</v-list-item>
                </template>
            </v-list>
            `)
        )
        expect(rules(result)).toEqual(['template-v-for-key/moved'])
    })

    it('puts the key on its own line when the start tag is multi-line', () => {
        expectTransform(
            transform,
            'Multi.vue',
            wrap(`
            <div>
                <template
                    v-for="(entry, index) in entries"
                    class="x">
                    <span
                        :key="index"
                        class="a" />
                </template>
            </div>
            `),
            wrap(`
            <div>
                <template
                    v-for="(entry, index) in entries"
                    :key="index"
                    class="x">
                    <span
                        class="a" />
                </template>
            </div>
            `)
        )
    })

    it('keeps the spelling of the key: v-bind:key and a static key', () => {
        expectTransform(
            transform,
            'Spelling.vue',
            wrap(`
            <template v-for="a in b"><i v-bind:key="a" /></template>
            <template v-for="c in d"><i key="static" /></template>
            `),
            wrap(`
            <template v-for="a in b" v-bind:key="a"><i /></template>
            <template v-for="c in d" key="static"><i /></template>
            `)
        )
    })

    it('handles nested <template v-for> one by one and leaves deeper keys alone', () => {
        expectTransform(
            transform,
            'Nested.vue',
            wrap(`
            <template v-for="group in groups">
                <h3 :key="group.id">{{ group.name }}</h3>
                <template v-for="row in group.rows">
                    <tr :key="row.id"><td v-for="cell in row" :key="cell.id">{{ cell }}</td></tr>
                </template>
            </template>
            `),
            wrap(`
            <template v-for="group in groups" :key="group.id">
                <h3>{{ group.name }}</h3>
                <template v-for="row in group.rows" :key="row.id">
                    <tr><td v-for="cell in row" :key="cell.id">{{ cell }}</td></tr>
                </template>
            </template>
            `)
        )
    })

    it('uses the first key when the children disagree and says whether it is unique per iteration', () => {
        const unique = expectTransform(
            transform,
            'Divider.vue',
            wrap(`
            <template v-for="(item, index) in items">
                <v-divider :key="'divider_' + index" />
                <v-list-item :key="item.id" />
            </template>
            `),
            wrap(`
            <template v-for="(item, index) in items" :key="'divider_' + index">
                <v-divider />
                <v-list-item />
            </template>
            `)
        )
        expect(rules(unique)).toEqual(['template-v-for-key/differing'])
        expect(unique.report[0].severity).toBe('info')

        const suspicious = expectTransform(
            transform,
            'Static.vue',
            wrap(`
            <template v-for="item in items">
                <v-divider key="divider" />
                <v-list-item :key="item.id" />
            </template>
            `),
            wrap(`
            <template v-for="item in items" key="divider">
                <v-divider />
                <v-list-item />
            </template>
            `)
        )
        expect(rules(suspicious)).toEqual(['template-v-for-key/multiple'])
        expect(suspicious.report[0].severity).toBe('manual')
    })

    it('leaves keys on children with v-for or v-if / v-else-if / v-else, which Vue 3 accepts', () => {
        const source = wrap(`
            <template v-for="a in b">
                <row v-for="c in a.rows" :key="c.id" />
                <x-a v-if="a.kind === 1" :key="a.id" />
                <x-b v-else-if="a.kind === 2" :key="a.id" />
                <x-c v-else :key="a.id" />
            </template>
        `)
        expect(transform(source, 'Keep.vue')).toEqual({ output: source, report: [] })
    })

    it('moves only the plain children when keyed children of both kinds are mixed', () => {
        expectTransform(
            transform,
            'Mixed.vue',
            wrap(`
            <template v-for="a in b">
                <div v-if="a.show" :key="a.id" />
                <hr :key="a.id" />
            </template>
            `),
            wrap(`
            <template v-for="a in b" :key="a.id">
                <div v-if="a.show" :key="a.id" />
                <hr />
            </template>
            `)
        )
    })

    it('removes child keys that repeat a key the <template> already has, and reports a different one', () => {
        expectTransform(
            transform,
            'Own.vue',
            wrap('<template v-for="a in b" :key="a.id"><i :key="a.id" /></template>'),
            wrap('<template v-for="a in b" :key="a.id"><i /></template>')
        )
        const source = wrap('<template v-for="a in b" :key="a.id"><i :key="a.other" /></template>')
        const result = transform(source, 'Conflict.vue')
        expect(result.output).toBe(source)
        expect(rules(result)).toEqual(['template-v-for-key/conflict'])
    })

    it('ignores a plain <template>, a <template v-for> without keys and files without templates', () => {
        const plain = wrap('<template v-if="x"><i :key="1" /></template><template v-for="a in b"><i /></template>')
        expect(transform(plain, 'Plain.vue')).toEqual({ output: plain, report: [] })
        const script = '<script lang="ts">\nexport default {}\n</script>\n'
        expect(transform(script, 'Script.vue')).toEqual({ output: script, report: [] })
    })
})
