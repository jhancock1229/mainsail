import { describe, expect, it } from 'vitest'
import { transform } from '../../scripts/vue3-codemods/vuetify-template.mjs'
import { expectTransform, rules } from './util'

const wrap = (body: string) => `<template>\n${body}\n</template>\n`

// B0 finding C2: Vuetify 3 takes 16px off an explicit toolbar height for density="compact".
describe('vuetify-template codemod: dense with an explicit height', () => {
    it('drops dense instead of converting it when a toolbar sets a height, so it keeps its size', () => {
        const result = expectTransform(
            transform,
            'Panel.vue',
            wrap(`
            <v-toolbar flat dense :color="c" :height="panelToolbarHeight" class="panel-toolbar">a</v-toolbar>
            <v-toolbar dense height="48">b</v-toolbar>
            <v-app-bar dense v-bind:height="40" />
            `),
            wrap(`
            <v-toolbar flat :color="c" :height="panelToolbarHeight" class="panel-toolbar">a</v-toolbar>
            <v-toolbar height="48">b</v-toolbar>
            <v-app-bar v-bind:height="40" />
            `)
        )
        expect(rules(result)).toEqual([
            'vuetify-template/dense-height',
            'vuetify-template/dense-height',
            'vuetify-template/dense-height',
        ])
        expect(result.report.every((r) => r.severity === 'info')).toBe(true)
    })

    it('removes dense on its own line without leaving a blank line', () => {
        expectTransform(
            transform,
            'Panel.vue',
            wrap(`
            <v-toolbar
                flat
                dense
                :height="h">
                a
            </v-toolbar>
            `),
            wrap(`
            <v-toolbar
                flat
                :height="h">
                a
            </v-toolbar>
            `)
        )
    })

    it('still converts dense on a toolbar without a height', () => {
        expectTransform(
            transform,
            'Dialog.vue',
            wrap('<v-toolbar flat dense>a</v-toolbar>'),
            wrap('<v-toolbar flat density="compact">a</v-toolbar>')
        )
    })

    it('does not touch other components: only toolbars lose height to compact', () => {
        expectTransform(
            transform,
            'Field.vue',
            wrap('<v-text-field dense height="40" />'),
            wrap('<v-text-field density="compact" height="40" />')
        )
    })

    it('reports a bound :dense on a toolbar with a height instead of guessing', () => {
        const source = wrap('<v-toolbar :dense="compact" height="48">a</v-toolbar>')
        const result = transform(source, 'Bound.vue')
        expect(result.output).toBe(source)
        expect(rules(result)).toEqual(['vuetify-template/dense-height'])
        expect(result.report[0].severity).toBe('manual')
    })
})
