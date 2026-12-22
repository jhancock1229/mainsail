// Polyfills for the Safari 15.4 / iOS 15.4 floor. check:browser-floor bundles this file, so import npm packages only
// (no `@/` aliases). Add an API only when the build uses it unguarded (the check lists every use).

type Target = Record<string, unknown>

// Safari 16. Babylon.js (G-code viewer) passes it to addEventListener.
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
