import { describe, expect, it } from 'vitest'
import { transform } from '../../scripts/vue3-codemods/private-members.mjs'
import { expectTransform, rules } from './util'

// B0 finding D2: vue-tsc checks the template against the class, so a private member read there is TS2341.
describe('private-members codemod', () => {
    it('drops private / protected on members that the template uses and keeps the others', () => {
        const result = expectTransform(
            transform,
            'Panel.vue',
            `
            <template>
                <div :class="cls" @click="select(item)">
                    <span v-for="row in rows" :key="row.id">{{ label(row) }} {{ unused2 }}</span>
                    <slot :scope="slotScope">{{ $t(title) }}</slot>
                </div>
            </template>
            <script lang="ts">
            @Component
            class Panel extends Vue {
                private cls = 'a'
                private readonly rows: Row[] = []
                protected title = 'x'
                private slotScope = 1
                private unused = 1
                private unused2 = 2
                private async select(item: Item): Promise<void> {}
                private get item() {
                    return 1
                }
                private label(row: Row): string {
                    return row.name
                }
                private helper(): void {}
            }
            </script>
            `,
            `
            <template>
                <div :class="cls" @click="select(item)">
                    <span v-for="row in rows" :key="row.id">{{ label(row) }} {{ unused2 }}</span>
                    <slot :scope="slotScope">{{ $t(title) }}</slot>
                </div>
            </template>
            <script lang="ts">
            @Component
            class Panel extends Vue {
                cls = 'a'
                readonly rows: Row[] = []
                title = 'x'
                slotScope = 1
                private unused = 1
                unused2 = 2
                async select(item: Item): Promise<void> {}
                get item() {
                    return 1
                }
                label(row: Row): string {
                    return row.name
                }
                private helper(): void {}
            }
            </script>
            `
        )
        expect(rules(result)).toEqual(Array(8).fill('private-members/made-public'))
    })

    it('does not mistake a v-for or slot variable for a member', () => {
        const source = `
            <template>
                <v-list><v-list-item v-for="row in list" :key="row">{{ row }}</v-list-item></v-list>
                <my-comp v-slot="{ item }">{{ item }}</my-comp>
            </template>
            <script lang="ts">
            @Component
            class A extends Vue {
                private row = 1
                private item = 2
                private list = [1]
            }
            </script>
            `
        const { output, report } = transform(source.replace(/^\n/, ''), 'a.vue')
        expect(output).toContain('private row = 1')
        expect(output).toContain('private item = 2')
        expect(output).toContain('    list = [1]')
        expect(report.map((r) => r.message)).toEqual(['list: private dropped, the template uses it'])
    })

    it('only reports private members of decorated classes in .ts files (mixins): the consumers are unknown', () => {
        const source = `
            @Component
            export default class HistoryMixin extends Vue {
                private getStatusColor(): string {
                    return ''
                }
                protected fgColor = 'x'
                public shown = 1
            }

            class Plain {
                private secret = 1
            }
            `
        const result = transform(source, 'historyStats.ts')
        expect(result.output).toBe(source)
        expect(rules(result)).toEqual(['private-members/mixin', 'private-members/mixin'])
        expect(result.report.every((r) => r.severity === 'info')).toBe(true)
    })

    it('leaves static members, constructors and files without a template or private members alone', () => {
        const source = `
            <script lang="ts">
            @Component
            class A extends Vue {
                private static count = 1
                private constructor() {
                    super()
                }
            }
            </script>
            `
        expect(transform(source.replace(/^\n/, ''), 'a.vue').output).toBe(source.replace(/^\n/, ''))
        const none = '<template><div /></template>\n'
        expect(transform(none, 'none.vue')).toEqual({ output: none, report: [] })
    })
})
