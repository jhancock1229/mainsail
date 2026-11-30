import { describe, expect, it } from 'vitest'
import { templateWrites, transform } from '../../scripts/vue3-codemods/class-field-this.mjs'
import { expectTransform, rules } from './util'

// B0 finding D1: vue-facing-decorator builds data() from a bare `new Class()`, so a field initialiser that uses
// `this` sees an object without $t, $store or the getters.
describe('class-field-this codemod', () => {
    it('turns a never-written rules array into a getter', () => {
        const result = expectTransform(
            transform,
            'RenameDialog.vue',
            `
            <template><v-text-field :rules="nameInputRules" /></template>
            <script lang="ts">
            import { Component, Mixins } from 'vue-facing-decorator'

            @Component
            class RenameDialog extends Mixins(BaseMixin) {
                name = ''

                nameInputRules = [
                    (value: string) => !!value || this.$t('Files.InvalidNameEmpty'),
                    (value: string) => !this.exists(value) || this.$t('Files.InvalidNameAlreadyExists'),
                ]

                exists(value: string) {
                    return this.files.includes(value)
                }
            }
            </script>
            `,
            `
            <template><v-text-field :rules="nameInputRules" /></template>
            <script lang="ts">
            import { Component, Mixins } from 'vue-facing-decorator'

            @Component
            class RenameDialog extends Mixins(BaseMixin) {
                name = ''

                get nameInputRules() {
                    return [
                        (value: string) => !!value || this.$t('Files.InvalidNameEmpty'),
                        (value: string) => !this.exists(value) || this.$t('Files.InvalidNameAlreadyExists'),
                    ]
                }

                exists(value: string) {
                    return this.files.includes(value)
                }
            }
            </script>
            `
        )
        expect(rules(result)).toEqual(['class-field-this/getter'])
    })

    it('handles an object of rules, an explicit type, access modifiers and comments inside the initialiser', () => {
        expectTransform(
            transform,
            'Form.vue',
            `
            <script lang="ts">
            @Component
            class Form extends Vue {
                private readonly rules: Rules = {
                    required: (v: string) => v !== '' || this.$t('required'),

                    // keep this comment
                    unique: (v: string) => !this.exists(v) || 'taken',
                }
            }
            </script>
            `,
            `
            <script lang="ts">
            @Component
            class Form extends Vue {
                private get rules(): Rules {
                    return {
                        required: (v: string) => v !== '' || this.$t('required'),

                        // keep this comment
                        unique: (v: string) => !this.exists(v) || 'taken',
                    }
                }
            }
            </script>
            `
        )
    })

    it('moves a field that a method writes into created() and keeps a neutral value as the data field', () => {
        const result = expectTransform(
            transform,
            'App.vue',
            `
            <script lang="ts">
            @Component
            class App extends Vue {
                query: MediaQueryList | null = window.matchMedia?.('(prefers-color-scheme: dark)') ?? null
                systemPrefersDark = this.query?.matches ?? true

                get mode() {
                    return this.$store.state.mode
                }

                onChange(event: MediaQueryListEvent): void {
                    this.systemPrefersDark = event.matches
                }
            }
            </script>
            `,
            `
            <script lang="ts">
            @Component
            class App extends Vue {
                query: MediaQueryList | null = window.matchMedia?.('(prefers-color-scheme: dark)') ?? null
                systemPrefersDark = false

                created(): void {
                    this.systemPrefersDark = this.query?.matches ?? true
                }

                get mode() {
                    return this.$store.state.mode
                }

                onChange(event: MediaQueryListEvent): void {
                    this.systemPrefersDark = event.matches
                }
            }
            </script>
            `
        )
        expect(rules(result)).toEqual(['class-field-this/created'])
    })

    it('adds the assignment to the start of an existing created() and keeps field order', () => {
        expectTransform(
            transform,
            'Two.vue',
            `
            <script lang="ts">
            @Component
            class Two extends Vue {
                first: string = this.$store.state.name
                second: number[] = this.compute()

                created(): void {
                    this.load()
                }

                compute() {
                    this.second.push(1)
                    this.first = 'x'
                    return []
                }
            }
            </script>
            `,
            `
            <script lang="ts">
            @Component
            class Two extends Vue {
                first: string = ''
                second: number[] = []

                created(): void {
                    this.first = this.$store.state.name
                    this.second = this.compute()
                    this.load()
                }

                compute() {
                    this.second.push(1)
                    this.first = 'x'
                    return []
                }
            }
            </script>
            `
        )
    })

    it('treats v-model, .sync, ++ and mutating calls in the template as writes', () => {
        expect(templateWrites('<v-select v-model="quality" />', 'quality')).toBe(true)
        expect(templateWrites('<x v-model.trim="quality.value" />', 'quality')).toBe(true)
        expect(templateWrites('<x :a.sync="quality" />', 'quality')).toBe(true)
        expect(templateWrites('<x @click="quality = 2" />', 'quality')).toBe(true)
        expect(templateWrites('<x @click="quality += 2" />', 'quality')).toBe(true)
        expect(templateWrites('<x @click="quality++" />', 'quality')).toBe(true)
        expect(templateWrites('<x @click="list.push(1)" />', 'list')).toBe(true)
        expect(templateWrites('<x @click="obj.a = 1" />', 'obj')).toBe(true)
        // reads, comparisons and attributes that merely share the name are not writes
        expect(templateWrites('<x :rules="rules.count" />', 'rules')).toBe(false)
        expect(templateWrites('<x :rules="rules" :other="a === rules" />', 'rules')).toBe(false)
        expect(templateWrites('<x @click="go(quality)" v-if="quality == 1" />', 'quality')).toBe(false)
        expect(templateWrites('<x :a="quality => 1" />', 'quality')).toBe(false)
        expect(templateWrites('<x v-model="other.quality" />', 'quality')).toBe(false)
    })

    it('moves a field to created() when the template v-models it, and flags what it cannot type', () => {
        const result = expectTransform(
            transform,
            'Viewer.vue',
            `
            <template><v-select v-model="renderQuality" :items="renderQualities" /></template>
            <script lang="ts">
            @Component
            class Viewer extends Vue {
                renderQuality = this.renderQualities[2]

                get renderQualities() {
                    return [{ text: this.$t('a'), value: 1 }]
                }
            }
            </script>
            `,
            `
            <template><v-select v-model="renderQuality" :items="renderQualities" /></template>
            <script lang="ts">
            @Component
            class Viewer extends Vue {
                renderQuality: any = undefined

                created(): void {
                    this.renderQuality = this.renderQualities[2]
                }

                get renderQualities() {
                    return [{ text: this.$t('a'), value: 1 }]
                }
            }
            </script>
            `
        )
        expect(rules(result)).toEqual(['class-field-this/untyped', 'class-field-this/created'])
        expect(result.report.find((r) => r.rule === 'class-field-this/untyped')!.severity).toBe('manual')
    })

    it('converts computed({ get, set }) stored as a field into an accessor pair and drops the unused import', () => {
        expectTransform(
            transform,
            'CheckboxList.vue',
            `
            <script lang="ts">
            import { Component, Mixins } from 'vue-facing-decorator'
            import { computed } from 'vue'

            @Component
            class CheckboxList extends Mixins(BaseMixin) {
                selectedCheckboxes: string[] = []
                selectAllModel = computed<boolean>({
                    get: this.getSelectAll,
                    set: this.setSelectAll,
                })

                getSelectAll(): boolean {
                    return this.selectedCheckboxes.length > 0
                }

                setSelectAll(state: boolean) {
                    this.selectedCheckboxes = state ? ['a'] : []
                }
            }
            </script>
            `,
            `
            <script lang="ts">
            import { Component, Mixins } from 'vue-facing-decorator'

            @Component
            class CheckboxList extends Mixins(BaseMixin) {
                selectedCheckboxes: string[] = []
                get selectAllModel(): boolean {
                    return this.getSelectAll()
                }

                set selectAllModel(value: boolean) {
                    this.setSelectAll(value)
                }

                getSelectAll(): boolean {
                    return this.selectedCheckboxes.length > 0
                }

                setSelectAll(state: boolean) {
                    this.selectedCheckboxes = state ? ['a'] : []
                }
            }
            </script>
            `
        )
    })

    it('keeps the computed import when something else still uses it, and reports other computed() fields', () => {
        const source = `
            import { computed } from 'vue'

            @Component
            class A extends Vue {
                total = computed(() => this.count * 2)
                other() {
                    return computed(() => 1)
                }
            }
            `
        const result = transform(source, 'a.ts')
        expect(result.output).toBe(source)
        expect(rules(result)).toEqual(['class-field-this/computed-unsupported'])
    })

    it('leaves fields that do not use the component this alone', () => {
        const source = `
            @Component
            class Safe extends Vue {
                plain = 1
                list = [1, 2, 3]
                handler = function () {
                    return this.x
                }
                nested = { run() { return this.y } }
                static shared = [() => this]
                @Provide('a') provided = [() => this.$t('x')]
                method() {
                    return () => this.$t('x')
                }
            }
            `
        const result = transform(source, 'safe.ts')
        expect(result.output).toBe(source)
        expect(rules(result)).toEqual(['class-field-this/decorated'])
    })

    it('ignores classes without @Component and files without this', () => {
        const plain = 'class Plain {\n    rules = [() => this.$t("x")]\n}\n'
        expect(transform(plain, 'plain.ts')).toEqual({ output: plain, report: [] })
        const none = 'export const a = 1\n'
        expect(transform(none, 'none.ts')).toEqual({ output: none, report: [] })
    })
})
