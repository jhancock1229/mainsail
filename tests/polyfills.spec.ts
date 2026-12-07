// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { installAbortSignalTimeout } from '@/polyfills'

describe('polyfills for the Safari 15.4 floor', () => {
    describe('AbortSignal.timeout (Safari 16)', () => {
        afterEach(() => {
            vi.useRealTimers()
        })

        it('aborts the signal after the delay', () => {
            vi.useFakeTimers()
            class OldAbortSignal {}
            installAbortSignalTimeout(OldAbortSignal as unknown as typeof AbortSignal, AbortController)
            const signal = (OldAbortSignal as unknown as typeof AbortSignal).timeout(3000)
            expect(signal.aborted).toBe(false)
            vi.advanceTimersByTime(3000)
            expect(signal.aborted).toBe(true)
        })

        it('keeps a native timeout', () => {
            const native = AbortSignal.timeout
            installAbortSignalTimeout(AbortSignal, AbortController)
            expect(AbortSignal.timeout).toBe(native)
        })

        it('does nothing without AbortSignal or AbortController', () => {
            expect(() => installAbortSignalTimeout(undefined, undefined)).not.toThrow()
        })
    })
})
