import type { PartialOptions } from 'overlayscrollbars'

export type OverlayScrollbarsLegacyOptions = {
    overflowBehavior?: { x?: string; y?: string }
}

export type OverlayScrollbarsInput = PartialOptions & OverlayScrollbarsLegacyOptions

export interface ScrollToTarget {
    x?: string | number
    y?: string | number
}

export function isSafariTouch(): boolean {
    if (typeof navigator === 'undefined' || typeof window === 'undefined') return false

    const isSafari = navigator.userAgent.includes('Safari') && navigator.userAgent.search('Chrome') === -1
    const isTouch = 'ontouchstart' in window || (navigator.maxTouchPoints > 0 && navigator.maxTouchPoints !== 256)

    return isSafari && isTouch
}

/** The defaults every overlay-scrollbars instance had under overlayscrollbars-vue (set in main.ts). */
export function overlayScrollbarsDefaults(safariTouch = isSafariTouch()): PartialOptions {
    return {
        scrollbars: {
            theme: 'os-theme-light',
            visibility: 'auto',
            autoHide: safariTouch ? 'scroll' : 'move',
        },
    }
}

/**
 * Builds the options for OverlayScrollbars 2. The 1.x key `overflowBehavior` (the only per-use option in Mainsail)
 * becomes `overflow`.
 */
export function mapOverlayScrollbarsOptions(
    options: OverlayScrollbarsInput = {},
    safariTouch = isSafariTouch()
): PartialOptions {
    const { overflowBehavior, ...rest } = options
    const defaults = overlayScrollbarsDefaults(safariTouch)
    const overflow: NonNullable<PartialOptions['overflow']> = { ...rest.overflow }
    const toOverflow = (value?: string) => (value === 'hidden' || value === 'scroll' ? value : undefined)

    if (overflowBehavior) {
        const x = toOverflow(overflowBehavior.x)
        const y = toOverflow(overflowBehavior.y)
        if (x) overflow.x = x
        if (y) overflow.y = y
    }

    return {
        ...defaults,
        ...rest,
        overflow,
        scrollbars: { ...defaults.scrollbars, ...rest.scrollbars },
    }
}

/** Resolves a scroll target ('0%', '100%', or pixels) against the scrollable distance. */
export function resolveScrollOffset(value: string | number, max: number): number {
    if (typeof value === 'number') return value

    const match = /^\s*(-?\d+(?:\.\d+)?)\s*%\s*$/.exec(value)
    if (match) return (max * parseFloat(match[1])) / 100

    const px = parseFloat(value)

    return Number.isNaN(px) ? 0 : px
}
