/**
 * Calls handler with the current match and again whenever it changes, and returns a function that stops listening.
 * Safari before 14 has only the deprecated addListener, so both forms are supported (as App.vue does).
 */
export const listenToMedia = (query: string, handler: (matches: boolean) => void): (() => void) => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined

    const list = window.matchMedia(query)
    const onChange = (event: MediaQueryListEvent): void => handler(event.matches)

    handler(list.matches)

    if (list.addEventListener) {
        list.addEventListener('change', onChange)

        return () => list.removeEventListener('change', onChange)
    }

    list.addListener?.(onChange)

    return () => list.removeListener?.(onChange)
}
