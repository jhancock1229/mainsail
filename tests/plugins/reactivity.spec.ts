import { describe, expect, it, vi } from 'vitest'
import { isProxy, reactive, readonly, shallowReactive, watch as vueWatch } from 'vue'
import { cloneState, del, set } from '@/plugins/reactivity'

// Watches an expression and records how often it fires (sync, so no ticks needed).
const watch = (expression: () => unknown) => {
    const spy = vi.fn()
    vueWatch(expression, spy, { flush: 'sync' })

    return spy
}

describe('reactivity seam', () => {
    it('adds a new key reactively', () => {
        const state = reactive({ items: {} as Record<string, number> })
        const spy = watch(() => state.items.a)

        set(state.items, 'a', 1)

        expect(state.items.a).toBe(1)
        expect(spy).toHaveBeenCalledTimes(1)
    })

    it('returns the value that was set', () => {
        expect(set({} as Record<string, number>, 'a', 5)).toBe(5)
    })

    it('replaces array items reactively', () => {
        const state = reactive({ list: [1, 2, 3] })
        const spy = watch(() => state.list.join(','))

        set(state.list, 1, 9)

        expect(state.list).toEqual([1, 9, 3])
        expect(spy).toHaveBeenCalledTimes(1)
    })

    it('deletes a key reactively', () => {
        const state = reactive({ items: { a: 1, b: 2 } as Record<string, number> })
        const spy = watch(() => Object.keys(state.items).join(','))

        del(state.items, 'a')

        expect('a' in state.items).toBe(false)
        expect(spy).toHaveBeenCalledTimes(1)
    })

    it('removes array items by index', () => {
        const state = reactive({ list: [1, 2, 3] })

        del(state.list, 0)

        expect(state.list).toEqual([2, 3])
    })
})

describe('cloneState', () => {
    // structuredClone() throws a DataCloneError on a Vue proxy: editing a temperature preset failed with it
    it('copies reactive state, which structuredClone() refuses', () => {
        const preset = reactive({ id: 'a', name: 'PLA', values: { extruder: { bool: true, value: 210 } }, list: [1] })
        expect(() => structuredClone(preset)).toThrow()

        const copy = cloneState(preset)

        expect(copy).toEqual({ id: 'a', name: 'PLA', values: { extruder: { bool: true, value: 210 } }, list: [1] })
        expect(isProxy(copy)).toBe(false)
        copy.values.extruder.value = 0
        copy.list.push(2)
        expect(preset.values.extruder.value).toBe(210)
        expect(preset.list).toEqual([1])
    })

    it('unwraps proxies nested in raw objects', () => {
        const state = shallowReactive({ inner: readonly(reactive({ a: [1, { b: 2 }] })) })

        expect(cloneState(state)).toEqual({ inner: { a: [1, { b: 2 }] } })
    })

    it('keeps null and primitive values', () => {
        expect(cloneState(reactive({ id: null, n: 1, s: 'x', b: false }))).toEqual({ id: null, n: 1, s: 'x', b: false })
    })
})
