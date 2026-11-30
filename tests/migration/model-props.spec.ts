import { describe, expect, it } from 'vitest'
import { isCustomComponent, transform } from '../../scripts/vue3-codemods/model-props.mjs'
import { expectTransform, rules } from './util'

const known = { modelComponents: new Set(['settingsrow', 'confirmdialog']) }

describe('model-props codemod', () => {
    it('turns :value + @input = $event into v-model', () => {
        expectTransform(
            transform,
            'Parent.vue',
            `
            <template>
                <settings-row :value="color" @input="color = $event" />
            </template>
            `,
            `
            <template>
                <settings-row v-model="color" />
            </template>
            `,
            known
        )
    })

    it('turns :value + @input with a handler into :model-value + @update:model-value', () => {
        const result = expectTransform(
            transform,
            'Parent.vue',
            `
            <template>
                <ConfirmDialog
                    :value="showDialog"
                    @input="onDialog" />
            </template>
            `,
            `
            <template>
                <ConfirmDialog
                    :model-value="showDialog"
                    @update:model-value="onDialog" />
            </template>
            `,
            known
        )
        expect(rules(result)).toEqual(['model-props/split'])
    })

    it('converts a lone :value or @input only on known v-model components', () => {
        expectTransform(
            transform,
            'Parent.vue',
            `
            <template>
                <settings-row :value="x" />
                <settings-row @input="y" />
            </template>
            `,
            `
            <template>
                <settings-row :model-value="x" />
                <settings-row @update:model-value="y" />
            </template>
            `,
            known
        )
    })

    it('leaves components that emit their own input event, and reports them', () => {
        const source = `<template>\n    <shell-tabs :value="tab" @input="onTab" />\n</template>\n`
        const result = transform(source, 'Parent.vue', known)
        expect(result.output).toBe(source)
        expect(rules(result)).toEqual(['model-props/skipped'])
    })

    it('never touches Vuetify or native tags', () => {
        const source = `<template>\n    <v-dialog :value="a" @input="b" />\n    <VTextField :value="a" @input="b" />\n    <input :value="a" @input="b" />\n</template>\n`
        expect(transform(source, 'Parent.vue')).toEqual({ output: source, report: [] })
    })

    it('without a component list it converts pairs and reports lone bindings', () => {
        const result = transform(
            `<template>\n    <my-input :value="a" @input="a = $event" />\n    <my-input :value="b" />\n</template>\n`,
            'Parent.vue'
        )
        expect(result.output).toBe(
            `<template>\n    <my-input v-model="a" />\n    <my-input :value="b" />\n</template>\n`
        )
        expect(rules(result)).toEqual(['model-props/lone'])
    })

    it('classifies custom components', () => {
        expect(isCustomComponent('settings-row')).toBe(true)
        expect(isCustomComponent('ConfirmDialog')).toBe(true)
        expect(isCustomComponent('v-btn')).toBe(false)
        expect(isCustomComponent('VBtn')).toBe(false)
        expect(isCustomComponent('input')).toBe(false)
        expect(isCustomComponent('router-link')).toBe(false)
    })
})
