<template>
    <div class="kiosk-dashboard">
        <!-- not mandatory: Vuetify 3 would otherwise select the first tab, and write it back, while the tab of the
             panel that just opened (the print progress) is not registered yet -->
        <v-tabs
            v-model="selected"
            :mandatory="false"
            class="kiosk-dashboard__tabs"
            show-arrows
            center-active
            :height="tabsHeight"
            bg-color="transparent">
            <v-tab
                v-for="name in shownPanels"
                :key="name"
                :value="name"
                class="kiosk-dashboard__tab text-none"
                :data-panel="name">
                <v-icon start size="small">{{ convertPanelnameToIcon(name) }}</v-icon>
                {{ getPanelName(name) }}
            </v-tab>
        </v-tabs>
        <div
            ref="panelContainer"
            class="kiosk-dashboard__panels"
            @touchstart.passive="onTouchStart"
            @touchend.passive="onTouchEnd">
            <v-window v-model="selected" :touch="false">
                <v-window-item
                    v-for="name in panels"
                    :key="name"
                    :value="name"
                    :data-panel="name"
                    eager
                    class="kiosk-dashboard__panel">
                    <slot v-if="isMounted(name)" name="panel" :panel="name" />
                </v-window-item>
            </v-window>
        </div>
        <div class="kiosk-dashboard__position text-center text-caption text-medium-emphasis">
            {{ $t('Kiosk.Dashboard.Position', { current: selectedIndex + 1, total: shownPanels.length }) }}
        </div>
    </div>
</template>

<script lang="ts">
import { markRaw } from 'vue'
import { Component, Watch, Ref, mixins, toNative } from 'vue-facing-decorator'
import DashboardMixin from '@/components/mixins/dashboard'
import KioskMixin from '@/components/mixins/kiosk'
import { getViewportLayoutKeys } from '@/plugins/dashboardLayoutState'
import {
    kioskPanelSequence,
    onDemandPanelRenders,
    onDemandPanels,
    resolveOpenPanel,
    SWIPE_IGNORED_TARGETS,
    swipeDirection,
} from '@/plugins/kiosk'
import { isPrintHeroVisible } from '@/plugins/printHero'
import { kioskSession } from '@/plugins/kioskSession'
import { GuiStateLayoutoption } from '@/store/gui/types'

const TABS_HEIGHT = 48
@Component
class KioskDashboardFrame extends mixins(DashboardMixin, KioskMixin) {
    @Ref() readonly panelContainer!: HTMLElement

    tabsHeight = TABS_HEIGHT
    touchStart: { x: number; y: number } | null = null
    emptyPanels: string[] = []
    contentObserver: MutationObserver | null = null

    get panels(): string[] {
        const columnCount = getViewportLayoutKeys(this.viewport).length
        const columns = columnCount === 1 ? [0] : Array.from({ length: columnCount }, (_, index) => index + 1)
        const names = columns.map((column) =>
            (
                this.$store.getters['gui/getPanels'](
                    this.viewport,
                    column,
                    true,
                    this.dashboardLayoutState
                ) as GuiStateLayoutoption[]
            ).map((panel) => panel.name)
        )

        return kioskPanelSequence(names, this.kioskSettings.hiddenPanels)
    }

    get heroVisible(): boolean {
        return isPrintHeroVisible({
            klipperReady: this.klipperReadyForGui,
            printerState: this.printer_state,
            filename: this.$store.state.printer.print_stats?.filename ?? '',
        })
    }

    get shownPanels(): string[] {
        const state = {
            klipperReady: this.klipperReadyForGui,
            klipperConnected: this.klipperState !== 'disconnected',
            heroVisible: this.heroVisible,
        }

        return this.panels.filter((name) =>
            onDemandPanels.includes(name) ? onDemandPanelRenders(name, state) : !this.emptyPanels.includes(name)
        )
    }

    get selected(): string {
        return resolveOpenPanel(kioskSession.dashboardPanel, this.shownPanels, this.dashboardLayoutState)
    }

    set selected(name: string | null | undefined) {
        // a click on the open tab deselects it in a group that is not mandatory; the panel stays open
        if (name) kioskSession.dashboardPanel = name
    }

    get selectedIndex(): number {
        return this.shownPanels.indexOf(this.selected)
    }

    @Watch('dashboardLayoutState')
    onLayoutStateChanged(): void {
        kioskSession.dashboardPanel = null
    }

    mounted(): void {
        this.contentObserver = markRaw(new MutationObserver(this.findEmptyPanels))
        this.contentObserver.observe(this.panelContainer, { childList: true, subtree: true })
        this.findEmptyPanels()
    }

    beforeUnmount(): void {
        this.contentObserver?.disconnect()
    }

    isMounted(name: string): boolean {
        return name === this.selected || !onDemandPanels.includes(name)
    }

    findEmptyPanels(): void {
        const items = Array.from(this.panelContainer.querySelectorAll<HTMLElement>('.kiosk-dashboard__panel'))
        const empty = items
            .filter((item) => item.childElementCount === 0 && !onDemandPanels.includes(item.dataset.panel ?? ''))
            .map((item) => item.dataset.panel ?? '')
        if (empty.join() !== this.emptyPanels.join()) this.emptyPanels = empty
    }

    onTouchStart(event: TouchEvent): void {
        const target = event.target as HTMLElement | null
        if (event.touches.length !== 1 || target?.closest(SWIPE_IGNORED_TARGETS)) {
            this.touchStart = null
            return
        }

        this.touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY }
    }

    onTouchEnd(event: TouchEvent): void {
        const start = this.touchStart
        const end = event.changedTouches[0]
        this.touchStart = null
        if (start === null || end === undefined) return

        const direction = swipeDirection({ dx: end.clientX - start.x, dy: end.clientY - start.y })
        if (direction === null) return

        const target = this.shownPanels[this.selectedIndex + (direction === 'next' ? 1 : -1)]
        if (target !== undefined) this.selected = target
    }
}
export default toNative(KioskDashboardFrame)
</script>

<style scoped>
.kiosk-dashboard {
    max-width: 760px;
    margin: 0 auto;
}

.kiosk-dashboard__tabs {
    position: sticky;
    top: 48px;
    z-index: 3;
    margin: 0 -12px 12px;
    width: auto;
    backdrop-filter: blur(10px);
}

html.theme--dark .kiosk-dashboard__tabs {
    background-color: rgba(18, 18, 18, 0.88);
}

html.theme--light .kiosk-dashboard__tabs {
    background-color: rgba(250, 250, 250, 0.88);
}

.kiosk-dashboard__tab {
    min-width: 0;
    font-size: 0.9rem;
    letter-spacing: normal;
}

.kiosk-dashboard__panels {
    min-height: 40vh;
    touch-action: pan-y;
}

.kiosk-dashboard__position {
    padding: 4px 0 8px;
}
</style>
