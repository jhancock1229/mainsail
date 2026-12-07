/**
 * Calls handler with the current match and again whenever it changes, and returns a function that stops listening.
 */
export const listenToMedia = (query: string, handler: (matches: boolean) => void): (() => void) => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined

    const list = window.matchMedia(query)
    const onChange = (event: MediaQueryListEvent): void => handler(event.matches)

    handler(list.matches)

    list.addEventListener('change', onChange)

    return () => list.removeEventListener('change', onChange)
}
