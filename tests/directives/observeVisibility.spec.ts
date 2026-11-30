// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Vue, { DirectiveBinding, DirectiveOptions } from 'vue'
import { ObserveVisibility, ObserveVisibilityValue } from '@/directives/observeVisibility'

type Callback = (entries: Partial<IntersectionObserverEntry>[]) => void

class FakeObserver {
    static instances: FakeObserver[] = []

    observe = vi.fn()
    disconnect = vi.fn()

    constructor(public callback: Callback) {
        FakeObserver.instances.push(this)
    }

    fire(isIntersecting: boolean) {
        this.callback([{ isIntersecting, intersectionRatio: isIntersecting ? 1 : 0 }])
    }
}

const binding = (value: ObserveVisibilityValue, oldValue?: ObserveVisibilityValue) =>
    ({ value, oldValue }) as DirectiveBinding<ObserveVisibilityValue>

describe('observeVisibility directive', () => {
    beforeEach(() => {
        FakeObserver.instances = []
        vi.stubGlobal('IntersectionObserver', FakeObserver)
    })

    afterEach(() => vi.unstubAllGlobals())

    it('has the Vue 2 and the Vue 3 hook names on the same functions', () => {
        expect(ObserveVisibility.beforeMount).toBe(ObserveVisibility.bind)
        expect(ObserveVisibility.updated).toBe(ObserveVisibility.update)
        expect(ObserveVisibility.unmounted).toBe(ObserveVisibility.unbind)
    })

    it('observes, reports changes and stops when used as a Vue 2 directive', async () => {
        const callback = vi.fn()
        const vm = new Vue({
            // Vue 2 types its bindings with an optional value, the directive with its own value type
            directives: { 'observe-visibility': ObserveVisibility as unknown as DirectiveOptions },
            data: () => ({ callback }),
            render(h) {
                return h('div', { directives: [{ name: 'observe-visibility', value: this.callback }] })
            },
        }).$mount()

        expect(FakeObserver.instances).toHaveLength(1)
        const observer = FakeObserver.instances[0]
        expect(observer.observe).not.toHaveBeenCalled()

        await Vue.nextTick()
        expect(observer.observe).toHaveBeenCalledWith(vm.$el)

        observer.fire(true)
        observer.fire(true)
        observer.fire(false)
        expect(callback.mock.calls.map(([visible]) => visible)).toEqual([true, false])

        vm.$destroy()
        expect(observer.disconnect).toHaveBeenCalled()
    })

    it('runs the same lifecycle through the Vue 3 hook names', async () => {
        const el = document.createElement('div')
        const first = vi.fn()
        const second = vi.fn()

        ObserveVisibility.beforeMount(el, binding(first))
        await Promise.resolve()
        expect(FakeObserver.instances[0].observe).toHaveBeenCalledWith(el)

        ObserveVisibility.updated(el, binding(second, first))
        expect(FakeObserver.instances[0].disconnect).toHaveBeenCalled()
        await Promise.resolve()

        const current = FakeObserver.instances[1]
        expect(current.observe).toHaveBeenCalledWith(el)
        current.fire(true)
        expect(second).toHaveBeenCalledWith(true, expect.anything())
        expect(first).not.toHaveBeenCalled()

        ObserveVisibility.unmounted(el)
        expect(current.disconnect).toHaveBeenCalled()
    })

    it('stops observing when the value becomes false and ignores an unchanged value', () => {
        const el = document.createElement('div')
        const callback = vi.fn()

        ObserveVisibility.bind(el, binding(callback))
        ObserveVisibility.update(el, binding(callback, callback))
        expect(FakeObserver.instances).toHaveLength(1)

        ObserveVisibility.update(el, binding(false, callback))
        expect(FakeObserver.instances[0].disconnect).toHaveBeenCalled()
    })
})
