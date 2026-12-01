// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    installAbortSignalTimeout,
    installBlobReaders,
    installMediaQueryListEvents,
    installResizeObserver,
} from '@/polyfills'

describe('polyfills for the Safari 13 floor', () => {
    describe('Blob.prototype.text and arrayBuffer (Safari 14)', () => {
        // a Blob class without the Safari 14 methods, backed by jsdom's Blob so FileReader can read it
        const makeBlobClass = () => {
            class OldBlob extends Blob {}
            Object.defineProperty(OldBlob.prototype, 'text', { value: undefined, writable: true, configurable: true })
            Object.defineProperty(OldBlob.prototype, 'arrayBuffer', {
                value: undefined,
                writable: true,
                configurable: true,
            })
            return OldBlob
        }

        it('reads text as UTF-8, like the native method', async () => {
            const OldBlob = makeBlobClass()
            installBlobReaders(OldBlob, FileReader)
            const blob = new OldBlob(['{"name":"Grüße ✓"}'], { type: 'text/plain;charset=iso-8859-1' })
            await expect(blob.text()).resolves.toBe('{"name":"Grüße ✓"}')
        })

        it('reads an ArrayBuffer', async () => {
            const OldBlob = makeBlobClass()
            installBlobReaders(OldBlob, FileReader)
            const buffer = await new OldBlob([new Uint8Array([1, 2, 3])]).arrayBuffer()
            expect(Array.from(new Uint8Array(buffer))).toEqual([1, 2, 3])
        })

        it('rejects when the reader fails', async () => {
            const OldBlob = makeBlobClass()
            class FailingReader {
                error = new Error('read failed')
                onerror: (() => void) | null = null
                onload: (() => void) | null = null
                readAsText() {
                    setTimeout(() => this.onerror?.())
                }
            }
            installBlobReaders(OldBlob, FailingReader as unknown as typeof FileReader)
            await expect(new OldBlob(['x']).text()).rejects.toThrow('read failed')
        })

        it('keeps native methods', () => {
            class NewBlob extends Blob {}
            const native = NewBlob.prototype.text
            installBlobReaders(NewBlob, FileReader)
            expect(NewBlob.prototype.text).toBe(native)
        })

        it('does nothing without Blob or FileReader', () => {
            expect(() => installBlobReaders(undefined, undefined)).not.toThrow()
        })
    })

    describe('MediaQueryList.addEventListener (Safari 14)', () => {
        const makeOldMediaQueryList = () => {
            const listeners = new Set<(event: { matches: boolean }) => void>()
            class OldMediaQueryList {
                matches = false
                addListener(listener: (event: { matches: boolean }) => void) {
                    listeners.add(listener)
                }
                removeListener(listener: (event: { matches: boolean }) => void) {
                    listeners.delete(listener)
                }
            }
            return { OldMediaQueryList, listeners }
        }

        it('maps the change event to addListener and removeListener', () => {
            const { OldMediaQueryList, listeners } = makeOldMediaQueryList()
            installMediaQueryListEvents(OldMediaQueryList as unknown as { prototype: MediaQueryList })
            const list = new OldMediaQueryList() as unknown as MediaQueryList
            const handler = vi.fn()

            list.addEventListener('change', handler, { passive: true })
            expect(listeners.size).toBe(1)
            for (const listener of listeners) listener({ matches: true })
            expect(handler).toHaveBeenCalledWith({ matches: true })

            list.removeEventListener('change', handler)
            expect(listeners.size).toBe(0)
        })

        it('ignores other events and listener objects', () => {
            const { OldMediaQueryList, listeners } = makeOldMediaQueryList()
            installMediaQueryListEvents(OldMediaQueryList as unknown as { prototype: MediaQueryList })
            const list = new OldMediaQueryList() as unknown as MediaQueryList
            list.addEventListener('other' as 'change', vi.fn())
            list.addEventListener('change', { handleEvent: vi.fn() })
            expect(listeners.size).toBe(0)
        })

        it('keeps a native addEventListener', () => {
            class NewMediaQueryList extends EventTarget {
                addListener() {}
            }
            const native = NewMediaQueryList.prototype.addEventListener
            installMediaQueryListEvents(NewMediaQueryList as unknown as { prototype: MediaQueryList })
            expect(NewMediaQueryList.prototype.addEventListener).toBe(native)
            expect(() => installMediaQueryListEvents(undefined)).not.toThrow()
        })
    })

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
    })

    describe('ResizeObserver (Safari 13.1)', () => {
        it('installs the polyfill only when it is missing', () => {
            const win: Record<string, unknown> = {}
            installResizeObserver(win)
            expect(typeof win.ResizeObserver).toBe('function')

            const native = function NativeResizeObserver() {}
            const withNative: Record<string, unknown> = { ResizeObserver: native }
            installResizeObserver(withNative)
            expect(withNative.ResizeObserver).toBe(native)
        })
    })
})
