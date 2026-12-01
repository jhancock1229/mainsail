// Polyfills for the browser floor (Safari 13 / iOS 13).
// Language and built-in polyfills (core-js) are injected by @vitejs/plugin-legacy, see vite.config.ts. This file adds
// the web APIs core-js does not cover. npm run check:browser-floor bundles and runs it in jsdom to see which APIs it
// installs, so keep its imports to npm packages (no `@/` aliases).
import ResizeObserverPolyfill from 'resize-observer-polyfill'

type Target = Record<string, unknown>

// ResizeObserver is missing before Safari 13.1. It is used by Vuetify, vue-echarts and the responsive-class directive.
export function installResizeObserver(win: Target): void {
    if (!('ResizeObserver' in win)) win.ResizeObserver = ResizeObserverPolyfill
}

// Blob.prototype.text() and arrayBuffer() arrive in Safari 14. Opening a file in the editor or the G-code viewer and
// importing a layout or a theme read files and downloads with them. Both decode like the native methods (UTF-8).
export function installBlobReaders(BlobClass: typeof Blob | undefined, FileReaderClass: typeof FileReader | undefined) {
    if (!BlobClass || !FileReaderClass) return
    const read = <T>(blob: Blob, start: (reader: FileReader) => void): Promise<T> =>
        new Promise((resolve, reject) => {
            const reader = new FileReaderClass()
            reader.onload = () => resolve(reader.result as T)
            reader.onerror = () => reject(reader.error)
            start(reader)
        })
    const proto = BlobClass.prototype as unknown as Target
    if (typeof proto.text !== 'function')
        proto.text = function (this: Blob): Promise<string> {
            return read(this, (reader) => reader.readAsText(this, 'utf-8'))
        }
    if (typeof proto.arrayBuffer !== 'function')
        proto.arrayBuffer = function (this: Blob): Promise<ArrayBuffer> {
            return read(this, (reader) => reader.readAsArrayBuffer(this))
        }
}

// MediaQueryList is an EventTarget only from Safari 14; before that it has just addListener/removeListener. Vuetify's
// theme (createVuetify) calls matchMedia(...).addEventListener('change', ...) without a check, so the app would not
// start. Only the 'change' event exists on MediaQueryList; listener options (once, signal) are not supported.
export function installMediaQueryListEvents(MediaQueryListClass: { prototype: MediaQueryList } | undefined): void {
    if (!MediaQueryListClass) return
    const proto = MediaQueryListClass.prototype as unknown as Target & {
        addListener: MediaQueryList['addListener']
        removeListener: MediaQueryList['removeListener']
    }
    if (typeof proto.addEventListener === 'function' || typeof proto.addListener !== 'function') return
    proto.addEventListener = function (this: MediaQueryList, type: string, listener: unknown): void {
        if (type === 'change' && typeof listener === 'function') this.addListener(listener as () => void)
    }
    proto.removeEventListener = function (this: MediaQueryList, type: string, listener: unknown): void {
        if (type === 'change' && typeof listener === 'function') this.removeListener(listener as () => void)
    }
}

// AbortSignal.timeout() arrives in Safari 16. Babylon.js (G-code viewer) passes it to addEventListener.
export function installAbortSignalTimeout(
    AbortSignalClass: typeof AbortSignal | undefined,
    AbortControllerClass: typeof AbortController | undefined
): void {
    if (!AbortSignalClass || !AbortControllerClass) return
    const statics = AbortSignalClass as unknown as Target
    if (typeof statics.timeout === 'function') return
    statics.timeout = (milliseconds: number): AbortSignal => {
        const controller = new AbortControllerClass()
        setTimeout(() => controller.abort(), milliseconds)
        return controller.signal
    }
}

if (typeof window !== 'undefined') {
    installResizeObserver(window as unknown as Target)
    installBlobReaders(window.Blob, window.FileReader)
    installMediaQueryListEvents(
        (window as unknown as { MediaQueryList?: { prototype: MediaQueryList } }).MediaQueryList
    )
    installAbortSignalTimeout(window.AbortSignal, window.AbortController)
}
