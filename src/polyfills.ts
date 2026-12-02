// Polyfills for the browser floor (Safari 15.4 / iOS 15.4).
// Safari 15.4 has every language feature and web API that Mainsail and its dependencies call unguarded, except
// AbortSignal.timeout(), so this is the only polyfill and the build ships no core-js. npm run check:browser-floor
// bundles this file and runs it in jsdom to see which APIs it installs, so keep its imports to npm packages (no `@/`
// aliases). Before adding an API here, check that the build uses it unguarded (the check lists every use).

type Target = Record<string, unknown>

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
    installAbortSignalTimeout(window.AbortSignal, window.AbortController)
}
