// Polyfills for the browser floor (Safari 13 / iOS 13).
// Language and built-in polyfills (core-js) are injected by @vitejs/plugin-legacy, see vite.config.ts.
import ResizeObserverPolyfill from 'resize-observer-polyfill'

// ResizeObserver is missing before Safari 13.1. It is used by Vuetify, vue-echarts and the responsive-class directive.
if (typeof window !== 'undefined' && !('ResizeObserver' in window)) {
    ;(window as unknown as { ResizeObserver: typeof ResizeObserverPolyfill }).ResizeObserver = ResizeObserverPolyfill
}
