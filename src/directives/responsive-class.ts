import throttle from 'lodash.throttle'
import type { Directive } from 'vue'

type ResponsiveConditions = Record<string, (rect: DOMRectReadOnly) => boolean>

/**
 * v-responsive-class="{ className: (contentRect) => boolean }": toggles each class from a ResizeObserver.
 * Registered in main.ts.
 */
interface ResponsiveClassState {
    conditions: ResponsiveConditions
    observer: ResizeObserver
    handleResize: ReturnType<typeof throttle>
}

const states = new WeakMap<HTMLElement, ResponsiveClassState>()

export const ResponsiveClass: Directive<HTMLElement, ResponsiveConditions> = {
    mounted(el, binding) {
        // Vue 3 passes a new binding on every render: the conditions of the latest render are kept on the state
        const handleResize = throttle((entries: ResizeObserverEntry[]) => {
            const conditions = states.get(el)?.conditions
            if (!conditions) return

            const cr = entries[0].contentRect
            for (const breakpoint in conditions) {
                el.classList.toggle(breakpoint, conditions[breakpoint](cr))
            }
        }, 50)

        const observer = new ResizeObserver(handleResize)
        states.set(el, { conditions: binding.value, observer, handleResize })
        observer.observe(el)
    },

    updated(el, binding) {
        const state = states.get(el)
        if (state) state.conditions = binding.value
    },

    beforeUnmount(el) {
        const state = states.get(el)
        if (!state) return

        state.observer.disconnect()
        state.handleResize.cancel()
        states.delete(el)
    },
}
