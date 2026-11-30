import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Debounce } from '@/plugins/debounce'

class Target {
    calls: unknown[][] = []

    @Debounce(100)
    plain(...args: unknown[]) {
        this.calls.push(args)
    }

    @Debounce({ time: 50 })
    withOptions(value: string) {
        this.calls.push([value])
    }
}

describe('Debounce', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('calls once with the last arguments after the delay', () => {
        const target = new Target()
        target.plain(1)
        target.plain(2)
        target.plain(3)

        vi.advanceTimersByTime(99)
        expect(target.calls).toEqual([])
        vi.advanceTimersByTime(1)
        expect(target.calls).toEqual([[3]])
    })

    it('accepts the { time } option form', () => {
        const target = new Target()
        target.withOptions('a')
        vi.advanceTimersByTime(50)
        expect(target.calls).toEqual([['a']])
    })

    it('debounces per instance', () => {
        const a = new Target()
        const b = new Target()
        a.plain('a')
        b.plain('b')
        a.plain('a2')

        vi.advanceTimersByTime(100)
        expect(a.calls).toEqual([['a2']])
        expect(b.calls).toEqual([['b']])
    })

    it('runs with this bound to the calling instance', () => {
        const a = new Target()
        const b = new Target()
        a.plain('x')
        vi.advanceTimersByTime(100)
        expect(a.calls).toHaveLength(1)
        expect(b.calls).toHaveLength(0)
    })

    it('can fire again after a call went through', () => {
        const target = new Target()
        target.plain(1)
        vi.advanceTimersByTime(100)
        target.plain(2)
        vi.advanceTimersByTime(100)
        expect(target.calls).toEqual([[1], [2]])
    })

    it('throws when used on something other than a method', () => {
        expect(() => Debounce(10)({}, 'prop', { value: 1 })).toThrow()
    })
})
