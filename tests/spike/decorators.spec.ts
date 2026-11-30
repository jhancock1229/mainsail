// @vitest-environment jsdom
// B0 spike: vue-facing-decorator 4 with legacy decorators through Vitest (Oxc transform).
import { describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { Component, Emit, Prop, Ref, VModel, Watch, mixins, toNative } from 'vue-facing-decorator'
import SpikeLevel2Mixin from '@/spike/mixins/spikeLevel2'
import { Debounce } from '@/plugins/debounce'

@Component
class OtherMixin extends SpikeLevel2Mixin {
    get otherFlag(): boolean {
        return this.level1Counter > 1
    }
}

@Component({
    render(this: Level3) {
        return h('div', [h('span', { ref: 'el' }, String(this.label)), `${this.count}/${this.level2Quadrupled}`])
    },
})
class Level3 extends mixins(OtherMixin) {
    @Prop({ type: String, required: true }) readonly label!: string
    @Prop({ type: Number, default: 0 }) declare readonly count: number
    @VModel({ type: Boolean }) open!: boolean
    @Ref() readonly el!: HTMLElement

    inheritedHits = 0
    countHits = 0
    debounced = 0
    unmountedCalled = false
    rulesBroken = [() => (this as unknown as { label: string }).label]

    @Watch('level1Doubled')
    onInherited(): void {
        this.inheritedHits++
    }

    @Watch('count', { immediate: true })
    onCount(): void {
        this.countHits++
    }

    @Emit('bumped')
    bump(): number {
        return this.count + 1
    }

    @Debounce(20)
    debouncedMethod(): void {
        this.debounced++
    }

    beforeUnmount(): void {
        this.unmountedCalled = true
    }
}
const Level3Native = toNative(Level3)

describe('vue-facing-decorator 4 under Vitest', () => {
    it('handles a 3-level chain, watchers on inherited getters, props, v-model, emit, ref and debounce', async () => {
        const wrapper = mount(Level3Native, { props: { label: 'L', count: 2, modelValue: false } })
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const vm = wrapper.vm as any

        expect(wrapper.text()).toBe('L2/0')
        expect(vm.countHits).toBe(1)
        expect(vm.el).toBeInstanceOf(HTMLElement)

        vm.bumpLevel1()
        await nextTick()
        expect(vm.level1Doubled).toBe(2)
        expect(vm.inheritedHits).toBe(1)
        expect(vm.level1Log).toEqual(['level1 watch 1'])
        expect(wrapper.text()).toBe('L2/4')

        vm.bump()
        expect(wrapper.emitted('bumped')?.[0]).toEqual([3])

        vm.open = true
        expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([true])

        await wrapper.setProps({ count: 5 })
        expect(vm.countHits).toBe(2)

        vi.useFakeTimers()
        vm.debouncedMethod()
        vm.debouncedMethod()
        vi.advanceTimersByTime(30)
        vi.useRealTimers()
        expect(vm.debounced).toBe(1)

        // field initializers run on a bare `new Level3()`, not on the component proxy
        expect(vm.rulesBroken[0]()).toBeUndefined()

        wrapper.unmount()
        expect(vm.unmountedCalled).toBe(true)
    })

    it('does not share data between instances', () => {
        const a = mount(Level3Native, { props: { label: 'a' } })
        const b = mount(Level3Native, { props: { label: 'b' } })
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ;(a.vm as any).level1Log.push('x')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        expect((b.vm as any).level1Log).toEqual([])
    })
})
