<template>
    <div data-overlayscrollbars-initialize>
        <div ref="viewport">
            <slot />
        </div>
    </div>
</template>

<script lang="ts">
import { markRaw } from 'vue'
import { Component, Prop, Watch, toNative, Vue } from 'vue-facing-decorator'
import { OverlayScrollbars, type PartialOptions } from 'overlayscrollbars'
import {
    mapOverlayScrollbarsOptions,
    resolveScrollOffset,
    type OverlayScrollbarsInput,
    type ScrollToTarget,
} from '@/plugins/overlayScrollbars'

/**
 * Local wrapper around OverlayScrollbars 2, registered globally as `overlay-scrollbars`.
 * It keeps the defaults and the `:options` shape of the former overlayscrollbars-vue plugin.
 */
@Component
class OverlayScrollbarsWrapper extends Vue {
    @Prop({ type: Object, default: () => ({}) }) readonly options!: OverlayScrollbarsInput

    private instance: ReturnType<typeof OverlayScrollbars> | null = null

    get mappedOptions(): PartialOptions {
        return mapOverlayScrollbarsOptions(this.options)
    }

    mounted() {
        const viewport = this.$refs.viewport as HTMLElement
        // the viewport is ours, so Vue keeps patching the slot content inside it
        this.instance = markRaw(
            OverlayScrollbars({ target: this.$el as HTMLElement, elements: { viewport } }, this.mappedOptions)
        )
    }

    beforeUnmount() {
        this.instance?.destroy()
        this.instance = null
    }

    @Watch('mappedOptions', { deep: true })
    onOptionsChanged(options: PartialOptions) {
        this.instance?.options(options)
    }

    /** The scrolling element that holds the slot content. */
    viewport(): HTMLElement | null {
        return (this.$refs.viewport as HTMLElement | undefined) ?? null
    }

    scrollTo(target: ScrollToTarget) {
        const viewport = this.viewport()
        if (!viewport) return

        if (target.y !== undefined) {
            viewport.scrollTop = resolveScrollOffset(target.y, viewport.scrollHeight - viewport.clientHeight)
        }
        if (target.x !== undefined) {
            viewport.scrollLeft = resolveScrollOffset(target.x, viewport.scrollWidth - viewport.clientWidth)
        }
    }
}
export default toNative(OverlayScrollbarsWrapper)
</script>
