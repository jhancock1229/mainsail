import { describe, expect, it } from 'vitest'
import { transform } from '../../scripts/vue3-codemods/vuetify-runtime-api.mjs'
import { expectTransform, rules } from './util'

// B0 finding C3: `this.$vuetify?.theme?.currentTheme?.warning` fell back to #ff8300 silently.
describe('vuetify-runtime-api codemod: optional chains', () => {
    it('rewrites optional-chained currentTheme reads and keeps every ?.', () => {
        expectTransform(
            transform,
            'App.vue',
            `
            <script lang="ts">
            export default class App {
                get warningColor(): string {
                    return this.$vuetify?.theme?.currentTheme?.warning?.toString() ?? '#ff8300'
                }
                get mixed(): string {
                    return this.$vuetify.theme?.currentTheme.primary
                }
            }
            </script>
            `,
            `
            <script lang="ts">
            export default class App {
                get warningColor(): string {
                    return this.$vuetify?.theme?.current?.colors?.warning?.toString() ?? '#ff8300'
                }
                get mixed(): string {
                    return this.$vuetify.theme?.current.colors.primary
                }
            }
            </script>
            `
        )
    })

    it('rewrites optional-chained breakpoint, dark and themes reads', () => {
        expectTransform(
            transform,
            'chains.ts',
            `
            const a = this.$vuetify?.breakpoint?.mdAndUp
            const b = this.$vuetify?.theme?.dark
            const c = this.$vuetify?.theme?.themes?.dark?.primary
            `,
            `
            const a = this.$vuetify?.display?.mdAndUp
            const b = this.$vuetify?.theme?.global?.current?.dark
            const c = this.$vuetify?.theme?.themes?.dark?.colors?.primary
            `
        )
    })

    it('reports an optional-chained currentTheme without a property', () => {
        const source = 'const t = this.$vuetify?.theme?.currentTheme\n'
        const result = transform(source, 'x.ts')
        expect(result.output).toBe(source)
        expect(rules(result)).toEqual(['vuetify-runtime-api/current-theme'])
    })
})
