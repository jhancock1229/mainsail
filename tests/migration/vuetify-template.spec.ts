import { describe, expect, it } from 'vitest'
import { rewriteClasses, transform } from '../../scripts/vue3-codemods/vuetify-template.mjs'
import { expectTransform, rules } from './util'

const wrap = (body: string) => `<template>\n${body}\n</template>\n`

describe('vuetify-template codemod: tags', () => {
    it('renames the tags of section 4.1, start and end tag, kebab and Pascal case', () => {
        expectTransform(
            transform,
            'Tags.vue',
            wrap(`
            <v-subheader>Title</v-subheader>
            <v-simple-table><tbody /></v-simple-table>
            <v-simple-checkbox :value="a" />
            <v-tabs-items v-model="tab"><v-tab-item>a</v-tab-item></v-tabs-items>
            <v-expansion-panel><v-expansion-panel-header>h</v-expansion-panel-header><v-expansion-panel-content>c</v-expansion-panel-content></v-expansion-panel>
            <VSubheader>Pascal</VSubheader>
            `),
            wrap(`
            <v-list-subheader>Title</v-list-subheader>
            <v-table><tbody /></v-table>
            <v-checkbox-btn :value="a" />
            <v-tabs-window v-model="tab"><v-tabs-window-item>a</v-tabs-window-item></v-tabs-window>
            <v-expansion-panel><v-expansion-panel-title>h</v-expansion-panel-title><v-expansion-panel-text>c</v-expansion-panel-text></v-expansion-panel>
            <VListSubheader>Pascal</VListSubheader>
            `)
        )
    })

    it('reports components that were removed or need a hand fix', () => {
        const result = transform(
            wrap(`
            <v-list-item><v-list-item-icon><v-icon>a</v-icon></v-list-item-icon><v-list-item-content>t</v-list-item-content></v-list-item>
            <v-data-table :headers="h" />
            <v-hover v-slot="{ hover }"><div /></v-hover>
            `),
            'Removed.vue'
        )
        expect(rules(result)).toEqual([
            'vuetify-template/v-list-item-icon',
            'vuetify-template/v-list-item-content',
            'vuetify-template/v-data-table',
            'vuetify-template/v-hover',
        ])
    })
})

describe('vuetify-template codemod: props', () => {
    it('converts dense, outlined, size, tile and background-color', () => {
        expectTransform(
            transform,
            'Props.vue',
            wrap(`
            <v-text-field v-model="x" outlined dense hide-details background-color="grey" />
            <v-btn small tile color="primary">a</v-btn>
            <v-btn text x-small>b</v-btn>
            <v-btn depressed large>c</v-btn>
            <v-row dense><v-col cols="6" /></v-row>
            `),
            wrap(`
            <v-text-field v-model="x" variant="outlined" density="compact" hide-details bg-color="grey" />
            <v-btn size="small" rounded="0" color="primary">a</v-btn>
            <v-btn variant="text" size="x-small">b</v-btn>
            <v-btn variant="flat" size="large">c</v-btn>
            <v-row dense><v-col cols="6" /></v-row>
            `)
        )
    })

    it('handles a multi-line opening tag', () => {
        expectTransform(
            transform,
            'Multi.vue',
            wrap(`
            <v-select
                v-model="sel"
                :items="items"
                item-text="name"
                outlined
                dense />
            `),
            wrap(`
            <v-select
                v-model="sel"
                :items="items"
                item-title="name"
                variant="outlined"
                density="compact" />
            `)
        )
    })

    it('reports conflicting or dynamic props instead of guessing', () => {
        const source = wrap(`
            <v-btn outlined text>a</v-btn>
            <v-text-field :dense="compact" :outlined="o" />
            <v-btn :small="isSmall">b</v-btn>
            <v-card tile rounded="lg" />
        `)
        const result = transform(source, 'Dynamic.vue')
        expect(result.output).toBe(source)
        expect(rules(result)).toEqual([
            'vuetify-template/variant',
            'vuetify-template/dynamic-outlined',
            'vuetify-template/dynamic-dense',
            'vuetify-template/dynamic-small',
            'vuetify-template/tile',
        ])
    })

    it('converts tooltip, menu and snackbar placement and drops offset-y', () => {
        expectTransform(
            transform,
            'Location.vue',
            wrap(`
            <v-tooltip top><span>t</span></v-tooltip>
            <v-menu offset-y bottom left><span>m</span></v-menu>
            <v-menu :offset-y="true"><span>n</span></v-menu>
            <v-snackbar top right v-model="s">x</v-snackbar>
            <v-icon left>mdi</v-icon>
            <v-icon right small>mdi</v-icon>
            `),
            wrap(`
            <v-tooltip location="top"><span>t</span></v-tooltip>
            <v-menu location="bottom left"><span>m</span></v-menu>
            <v-menu><span>n</span></v-menu>
            <v-snackbar location="top right" v-model="s">x</v-snackbar>
            <v-icon start>mdi</v-icon>
            <v-icon end size="small">mdi</v-icon>
            `)
        )
    })

    it('converts list lines, layout props and drawer rail', () => {
        expectTransform(
            transform,
            'Layout.vue',
            wrap(`
            <v-list two-line><v-list-item three-line /></v-list>
            <v-app-bar app clipped-left dense />
            <v-navigation-drawer app clipped mini-variant v-model="d" />
            <v-overlay absolute :value="o" />
            <v-tab href="#console">c</v-tab>
            `),
            wrap(`
            <v-list lines="two"><v-list-item lines="three" /></v-list>
            <v-app-bar density="compact" />
            <v-navigation-drawer rail v-model="d" />
            <v-overlay contained :model-value="o" />
            <v-tab value="console">c</v-tab>
            `)
        )
    })
})

