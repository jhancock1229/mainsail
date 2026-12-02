import { describe, expect, it } from 'vitest'
import { checkPaths, checkSource, declaredEmits } from '../../scripts/checks/check-emits.mjs'

type Finding = { line: number; event: string; message: string }
const events = (source: string) => (checkSource(source, 'A.vue') as Finding[]).map((f) => `${f.line}:${f.event}`)

const component = (decorator: string, body = '') =>
    [
        '<template>',
        '    <form @submit.prevent="submit"><button @click="$emit(\'click\')">x</button></form>',
        '</template>',
        '<script lang="ts">',
        "import { Component, VModel, Vue, toNative } from 'vue-facing-decorator'",
        decorator,
        'class A extends Vue {',
        body,
        "    submit() { this.$emit('submit', { name: 'x', value: 1 }) }",
        '}',
        'export default toNative(A)',
        '</script>',
    ].join('\n')

describe('check-emits', () => {
    it('reports events emitted from the template and the script without a declaration', () => {
        expect(events(component('@Component'))).toEqual(['2:click', '9:submit'])
    })

    it('accepts events declared in @Component({ emits })', () => {
        expect(events(component("@Component({ components: { B }, emits: ['submit', 'click'] })"))).toEqual([])
        expect(events(component("@Component({\n    emits: ['submit'],\n})"))).toEqual(['2:click'])
    })

    it('counts @VModel and @Emit as declarations', () => {
        expect([...declaredEmits('@VModel() declare value: string')]).toEqual(['update:modelValue'])
        expect([...declaredEmits("@VModel({ name: 'open' }) declare open: boolean")]).toEqual(['update:open'])
        expect([...declaredEmits("@Emit('done') finish() {}\n@Emit() close() {}")]).toEqual(['done', 'close'])
    })

    it('reports an event name that is not a string literal', () => {
        const source = '<template><div /></template>\n<script lang="ts">\nthis.$emit(name)\n</script>'
        expect((checkSource(source, 'A.vue') as Finding[]).map((f) => f.line)).toEqual([3])
    })

    // the guard itself: a component that emits an event without declaring it gets the parent's listener on its root
    // element too (NumberInput sent `SET_VELOCITY_LIMIT undefined=undefined` on Enter)
    it('finds no undeclared event in src', () => {
        expect(checkPaths(['src'])).toEqual([])
    })
})
