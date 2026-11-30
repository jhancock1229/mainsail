import { DirectiveBinding, nextTick } from 'vue'

type VisibilityCallback = (isVisible: boolean, entry: IntersectionObserverEntry) => void

export interface ObserveVisibilityOptions {
    callback: VisibilityCallback
    intersection?: IntersectionObserverInit
    /** Stop observing after the element became visible once. */
    once?: boolean
    /** Throttle the callback (ms). */
    throttle?: number
    throttleOptions?: { leading?: 'visible' | 'hidden' | 'both' }
}

export type ObserveVisibilityValue = VisibilityCallback | ObserveVisibilityOptions | false | null | undefined

type ObservedElement = HTMLElement & { _observeVisibilityState?: VisibilityState }

function throttle(callback: VisibilityCallback, options: ObserveVisibilityOptions) {
    const delay = options.throttle ?? 0
    const leading = options.throttleOptions?.leading
    let timeout: ReturnType<typeof setTimeout> | null = null
    let lastState: boolean | undefined
    let currentEntry: IntersectionObserverEntry

    const throttled: VisibilityCallback & { clear?: () => void } = (state, entry) => {
        currentEntry = entry
        if (timeout && state === lastState) return

        const callNow = leading === 'both' || (leading === 'visible' && state) || (leading === 'hidden' && !state)
        if ((!timeout || state !== lastState) && callNow) callback(state, currentEntry)

        lastState = state
        if (timeout) clearTimeout(timeout)
        timeout = setTimeout(() => {
            callback(state, currentEntry)
            timeout = null
        }, delay)
    }
    throttled.clear = () => {
        if (timeout) clearTimeout(timeout)
        timeout = null
    }

    return throttled
}

class VisibilityState {
    el: HTMLElement
    observer: IntersectionObserver | null = null
    frozen = false
    options!: ObserveVisibilityOptions
    callback: VisibilityCallback | null = null
    clearThrottle: (() => void) | null = null
    oldResult: boolean | undefined

    constructor(el: HTMLElement, value: VisibilityCallback | ObserveVisibilityOptions) {
        this.el = el
        this.createObserver(value)
    }

    get threshold() {
        const threshold = this.options.intersection?.threshold
        return typeof threshold === 'number' ? threshold : 0
    }

    createObserver(value: VisibilityCallback | ObserveVisibilityOptions) {
        if (this.observer) this.destroyObserver()
        if (this.frozen) return

        this.options = typeof value === 'function' ? { callback: value } : value

        let callback: VisibilityCallback = (result, entry) => {
            this.options.callback(result, entry)
            if (result && this.options.once) {
                this.frozen = true
                this.destroyObserver()
            }
        }

        if (this.options.throttle) {
            const throttled = throttle(callback, this.options)
            this.clearThrottle = throttled.clear ?? null
            callback = throttled
        }
        this.callback = callback

        this.oldResult = undefined
        const observer = new IntersectionObserver((entries) => {
            let entry = entries[0]
            if (entries.length > 1) {
                const intersectingEntry = entries.find((e) => e.isIntersecting)
                if (intersectingEntry) entry = intersectingEntry
            }

            if (!this.callback) return
            // isIntersecting can be true while intersectionRatio is 0 when an element slowly enters the viewport
            const result = entry.isIntersecting && entry.intersectionRatio >= this.threshold
            if (result === this.oldResult) return
            this.oldResult = result
            this.callback(result, entry)
        }, this.options.intersection)
        this.observer = observer

        // wait for the element to be in the document
        const observe = () => {
            if (this.observer === observer) observer.observe(this.el)
        }
        nextTick(observe)
    }

    destroyObserver() {
        if (this.observer) {
            this.observer.disconnect()
            this.observer = null
        }

        if (this.clearThrottle) {
            this.clearThrottle()
            this.clearThrottle = null
            this.callback = null
        }
    }
}

function deepEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true
    if (typeof a === 'object' && a !== null && typeof b === 'object' && b !== null) {
        const objA = a as Record<string, unknown>
        const objB = b as Record<string, unknown>
        return Object.keys(objA).every((key) => deepEqual(objA[key], objB[key]))
    }
    return false
}

function bindObserver(el: ObservedElement, value: ObserveVisibilityValue) {
    if (!value) return

    if (typeof IntersectionObserver === 'undefined') {
        console.warn('[observe-visibility] IntersectionObserver API is not available in your browser.')
        return
    }

    el._observeVisibilityState = new VisibilityState(el, value)
}

function unbindObserver(el: ObservedElement) {
    const state = el._observeVisibilityState
    if (state) {
        state.destroyObserver()
        delete el._observeVisibilityState
    }
}

function bind(el: HTMLElement, binding: DirectiveBinding<ObserveVisibilityValue>) {
    bindObserver(el, binding.value)
}

function update(el: HTMLElement, binding: DirectiveBinding<ObserveVisibilityValue>) {
    if (deepEqual(binding.value, binding.oldValue)) return

    const state = (el as ObservedElement)._observeVisibilityState
    if (!binding.value) {
        unbindObserver(el)
        return
    }

    if (state) state.createObserver(binding.value)
    else bindObserver(el, binding.value)
}

/**
 * v-observe-visibility="(isVisible, entry) => void", or an options object
 * { callback, intersection, once, throttle, throttleOptions }.
 * Registered in main.ts with Vue.directive('observe-visibility', ObserveVisibility).
 *
 * It carries the hook names of Vue 2 (bind, update, unbind) and of Vue 3 (beforeMount, updated, unmounted).
 * Each Vue version calls only its own names, so the same object works on both. No inserted/mounted hook is
 * needed, because the observer starts on the next tick, once the element is in the document.
 */
export const ObserveVisibility = {
    bind,
    update,
    unbind: unbindObserver,
    beforeMount: bind,
    updated: update,
    unmounted: unbindObserver,
}
