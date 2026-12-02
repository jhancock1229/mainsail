<template>
    <div v-if="labels.length > 1" class="helm-sections" role="tablist" :aria-label="$t('Helm.Sections.Label')">
        <button
            v-for="(label, index) in labels"
            :key="index"
            type="button"
            role="tab"
            class="helm-sections__tab"
            :aria-selected="index === active ? 'true' : 'false'"
            @click="select(index)">
            {{ label }}
        </button>
    </div>
</template>

<script lang="ts">
import { markRaw } from 'vue'
import { Component, Watch, toNative, Vue } from 'vue-facing-decorator'

const COLUMN_SELECTOR = '.sh-columns > *'
const HEADING_SELECTOR = 'h2, h3, .sh-h2, .subheading, .v-toolbar-title'
const SWIPE_DISTANCE = 60
const SWIPE_TILT = 40

/**
 * On a narrow screen a page shows one of its columns at a time. This finds the columns the current page
 * rendered, offers one tab per column and hides the others. Hiding uses an attribute that Vue never touches,
 * so a re-render of the page cannot undo it.
 */
@Component
class HelmSections extends Vue {
    labels: string[] = []
    active = 0

    private observer: MutationObserver | null = null
    private frame = 0
    private touchStart: { x: number; y: number } | null = null

    get main(): HTMLElement | null {
        return document.querySelector<HTMLElement>('.shell__main')
    }

    mounted(): void {
        const main = this.main
        if (main === null) return

        this.observer = markRaw(new MutationObserver(this.scheduleScan))
        this.observer.observe(main, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['aria-label'],
        })
        main.addEventListener('touchstart', this.onTouchStart, { passive: true })
        main.addEventListener('touchend', this.onTouchEnd, { passive: true })
        this.scan()
    }

    beforeUnmount(): void {
        this.observer?.disconnect()
        cancelAnimationFrame(this.frame)
        this.columns().forEach((column) => column.removeAttribute('data-helm-hidden'))
        this.main?.removeEventListener('touchstart', this.onTouchStart)
        this.main?.removeEventListener('touchend', this.onTouchEnd)
    }

    @Watch('$route.fullPath')
    onRouteChange(): void {
        this.active = 0
        this.$nextTick(this.scan)
    }

    @Watch('active')
    onActiveChange(): void {
        this.apply()
    }

    columns(): HTMLElement[] {
        return Array.from(this.main?.querySelectorAll<HTMLElement>(COLUMN_SELECTOR) ?? [])
    }

    scheduleScan(): void {
        cancelAnimationFrame(this.frame)
        this.frame = requestAnimationFrame(this.scan)
    }

    scan(): void {
        const columns = this.columns()
        const labels = columns.length > 1 ? columns.map((column, index) => this.labelOf(column, index)) : []

        if (labels.join('\n') !== this.labels.join('\n')) this.labels = labels
        if (this.active >= labels.length) this.active = 0
        this.apply()
    }

    /** The column's own label, else its first heading, else a number, so a tab never has an empty name. */
    labelOf(column: HTMLElement, index: number): string {
        const label = column.getAttribute('aria-label')?.trim()
        if (label) return label

        const heading = column.querySelector(HEADING_SELECTOR)?.textContent?.trim()
        if (heading) return heading

        return this.$t('Helm.Sections.Part', { number: index + 1 }).toString()
    }

    apply(): void {
        const single = this.labels.length < 2
        this.columns().forEach((column, index) => {
            if (single || index === this.active) column.removeAttribute('data-helm-hidden')
            else column.setAttribute('data-helm-hidden', '')
        })
    }

    select(index: number): void {
        this.active = index
    }

    onTouchStart(event: TouchEvent): void {
        const inColumns = event.target instanceof Element && event.target.closest('.sh-columns') !== null
        const touch = event.changedTouches[0]
        this.touchStart = inColumns ? { x: touch.clientX, y: touch.clientY } : null
    }

    onTouchEnd(event: TouchEvent): void {
        const start = this.touchStart
        this.touchStart = null
        if (start === null || this.labels.length < 2) return

        const touch = event.changedTouches[0]
        const dx = touch.clientX - start.x
        if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(touch.clientY - start.y) > SWIPE_TILT) return

        const next = this.active + (dx < 0 ? 1 : -1)
        if (next >= 0 && next < this.labels.length) this.active = next
    }
}
export default toNative(HelmSections)
</script>

<style scoped>
.helm-sections {
    display: flex;
    gap: 4px;
    padding: 0 var(--shell-pad-x) 10px;
    overflow-x: auto;
    scrollbar-width: none;
}

@supports not (inset: 0) {
    .helm-sections > * + * {
        margin-left: 4px;
    }
}

.helm-sections::-webkit-scrollbar {
    display: none;
}

.helm-sections__tab {
    flex: 0 0 auto;
    min-height: 44px;
    padding: 0 16px;
    border: 0;
    border-radius: var(--shell-radius);
    background: transparent;
    color: var(--shell-text-2);
    font: 400 14px var(--shell-font);
    cursor: pointer;
}

.helm-sections__tab[aria-selected='true'] {
    background: var(--shell-active);
    color: var(--shell-active-text);
    font-weight: 500;
}

.helm-sections__tab:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
}
</style>
