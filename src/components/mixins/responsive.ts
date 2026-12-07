import { markRaw } from 'vue'
import { Component, Prop } from 'vue-facing-decorator'
import BaseMixin from './base'
import throttle from 'lodash.throttle'
import { set } from '@/plugins/reactivity'

export type ResponsiveElement = {
    is: {
        [key: string]: boolean
    }
}

@Component
export default class ResponsiveMixin extends BaseMixin {
    @Prop() declare protected breakpoints: {
        [key: string]: (el: { width: number; height: number }) => boolean
    }

    observer?: ResizeObserver

    el: ResponsiveElement = {
        is: {},
    }

    mounted() {
        if (this.breakpoints) {
            this.$nextTick(() => {
                this.observer = markRaw(new ResizeObserver(throttle(this.onResize, 50)))
                if (this.$el instanceof Element) {
                    this.observer.observe(this.$el)
                }
            })
        }
    }

    beforeUnmount() {
        if (this.$el instanceof Element) {
            this.observer?.unobserve(this.$el)
        }
    }

    private onResize(entries: ResizeObserverEntry[]) {
        if (entries[0].contentRect.height === 0 && entries[0].contentRect.width === 0) {
            return
        }

        const cr = entries[0].contentRect
        const conds = this.breakpoints
        for (const breakpoint in conds) {
            set(this.el.is, breakpoint, conds[breakpoint](cr))
        }
    }
}
