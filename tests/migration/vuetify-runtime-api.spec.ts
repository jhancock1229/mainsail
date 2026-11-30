import { describe, expect, it } from 'vitest'
import { transform } from '../../scripts/vue3-codemods/vuetify-runtime-api.mjs'
import { expectTransform, rules } from './util'

describe('vuetify-runtime-api codemod', () => {
    it('renames $vuetify.breakpoint to $vuetify.display in script and template', () => {
        expectTransform(
            transform,
            'TheTopbar.vue',
            `
            <template>
                <div v-if="$vuetify.breakpoint.mdAndUp">wide</div>
            </template>
            <script lang="ts">
            export default class TheTopbar {
                get isMobile() {
                    return this.$vuetify.breakpoint.smAndDown || this.$vuetify.breakpoint.xs
                }
            }
            </script>
            `,
            `
            <template>
                <div v-if="$vuetify.display.mdAndUp">wide</div>
            </template>
            <script lang="ts">
            export default class TheTopbar {
                get isMobile() {
                    return this.$vuetify.display.smAndDown || this.$vuetify.display.xs
                }
            }
            </script>
            `
        )
    })

    it('rewrites theme.dark reads and reports writes', () => {
        const result = expectTransform(
            transform,
            'theme.ts',
            `
            export default class ThemeMixin {
                get isDark() {
                    return this.$vuetify.theme.dark
                }
                get same() {
                    return this.$vuetify.theme.dark === true
                }
                set(dark: boolean) {
                    this.$vuetify.theme.dark = dark
                }
            }
            `,
            `
            export default class ThemeMixin {
                get isDark() {
                    return this.$vuetify.theme.global.current.dark
                }
                get same() {
                    return this.$vuetify.theme.global.current.dark === true
                }
                set(dark: boolean) {
                    this.$vuetify.theme.dark = dark
                }
            }
            `
        )
        expect(rules(result)).toEqual(['vuetify-runtime-api/theme-write'])
        expect(result.report[0].line).toBe(9)
    })

    it('moves theme colors into .colors and currentTheme to current.colors', () => {
        expectTransform(
            transform,
            'App.vue',
            `
            <script lang="ts">
            export default {
                methods: {
                    apply(c: string) {
                        this.$vuetify.theme.themes.dark.primary = c
                        this.$vuetify.theme.themes.light.colors.secondary = c
                        return this.$vuetify.theme.currentTheme.warning
                    },
                },
            }
            </script>
            `,
            `
            <script lang="ts">
            export default {
                methods: {
                    apply(c: string) {
                        this.$vuetify.theme.themes.dark.colors.primary = c
                        this.$vuetify.theme.themes.light.colors.secondary = c
                        return this.$vuetify.theme.current.colors.warning
                    },
                },
            }
            </script>
            `
        )
    })

    it('reports vuetify.framework.theme in main.ts', () => {
        const source = 'vuetify.framework.theme.dark = true\n'
        const result = transform(source, 'main.ts')
        expect(result.output).toBe(source)
        expect(rules(result)).toEqual(['vuetify-runtime-api/framework-theme'])
    })

    it('leaves unrelated files alone', () => {
        const source = 'export const a = 1\n'
        expect(transform(source, 'a.ts')).toEqual({ output: source, report: [] })
    })
})
