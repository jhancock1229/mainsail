import { describe, expect, it, vi } from 'vitest'
import { CLOSE_CONTEXT_MENU, Emitter, EventBus } from '@/plugins/eventBus'

describe('event bus seam', () => {
    it('delivers emitted arguments to every handler in order', () => {
        const bus = new Emitter()
        const calls: string[] = []
        bus.on('x', (a: string, b: string) => calls.push(`1:${a}${b}`))
        bus.on('x', () => calls.push('2'))

        bus.emit('x', 'a', 'b')

        expect(calls).toEqual(['1:ab', '2'])
    })

    it('removes only the given handler with off', () => {
        const bus = new Emitter()
        const keep = vi.fn()
        const drop = vi.fn()
        bus.on('x', keep)
        bus.on('x', drop)

        bus.off('x', drop)
        bus.emit('x')

        expect(keep).toHaveBeenCalledTimes(1)
        expect(drop).not.toHaveBeenCalled()
    })

    it('removes all handlers of an event, or of every event, without a handler', () => {
        const bus = new Emitter()
        const a = vi.fn()
        const b = vi.fn()
        bus.on('a', a)
        bus.on('b', b)

        bus.off('a')
        bus.emit('a')
        bus.emit('b')
        expect(a).not.toHaveBeenCalled()
        expect(b).toHaveBeenCalledTimes(1)

        bus.off()
        bus.emit('b')
        expect(b).toHaveBeenCalledTimes(1)
    })

    it('supports arrays of event names', () => {
        const bus = new Emitter()
        const spy = vi.fn()
        bus.on(['a', 'b'], spy)

        bus.emit('a')
        bus.emit('b')
        bus.off(['a', 'b'], spy)
        bus.emit('a')

        expect(spy).toHaveBeenCalledTimes(2)
    })

    it('tolerates handlers that unsubscribe while emitting', () => {
        const bus = new Emitter()
        const second = vi.fn()
        const first = vi.fn(() => bus.off('x', first))
        bus.on('x', first)
        bus.on('x', second)

        bus.emit('x')

        expect(second).toHaveBeenCalledTimes(1)
    })

    it('ignores emits without handlers', () => {
        expect(() => new Emitter().emit('nobody')).not.toThrow()
    })

    it('keeps $on, $off and $emit as aliases on the shared bus', () => {
        const spy = vi.fn()

        EventBus.$on(CLOSE_CONTEXT_MENU, spy)
        EventBus.$emit(CLOSE_CONTEXT_MENU)
        EventBus.$off(CLOSE_CONTEXT_MENU, spy)
        EventBus.$emit(CLOSE_CONTEXT_MENU)

        expect(spy).toHaveBeenCalledTimes(1)
    })
})
