// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref, withDirectives } from 'vue'
import { ResponsiveClass } from '@/directives/responsive-class'
import { mountComponent } from '../setup/mount'

class FakeResizeObserver {
    static instances: FakeResizeObserver[] = []

    observe = vi.fn()
    disconnect = vi.fn()

    constructor(public callback: (entries: Partial<ResizeObserverEntry>[]) => void) {
        FakeResizeObserver.instances.push(this)
    }

    resize(width: number) {
        this.callback([{ contentRect: { width } as DOMRectReadOnly }])
    }
}

type Conditions = Record<string, (rect: DOMRectReadOnly) => boolean>

const mountWith = (conditions: () => Conditions, show = ref(true)) =>
    mountComponent(
        defineComponent({
            render: () =>
                h(
                    'div',
                    show.value
                        ? [withDirectives(h('span', { class: 'target' }), [[ResponsiveClass, conditions()]])]
                        : []
                ),
        })
    )

describe('responsive-class directive', () => {
    beforeEach(() => {
        FakeResizeObserver.instances = []
        vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    })

    afterEach(() => vi.unstubAllGlobals())

    it('toggles the classes from the observed size', () => {
        const wrapper = mountWith(() => ({ wide: (rect) => rect.width > 100 }))
        const observer = FakeResizeObserver.instances[0]
        const target = wrapper.find('.target').element

        expect(observer.observe).toHaveBeenCalledWith(target)
        observer.resize(200)
        expect(target.classList.contains('wide')).toBe(true)

        wrapper.unmount()
    })

    it('disconnects the observer when the element is unmounted', async () => {
        const show = ref(true)
        const wrapper = mountWith(() => ({ wide: (rect) => rect.width > 100 }), show)
        const observer = FakeResizeObserver.instances[0]

        show.value = false
        await nextTick()

        expect(observer.disconnect).toHaveBeenCalledTimes(1)
        wrapper.unmount()
    })

    it('uses the conditions of the latest render', async () => {
        const limit = ref(100)
        // each render binds a new function that holds the limit of that render
        const wrapper = mountWith(() => {
            const current = limit.value
            return { wide: (rect) => rect.width > current }
        })
        const observer = FakeResizeObserver.instances[0]
        const target = wrapper.find('.target').element

        limit.value = 300
        await nextTick()
        observer.resize(200)

        expect(target.classList.contains('wide')).toBe(false)
        expect(FakeResizeObserver.instances).toHaveLength(1)

        wrapper.unmount()
    })
})