describe('vuetify-template codemod: model and events', () => {
    it('moves :value and @input on dialogs, menus and tooltips to model-value', () => {
        expectTransform(
            transform,
            'Model.vue',
            wrap(`
            <v-dialog :value="show" @input="onDialog" max-width="400" />
            <v-menu :value="open" @input="open = $event"><span /></v-menu>
            <v-checkbox :input-value="checked" @change="toggle" />
            <v-list-item :input-value="active" />
            `),
            wrap(`
            <v-dialog :model-value="show" @update:model-value="onDialog" max-width="400" />
            <v-menu :model-value="open" @update:model-value="open = $event"><span /></v-menu>
            <v-checkbox :model-value="checked" @update:model-value="toggle" />
            <v-list-item :active="active" />
            `)
        )
    })

    it('maps @change on a slider to @end and reports the semantic change on text fields', () => {
        const result = expectTransform(
            transform,
            'Change.vue',
            wrap(`
            <v-slider v-model="v" @change="save" />
            <v-text-field v-model="t" @change="commit" />
            `),
            wrap(`
            <v-slider v-model="v" @end="save" />
            <v-text-field v-model="t" @update:model-value="commit" />
            `)
        )
        expect(rules(result)).toEqual(['vuetify-template/change'])
    })

    it('swaps the append family only when a Vuetify 2 only name is present', () => {
        expectTransform(
            transform,
            'Append.vue',
            wrap(`
            <v-text-field
                append-icon="mdi-eye"
                append-outer-icon="mdi-send"
                @click:append="toggle"
                @click:append-outer="send" />
            <v-text-field v-model="x">
                <template #append-outer><v-btn>go</v-btn></template>
                <template #append><v-icon>i</v-icon></template>
            </v-text-field>
            `),
            wrap(`
            <v-text-field
                append-inner-icon="mdi-eye"
                append-icon="mdi-send"
                @click:append-inner="toggle"
                @click:append="send" />
            <v-text-field v-model="x">
                <template #append><v-btn>go</v-btn></template>
                <template #append-inner><v-icon>i</v-icon></template>
            </v-text-field>
            `)
        )
    })

    it('reports a lone append-icon, because it cannot be told from Vuetify 3', () => {
        const source = wrap('<v-text-field append-icon="mdi-magnify" />')
        const result = transform(source, 'Lone.vue')
        expect(result.output).toBe(source)
        expect(rules(result)).toEqual(['vuetify-template/append'])
    })

    it('renames the snackbar #action slot and drops v-bind="attrs"', () => {
        expectTransform(
            transform,
            'Snack.vue',
            wrap(`
            <v-snackbar v-model="s">
                text
                <template #action="{ attrs }">
                    <v-btn text v-bind="attrs" @click="s = false">close</v-btn>
                </template>
            </v-snackbar>
            `),
            wrap(`
            <v-snackbar v-model="s">
                text
                <template #actions>
                    <v-btn variant="text" @click="s = false">close</v-btn>
                </template>
            </v-snackbar>
            `)
        )
    })
})

describe('vuetify-template codemod: classes', () => {
    it('converts color, emphasis, typography and background classes', () => {
        expect(rewriteClasses('red--text text--darken-2 caption')).toBe('text-red-darken-2 text-caption')
        expect(rewriteClasses('text--secondary body-2')).toBe('text-medium-emphasis text-body-2')
        expect(rewriteClasses('error--text')).toBe('text-error')
        expect(rewriteClasses('grey lighten-2 pa-2')).toBe('bg-grey-lighten-2 pa-2')
        expect(rewriteClasses('title headline overline')).toBe('text-h6 text-h5 text-overline')
        expect(rewriteClasses('text--disabled')).toBe('text-disabled')
    })

    it('leaves Vuetify 3 and unrelated classes alone', () => {
        expect(rewriteClasses('text-red-darken-2 text-caption d-flex px-2 theme--dark')).toBeNull()
    })

    it('rewrites static class attributes in a template, also on native tags', () => {
        expectTransform(
            transform,
            'Classes.vue',
            wrap('<div class="text--secondary caption"><v-icon class="red--text">x</v-icon></div>'),
            wrap('<div class="text-medium-emphasis text-caption"><v-icon class="text-red">x</v-icon></div>')
        )
    })
})
