import { describe, expect, it } from 'vitest'
import { transform } from '../../scripts/vue3-codemods/activator-slots.mjs'
import { expectTransform, rules } from './util'

describe('activator-slots codemod', () => {
    it('converts the common { on, attrs } pair', () => {
        expectTransform(
            transform,
            'TopbarMenu.vue',
            `
            <template>
                <v-menu :offset-y="true">
                    <template #activator="{ on, attrs }">
                        <v-btn
                            color="primary"
                            v-bind="attrs"
                            v-on="on"
                            @click="open = true">
                            <v-icon>{{ mdiCog }}</v-icon>
                        </v-btn>
                    </template>
                    <v-list />
                </v-menu>
            </template>
            `,
            `
            <template>
                <v-menu :offset-y="true">
                    <template #activator="{ props }">
                        <v-btn
                            color="primary"
                            v-bind="props"
                            @click="open = true">
                            <v-icon>{{ mdiCog }}</v-icon>
                        </v-btn>
                    </template>
                    <v-list />
                </v-menu>
            </template>
            `
        )
    })

    it('converts the long v-slot:activator form and { on } on its own', () => {
        expectTransform(
            transform,
            'Tip.vue',
            `
            <template>
                <v-tooltip top>
                    <template v-slot:activator="{ on }">
                        <span v-on="on">hover</span>
                    </template>
                    <span>tip</span>
                </v-tooltip>
            </template>
            `,
            `
            <template>
                <v-tooltip top>
                    <template v-slot:activator="{ props }">
                        <span v-bind="props">hover</span>
                    </template>
                    <span>tip</span>
                </v-tooltip>
            </template>
            `
        )
    })

    it('treats the { on, attr } typo as attrs and reports it', () => {
        const result = expectTransform(
            transform,
            'AfcPanelUnitHub.vue',
            `
            <template>
                <v-tooltip top>
                    <template #activator="{ on, attr }">
                        <v-icon v-bind="attr" v-on="on">{{ mdiInfo }}</v-icon>
                    </template>
                </v-tooltip>
            </template>
            `,
            `
            <template>
                <v-tooltip top>
                    <template #activator="{ props }">
                        <v-icon v-bind="props">{{ mdiInfo }}</v-icon>
                    </template>
                </v-tooltip>
            </template>
            `
        )
        expect(rules(result)).toEqual(['activator-slots/typo'])
    })

    it('handles a renamed binding', () => {
        expectTransform(
            transform,
            'Renamed.vue',
            `
            <template>
                <v-menu>
                    <template #activator="{ on: onMenu, attrs: menuAttrs }">
                        <v-btn v-bind="menuAttrs" v-on="onMenu">open</v-btn>
                    </template>
                </v-menu>
            </template>
            `,
            `
            <template>
                <v-menu>
                    <template #activator="{ props: menuProps }">
                        <v-btn v-bind="menuProps">open</v-btn>
                    </template>
                </v-menu>
            </template>
            `
        )
    })

    it('converts a tooltip nested in a menu activator (HistoryListPanel)', () => {
        const result = expectTransform(
            transform,
            'HistoryListPanel.vue',
            `
            <template>
                <v-menu :offset-y="true" :close-on-content-click="false">
                    <template #activator="{ on, attrs }">
                        <v-tooltip top>
                            <template #activator="{ on: onToolTip }">
                                <v-btn class="px-2 minwidth-0 ml-3" v-bind="attrs" v-on="{ ...on, ...onToolTip }">
                                    <v-icon>{{ mdiCog }}</v-icon>
                                </v-btn>
                            </template>
                            <span>{{ $t('History.Settings') }}</span>
                        </v-tooltip>
                    </template>
                    <v-list />
                </v-menu>
            </template>
            `,
            `
            <template>
                <v-menu :offset-y="true" :close-on-content-click="false">
                    <template #activator="{ props: menuProps }">
                        <v-tooltip top>
                            <template #activator="{ props: toolTipProps }">
                                <v-btn class="px-2 minwidth-0 ml-3" v-bind="{ ...menuProps, ...toolTipProps }">
                                    <v-icon>{{ mdiCog }}</v-icon>
                                </v-btn>
                            </template>
                            <span>{{ $t('History.Settings') }}</span>
                        </v-tooltip>
                    </template>
                    <v-list />
                </v-menu>
            </template>
            `
        )
        expect(rules(result)).toContain('activator-slots/merge')
    })

    it('does not rewrite names that an inner activator rebinds', () => {
        expectTransform(
            transform,
            'Shadow.vue',
            `
            <template>
                <v-menu>
                    <template #activator="{ on, attrs }">
                        <v-tooltip top>
                            <template #activator="{ on }">
                                <v-btn v-on="on">inner</v-btn>
                            </template>
                        </v-tooltip>
                        <v-btn v-bind="attrs" v-on="on">outer</v-btn>
                    </template>
                </v-menu>
            </template>
            `,
            `
            <template>
                <v-menu>
                    <template #activator="{ props: menuProps }">
                        <v-tooltip top>
                            <template #activator="{ props: tooltipProps }">
                                <v-btn v-bind="tooltipProps">inner</v-btn>
                            </template>
                        </v-tooltip>
                        <v-btn v-bind="menuProps">outer</v-btn>
                    </template>
                </v-menu>
            </template>
            `
        )
    })

    it('reports an activator scope that is not a destructure and leaves it alone', () => {
        const source = `<template>\n    <v-menu>\n        <template #activator="scope">\n            <v-btn v-on="scope.on" />\n        </template>\n    </v-menu>\n</template>\n`
        const result = transform(source, 'Scope.vue')
        expect(result.output).toBe(source)
        expect(rules(result)).toEqual(['activator-slots/scope'])
    })

    it('ignores files without activator slots and non-.vue files', () => {
        const source = '<template><div /></template>\n'
        expect(transform(source, 'a.vue')).toEqual({ output: source, report: [] })
    })
})
