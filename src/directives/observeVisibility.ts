import { DirectiveBinding, VNode } from 'vue'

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

    constructor(el: HTMLElement, value: VisibilityCallback | ObserveVisibilityOptions, vnode: VNode) {
        this.el = el
        this.createObserver(value, vnode)
    }

    get threshold() {
        const threshold = this.options.intersection?.threshold
        return typeof threshold === 'number' ? threshold : 0
    }

    createObserver(value: VisibilityCallback | ObserveVisibilityOptions, vnode: VNode) {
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
        // B0: vnode.context does not exist on Vue 3
        void vnode
        Promise.resolve().then(observe)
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

function bindObserver(el: ObservedElement, value: ObserveVisibilityValue, vnode: VNode) {
    if (!value) return

    if (typeof IntersectionObserver === 'undefined') {
        console.warn('[observe-visibility] IntersectionObserver API is not available in your browser.')
        return
    }

    el._observeVisibilityState = new VisibilityState(el, value, vnode)
}

function unbindObserver(el: ObservedElement) {
    const state = el._observeVisibilityState
    if (state) {
        state.destroyObserver()
        delete el._observeVisibilityState
    }
}

/**
 * v-observe-visibility="(isVisible, entry) => void", or an options object
 * { callback, intersection, once, throttle, throttleOptions }.
 * Registered in main.ts with Vue.directive('observe-visibility', ObserveVisibility).
 */
export const ObserveVisibility = {
    bind(el: HTMLElement, binding: DirectiveBinding<ObserveVisibilityValue>, vnode: VNode) {
        bindObserver(el, binding.value, vnode)
    },
    update(el: HTMLElement, binding: DirectiveBinding<ObserveVisibilityValue>, vnode: VNode) {
        if (deepEqual(binding.value, binding.oldValue)) return

        const state = (el as ObservedElement)._observeVisibilityState
        if (!binding.value) {
            unbindObserver(el)
            return
        }

        if (state) state.createObserver(binding.value, vnode)
        else bindObserver(el, binding.value, vnode)
    },
    unbind(el: HTMLElement) {
        unbindObserver(el)
    },
}

// B0: Vue 3 directive hook names (A2's directive only has the Vue 2 names bind/update/unbind)
Object.assign(ObserveVisibility, {
    mounted: ObserveVisibility.bind,
    updated: ObserveVisibility.update,
    unmounted: ObserveVisibility.unbind,
})
