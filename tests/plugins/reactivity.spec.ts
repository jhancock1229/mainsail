import { describe, expect, it, vi } from 'vitest'
import Vue from 'vue'
import { del, set } from '@/plugins/reactivity'

// Watches an expression and records how often it fires (sync, so no ticks needed).
const watch = (expression: () => unknown) => {
    const spy = vi.fn()
    new Vue().$watch(expression, spy, { sync: true } as never)

    return spy
}

describe('reactivity seam', () => {
    it('adds a new key reactively', () => {
        const state = Vue.observable({ items: {} as Record<string, number> })
        const spy = watch(() => state.items.a)

        set(state.items, 'a', 1)

        expect(state.items.a).toBe(1)
        expect(spy).toHaveBeenCalledTimes(1)
    })

    it('returns the value that was set', () => {
        expect(set({} as Record<string, number>, 'a', 5)).toBe(5)
    })

    it('replaces array items reactively', () => {
        const state = Vue.observable({ list: [1, 2, 3] })
        const spy = watch(() => state.list.join(','))

        set(state.list, 1, 9)

        expect(state.list).toEqual([1, 9, 3])
        expect(spy).toHaveBeenCalledTimes(1)
    })

    it('deletes a key reactively', () => {
        const state = Vue.observable({ items: { a: 1, b: 2 } as Record<string, number> })
        const spy = watch(() => Object.keys(state.items).join(','))

        del(state.items, 'a')

        expect('a' in state.items).toBe(false)
        expect(spy).toHaveBeenCalledTimes(1)
    })

    it('removes array items by index', () => {
        const state = Vue.observable({ list: [1, 2, 3] })

        del(state.list, 0)

        expect(state.list).toEqual([2, 3])
    })
})
