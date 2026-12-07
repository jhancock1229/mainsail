// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref, withDirectives } from 'vue'
import { Longpress } from '@/directives/longpress'
import { mountComponent } from '../setup/mount'

const touch = (el: Element, type: string, x = 5, y = 5) => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] })
    el.dispatchEvent(event)
}

const mountWith = (value: () => unknown, show = ref(true)) =>
    mountComponent(
        defineComponent({
            render: () =>
                h(
                    'div',
                    show.value ? [withDirectives(h('span', { class: 'target' }), [[Longpress, value(), '600']])] : []
                ),
        })
    )

describe('longpress directive', () => {
    let added: unknown[][]
    let removed: unknown[][]

    beforeEach(() => {
        vi.useFakeTimers()
        added = []
        removed = []
        const add = document.addEventListener.bind(document)
        const remove = document.removeEventListener.bind(document)
        vi.spyOn(document, 'addEventListener').mockImplementation((...args: Parameters<typeof add>) => {
            added.push(args)
            add(...args)
        })
        vi.spyOn(document, 'removeEventListener').mockImplementation((...args: Parameters<typeof remove>) => {
            removed.push(args)
            remove(...args)
        })
    })

    afterEach(() => {
        vi.restoreAllMocks()
        vi.useRealTimers()
    })

    it('runs the handler after the delay', () => {
        const handler = vi.fn()
        const wrapper = mountWith(() => handler)

        touch(wrapper.find('.target').element, 'touchstart')
        vi.advanceTimersByTime(599)
        expect(handler).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(handler).toHaveBeenCalledTimes(1)
        expect(handler.mock.calls[0][0]).toMatchObject({ clientX: 5, clientY: 5 })

        wrapper.unmount()
    })

    it('removes the document scroll listener and the element listeners when the element is unmounted', async () => {
        const show = ref(true)
        const wrapper = mountWith(() => vi.fn(), show)
        const target = wrapper.find('.target').element
        const elementRemove = vi.spyOn(target, 'removeEventListener')

        const scroll = added.filter(([type]) => type === 'scroll')
        expect(scroll).toHaveLength(1)

        show.value = false
        await nextTick()

        expect(removed.filter(([type]) => type === 'scroll').map(([, listener]) => listener)).toEqual([scroll[0][1]])
        expect(elementRemove.mock.calls.map(([type]) => type).sort()).toEqual(
            ['dragstart', 'touchcancel', 'touchend', 'touchmove', 'touchstart'].sort()
        )

        wrapper.unmount()
    })

    it('adds the document scroll listener once per element, not once per render', async () => {
        const current = ref(0)
        const wrapper = mountWith(() => [vi.fn(), current.value][0])

        current.value++
        await nextTick()
        current.value++
        await nextTick()

        expect(added.filter(([type]) => type === 'scroll')).toHaveLength(1)
        wrapper.unmount()
        expect(removed.filter(([type]) => type === 'scroll')).toHaveLength(1)
    })

    it('does not run the handler of a press that was pending when the element was unmounted', async () => {
        const show = ref(true)
        const handler = vi.fn()
        const wrapper = mountWith(() => handler, show)

        touch(wrapper.find('.target').element, 'touchstart')
        expect(document.body.getAttribute('style')).toContain('user-select: none')
        show.value = false
        await nextTick()
        vi.advanceTimersByTime(2000)

        expect(handler).not.toHaveBeenCalled()
        expect(document.body.getAttribute('style')).toBe('')

        wrapper.unmount()
    })

    it('calls the handler of the latest render', async () => {
        const first = vi.fn()
        const second = vi.fn()
        const current = ref<(...args: unknown[]) => void>(first)
        const wrapper = mountWith(() => current.value)

        current.value = second
        await nextTick()
        touch(wrapper.find('.target').element, 'touchstart')
        vi.advanceTimersByTime(600)

        expect(first).not.toHaveBeenCalled()
        expect(second).toHaveBeenCalledTimes(1)

        wrapper.unmount()
    })

    it('passes the args of the latest render to a { handler, args } binding', async () => {
        const handler = vi.fn()
        const item = ref('first')
        const wrapper = mountWith(() => ({ handler, args: [item.value] }))

        item.value = 'second'
        await nextTick()
        touch(wrapper.find('.target').element, 'touchstart')
        vi.advanceTimersByTime(600)

        expect(handler).toHaveBeenCalledTimes(1)
        expect(handler.mock.calls[0][1]).toBe('second')

        wrapper.unmount()
    })
})
