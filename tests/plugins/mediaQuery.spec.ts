import { afterEach, describe, expect, it, vi } from 'vitest'
import { listenToMedia } from '@/plugins/mediaQuery'

type Listener = (event: MediaQueryListEvent) => void

const modern = (matches: boolean) => {
    const listeners = new Set<Listener>()
    const list = {
        matches,
        addEventListener: (_: string, listener: Listener) => listeners.add(listener),
        removeEventListener: (_: string, listener: Listener) => listeners.delete(listener),
    }

    return {
        list,
        listeners,
        fire: (value: boolean) => listeners.forEach((listener) => listener({ matches: value } as MediaQueryListEvent)),
    }
}

const legacy = (matches: boolean) => {
    const listeners = new Set<Listener>()
    const list = {
        matches,
        addListener: (listener: Listener) => listeners.add(listener),
        removeListener: (listener: Listener) => listeners.delete(listener),
    }

    return {
        list,
        listeners,
        fire: (value: boolean) => listeners.forEach((listener) => listener({ matches: value } as MediaQueryListEvent)),
    }
}

const stubWindow = (list: unknown) => vi.stubGlobal('window', { matchMedia: () => list })

afterEach(() => vi.unstubAllGlobals())

describe('listenToMedia', () => {
    it('reports the current match straight away and every change', () => {
        const media = modern(true)
        stubWindow(media.list)
        const seen: boolean[] = []

        listenToMedia('(max-width: 959px)', (matches) => seen.push(matches))
        media.fire(false)

        expect(seen).toEqual([true, false])
    })

    it('stops listening when the returned function is called', () => {
        const media = modern(false)
        stubWindow(media.list)

        const stop = listenToMedia('(max-width: 959px)', () => undefined)
        expect(media.listeners.size).toBe(1)
        stop()

        expect(media.listeners.size).toBe(0)
    })

    it('works on older Safari, which only has addListener', () => {
        const media = legacy(true)
        stubWindow(media.list)
        const seen: boolean[] = []

        const stop = listenToMedia('(max-width: 959px)', (matches) => seen.push(matches))
        media.fire(false)
        stop()

        expect(seen).toEqual([true, false])
        expect(media.listeners.size).toBe(0)
    })

    it('does nothing where matchMedia does not exist', () => {
        vi.stubGlobal('window', {})

        expect(() => listenToMedia('(max-width: 959px)', () => undefined)()).not.toThrow()
    })
})
