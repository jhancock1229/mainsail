import { describe, expect, it } from 'vitest'
import { transform } from '../../scripts/vue3-codemods/class-components.mjs'
import { expectTransform, rules } from './util'

describe('class-components codemod', () => {
    it('converts the plan example: Mixins, toNative and beforeDestroy', () => {
        expectTransform(
            transform,
            'StatusPanel.vue',
            `
            <template><div /></template>
            <script lang="ts">
            import Component from 'vue-class-component'
            import { Mixins, Prop } from 'vue-property-decorator'
            import BaseMixin from '@/components/mixins/base'

            @Component({ components: { Panel } })
            export default class StatusPanel extends Mixins(BaseMixin) {
                @Prop({ type: String, required: true }) readonly name!: string
                beforeDestroy(): void {
                    /* cleanup */
                }
            }
            </script>
            `,
            `
            <template><div /></template>
            <script lang="ts">
            import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
            import BaseMixin from '@/components/mixins/base'

            @Component({ components: { Panel } })
            class StatusPanel extends mixins(BaseMixin) {
                @Prop({ type: String, required: true }) readonly name!: string
                beforeUnmount(): void {
                    /* cleanup */
                }
            }
            export default toNative(StatusPanel)
            </script>
            `
        )
    })

    it('converts a panel with two mixins, watchers and refs', () => {
        expectTransform(
            transform,
            'TemperaturePanel.vue',
            `
            <script lang="ts">
            import { Component, Mixins, Ref, Watch } from 'vue-property-decorator'
            import BaseMixin from '@/components/mixins/base'
            import ControlMixin from '@/components/mixins/control'

            @Component
            export default class TemperaturePanel extends Mixins(BaseMixin, ControlMixin) {
                @Ref('input') readonly input!: HTMLInputElement

                @Watch('value')
                onValue(): void {}

                destroyed() {
                    this.stop()
                }
            }
            </script>
            `,
            `
            <script lang="ts">
            import { Component, Watch, Ref, mixins, toNative } from 'vue-facing-decorator'
            import BaseMixin from '@/components/mixins/base'
            import ControlMixin from '@/components/mixins/control'

            @Component
            class TemperaturePanel extends mixins(BaseMixin, ControlMixin) {
                @Ref('input') readonly input!: HTMLInputElement

                @Watch('value')
                onValue(): void {}

                unmounted() {
                    this.stop()
                }
            }
            export default toNative(TemperaturePanel)
            </script>
            `
        )
    })

    it('keeps @VModel on a dialog and merges both old imports', () => {
        expectTransform(
            transform,
            'ConfirmDialog.vue',
            `
            <script lang="ts">
            import Component from 'vue-class-component'
            import { Mixins, Prop, VModel } from 'vue-property-decorator'
            import BaseMixin from '@/components/mixins/base'

            @Component
            export default class ConfirmDialog extends Mixins(BaseMixin) {
                @VModel({ type: Boolean }) showDialog!: boolean
                @Prop({ type: String, default: '' }) readonly title!: string
            }
            </script>
            `,
            `
            <script lang="ts">
            import { Component, Prop, VModel, mixins, toNative } from 'vue-facing-decorator'
            import BaseMixin from '@/components/mixins/base'

            @Component
            class ConfirmDialog extends mixins(BaseMixin) {
                @VModel({ type: Boolean }) showDialog!: boolean
                @Prop({ type: String, default: '' }) readonly title!: string
            }
            export default toNative(ConfirmDialog)
            </script>
            `
        )
    })

    it('leaves mixin classes in .ts files as plain decorated classes and takes Vue from the new package', () => {
        expectTransform(
            transform,
            'src/components/mixins/base.ts',
            `
            import Vue from 'vue'
            import Component from 'vue-class-component'

            @Component
            export default class BaseMixin extends Vue {
                beforeDestroy() {
                    this.cleanup()
                }
            }
            `,
            `
            import { Component, Vue } from 'vue-facing-decorator'

            @Component
            export default class BaseMixin extends Vue {
                beforeUnmount() {
                    this.cleanup()
                }
            }
            `
        )
    })

    it('renames hooks that are written inside the @Component options', () => {
        expectTransform(
            transform,
            'Hooked.vue',
            `
            <script lang="ts">
            import { Component, Mixins } from 'vue-property-decorator'

            @Component({
                beforeDestroy() {
                    window.removeEventListener('resize', this.onResize)
                },
            })
            export default class Hooked extends Mixins(BaseMixin) {}
            </script>
            `,
            `
            <script lang="ts">
            import { Component, mixins, toNative } from 'vue-facing-decorator'

            @Component({
                beforeUnmount() {
                    window.removeEventListener('resize', this.onResize)
                },
            })
            class Hooked extends mixins(BaseMixin) {}
            export default toNative(Hooked)
            </script>
            `
        )
    })

    it('adds extends Vue to a default class without a base', () => {
        expectTransform(
            transform,
            'Plain.vue',
            `
            <script lang="ts">
            import Component from 'vue-class-component'

            @Component
            export default class Plain {}
            </script>
            `,
            `
            <script lang="ts">
            import { Component, toNative, Vue } from 'vue-facing-decorator'

            @Component
            class Plain extends Vue {}
            export default toNative(Plain)
            </script>
            `
        )
    })

    it('reports @PropSync and imports that have no equivalent, and keeps them', () => {
        const result = transform(
            [
                '<script lang="ts">',
                "import { Component, Mixins, PropSync } from 'vue-property-decorator'",
                '',
                '@Component',
                'export default class CodeStream extends Mixins(BaseMixin) {',
                "    @PropSync('currentline', { type: Number }) syncedLine!: number",
                '}',
                '</script>',
                '',
            ].join('\n'),
            'CodeStream.vue'
        )
        expect(rules(result)).toContain('class-components/propsync')
        expect(rules(result)).toContain('class-components/unsupported')
        expect(result.output).toContain("import { Component, mixins, toNative } from 'vue-facing-decorator'")
        expect(result.output).toContain("import { PropSync } from 'vue-property-decorator'")
        expect(result.report.find((r) => r.rule === 'class-components/propsync')?.line).toBe(6)
    })

    it('reports a hook that cannot be renamed because the target exists', () => {
        const result = transform(
            [
                "import { Component, Vue } from 'vue-property-decorator'",
                '@Component',
                'export default class A extends Vue {',
                '    beforeDestroy() {}',
                '    beforeUnmount() {}',
                '}',
                '',
            ].join('\n'),
            'a.ts'
        )
        expect(rules(result)).toEqual(['class-components/lifecycle-clash'])
        expect(result.output).toContain('beforeDestroy() {}')
    })

    it('does not touch files that do not use the old packages', () => {
        const source = "import { ref } from 'vue'\nexport const a = ref(1)\n"
        expect(transform(source, 'a.ts')).toEqual({ output: source, report: [] })
    })
})
