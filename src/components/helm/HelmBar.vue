<template>
    <header class="helm-bar">
        <div class="helm-bar__name">
            <span class="helm-bar__name-text">{{ printerName }}</span>
            <printer-selector v-if="countPrinters" />
            <router-link
                v-if="showJob"
                to="/"
                class="helm-bar__job"
                :class="{ 'helm-bar__job--paused': shellHomeState === 'paused' }"
                data-helm="job">
                <span class="helm-bar__job-state">{{ jobState }}</span>
                <span v-if="jobProgress">{{ jobProgress }}</span>
            </router-link>
        </div>
        <nav class="helm-bar__dock" :aria-label="$t('Helm.Dock.Label')">
            <router-link
                v-for="page in pages"
                :key="page.id"
                :to="page.path"
                class="helm-bar__link"
                :class="{ 'helm-bar__link--active': page.id === shellLocation.page }"
                :data-page="page.id"
                :aria-current="page.id === shellLocation.page ? 'page' : undefined">
                <v-icon class="helm-bar__link-icon" aria-hidden="true">{{ page.icon }}</v-icon>
                <span class="helm-bar__link-text">{{ page.title }}</span>
            </router-link>
        </nav>
        <div class="helm-bar__tools">
            <the-command-palette ref="palette" class="helm-bar__palette" />
            <button
                v-if="paletteSettings.enabled"
                type="button"
                class="helm-bar__search helm-bar__optional"
                :aria-label="$t('Shell.Rail.Search')"
                @click="openPalette">
                <v-icon class="helm-bar__search-icon">{{ mdiMagnify }}</v-icon>
                <span class="helm-bar__search-text">{{ $t('Shell.Rail.Search') }}</span>
                <span class="helm-bar__keys">{{ paletteShortcutKeys.join('') }}</span>
            </button>
            <the-notification-menu />
            <v-tooltip v-if="showModeToggle" location="bottom">
                <template #activator="{ props }">
                    <v-btn
                        icon
                        variant="text"
                        class="mode-toggle-button helm-bar__optional"
                        :aria-label="modeToggleLabel"
                        v-bind="props"
                        @click="toggleMode">
                        <v-icon>{{ $vuetify.theme.global.current.dark ? mdiWeatherSunny : mdiWeatherNight }}</v-icon>
                    </v-btn>
                </template>
                <span>{{ modeToggleLabel }}</span>
            </v-tooltip>
            <the-top-corner-menu />
            <router-link
                to="/settings"
                class="helm-bar__settings"
                :class="{ 'helm-bar__settings--active': shellLocation.page === 'settings' }"
                data-page="settings"
                :aria-label="$t('Shell.Pages.settings')"
                :aria-current="shellLocation.page === 'settings' ? 'page' : undefined">
                <v-icon>{{ mdiCogOutline }}</v-icon>
            </router-link>
            <span class="helm-bar__about helm-bar__optional"><about-dialog /></span>
        </div>
        <button
            v-if="klippyIsConnected"
            type="button"
            class="helm-bar__stop emergency-button"
            :aria-label="$t('Shell.Rail.EmergencyStop')"
            :disabled="loadings.includes('topbarEmergencyStop')"
            @click="btnEmergencyStop">
            <v-icon class="helm-bar__stop-icon" aria-hidden="true">{{ mdiAlertOctagon }}</v-icon>
            <span class="helm-bar__stop-long">{{ $t('Shell.Rail.EmergencyStop') }}</span>
            <span class="helm-bar__stop-short" aria-hidden="true">{{ $t('Helm.Bar.Stop') }}</span>
        </button>
        <emergency-stop-dialog v-model="showEmergencyStopDialog" />
        <div
            v-if="showJob"
            class="helm-bar__progress"
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="printPercent"
            :aria-label="$t('Helm.Bar.Progress')">
            <div class="helm-bar__fill" :style="{ width: printPercent + '%' }" />
        </div>
    </header>
</template>

<script lang="ts">
import { Component, Ref, mixins, toNative } from 'vue-facing-decorator'
import {
    mdiAlertOctagon,
    mdiCogOutline,
    mdiFolderOutline,
    mdiHomeOutline,
    mdiMagnify,
    mdiPrinter3d,
    mdiTuneVariant,
    mdiWeatherNight,
    mdiWeatherSunny,
    mdiWrenchOutline,
} from '@mdi/js'
import ShellPrintMixin from '@/components/mixins/shellPrint'
import CommandPaletteMixin from '@/components/mixins/commandPalette'
import TheCommandPalette from '@/components/TheCommandPalette.vue'
import TheNotificationMenu from '@/components/notifications/TheNotificationMenu.vue'
import TheTopCornerMenu from '@/components/TheTopCornerMenu.vue'
import AboutDialog from '@/components/dialogs/AboutDialog.vue'
import EmergencyStopDialog from '@/components/dialogs/EmergencyStopDialog.vue'
import PrinterSelector from '@/components/ui/PrinterSelector.vue'
import { getShellPage, helmDockPages } from '@/plugins/shellNavigation'
import type { HelmDockPageId } from '@/plugins/shellNavigation'
import { systemPrefersDarkQuery, toggledThemeMode } from '@/plugins/themeMode'

@Component({
    components: {
        AboutDialog,
        EmergencyStopDialog,
        PrinterSelector,
        TheCommandPalette,
        TheNotificationMenu,
        TheTopCornerMenu,
    },
})
class HelmBar extends mixins(ShellPrintMixin, CommandPaletteMixin) {
    mdiAlertOctagon = mdiAlertOctagon
    mdiCogOutline = mdiCogOutline
    mdiMagnify = mdiMagnify
    mdiWeatherNight = mdiWeatherNight
    mdiWeatherSunny = mdiWeatherSunny

    showEmergencyStopDialog = false

    @Ref() readonly palette!: InstanceType<typeof TheCommandPalette>

    /**
     * Each destination pairs its label with a picture of what it is: a house for Home, a printer for Print, and so on
     * (Jakob's Law: people recognise these from other tools). The label stays, so nothing has to be learned.
     */
    mdiHomeOutline = mdiHomeOutline
    mdiFolderOutline = mdiFolderOutline
    mdiPrinter3d = mdiPrinter3d
    mdiTuneVariant = mdiTuneVariant
    mdiWrenchOutline = mdiWrenchOutline

    get pages(): { id: string; path: string; title: string; icon: string }[] {
        return helmDockPages.map((id) => ({
            id,
            path: getShellPage(id).path,
            title: this.$t(`Helm.Dock.${id}`).toString(),
            icon: this.dockIcon(id),
        }))
    }

    /** Goal-Gradient and Doherty: progress stays visible on every page, not only on Home. */
    get showJob(): boolean {
        return this.klipperState === 'ready' && ['printing', 'paused'].includes(this.shellHomeState)
    }

    get jobState(): string {
        return this.$t('Shell.States.' + this.shellHomeState).toString()
    }

    /** Empty while warming up, because there is no real progress or estimate yet. */
    get jobProgress(): string {
        if (this.printIsWarmingUp) return ''

        return this.$t('Helm.Bar.Job', { percent: this.printPercent, time: this.printRemaining }).toString()
    }

    get printerName(): string {
        const name: string = this.$store.state.gui.general.printername ?? ''

        if (name.length) return name

        return this.$store.state.printer.hostname ?? this.$store.state.socket.hostname ?? ''
    }

    get showModeToggle(): boolean {
        return this.$store.state.gui.uiSettings.showModeToggle ?? true
    }

    get modeToggleLabel(): string {
        const key = this.$vuetify.theme.global.current.dark
            ? 'App.TopBar.SwitchToLightMode'
            : 'App.TopBar.SwitchToDarkMode'

        return this.$t(key).toString()
    }

    dockIcon(id: HelmDockPageId): string {
        const icons: Record<HelmDockPageId, string> = {
            fix: this.mdiWrenchOutline,
            home: this.mdiHomeOutline,
            machine: this.mdiFolderOutline,
            print: this.mdiPrinter3d,
            tune: this.mdiTuneVariant,
        }

        return icons[id]
    }

    openPalette(): void {
        this.palette.open()
    }

    toggleMode(): void {
        const systemPrefersDark = window.matchMedia?.(systemPrefersDarkQuery).matches ?? true
        const mode = toggledThemeMode(this.$store.state.gui.uiSettings.mode, systemPrefersDark)

        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.mode', value: mode })
    }

    btnEmergencyStop(): void {
        if (this.$store.state.gui.uiSettings.confirmOnEmergencyStop) {
            this.showEmergencyStopDialog = true
            return
        }

        this.$socket.emit('printer.emergency_stop', {}, { loading: 'topbarEmergencyStop' })
    }
}
export default toNative(HelmBar)
</script>

<style scoped>
.helm-bar {
    position: relative;
    display: grid;
    /* The name takes what is left; the destinations and the tools are as wide as they need to be, so they never overlap. */
    grid-template-columns: minmax(0, 1fr) auto auto auto;
    align-items: center;
    gap: 16px;
    padding: 6px 20px;
    border-bottom: 1px solid var(--shell-line);
    min-width: 0;
}

.helm-bar__name {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    /* Anything too wide for the column is clipped here and never reaches the dock. */
    overflow: hidden;
    overflow: clip;
    overflow-clip-margin: 4px;
    font-weight: 600;
    font-size: 15px;
}

@supports not (inset: 0) {
    .helm-bar__name > * + * {
        margin-left: 4px;
    }
}

.helm-bar__name-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.helm-bar__job {
    position: relative;
    margin-left: 8px;
    padding: 6px 12px;
    border-radius: 999px;
    background: var(--shell-active);
    color: var(--shell-active-text);
    font-size: 13px;
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
    flex: 0 0 auto;
}

.helm-bar__job-state::after {
    content: ' · ';
}

.helm-bar__job-state:last-child::after {
    content: '';
}

.helm-bar__progress {
    position: absolute;
    left: 0;
    right: 0;
    bottom: -1px;
    height: 3px;
    background: transparent;
}

.helm-bar__fill {
    height: 100%;
    background: var(--shell-accent);
    transition: width 0.4s ease;
}

.helm-bar__dock {
    display: flex;
    gap: 4px;
}

@supports not (inset: 0) {
    .helm-bar__dock > * + * {
        margin-left: 4px;
    }
}

.helm-bar__link {
    gap: 6px;
    min-height: 44px;
    min-width: 72px;
    padding: 0 16px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--shell-radius);
    text-decoration: none;
    font-size: 15px;
    color: var(--shell-text-2);
}

@supports not (inset: 0) {
    .helm-bar__link > * + * {
        margin-left: 6px;
    }
}

.helm-bar__link:hover {
    background: var(--shell-hover);
    color: var(--shell-text);
}

.helm-bar__link--active,
.helm-bar__link--active:hover {
    background: var(--shell-active);
    color: var(--shell-active-text);
    font-weight: 500;
}

.helm-bar__tools > * {
    flex: 0 0 auto;
}

.helm-bar__tools {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 2px;
    min-width: 0;
}

@supports not (inset: 0) {
    .helm-bar__tools > * + * {
        margin-left: 2px;
    }
}

.helm-bar__tools :deep(.v-btn),
.helm-bar__settings,
.helm-bar__about {
    width: 44px !important;
    height: 44px !important;
    border-radius: var(--shell-radius);
    color: var(--shell-muted);
}

.helm-bar__tools :deep(.v-btn .v-icon),
.helm-bar__settings .v-icon,
.helm-bar__about :deep(.v-icon) {
    font-size: 20px;
    height: 20px;
    width: 20px;
    color: var(--shell-muted);
}

.helm-bar__settings,
.helm-bar__about {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    text-decoration: none;
}

.helm-bar__settings:hover {
    background: var(--shell-hover);
}

.helm-bar__settings--active,
.helm-bar__settings--active:hover {
    background: var(--shell-active);
}

.helm-bar__settings--active .v-icon {
    color: var(--shell-active-text);
}

.helm-bar__palette :deep(.command-palette-trigger),
.helm-bar__palette :deep(.command-palette-trigger-icon) {
    display: none !important;
}

.helm-bar__search {
    min-height: 44px;
    white-space: nowrap;
    margin-right: 8px;
    padding: 0 12px;
    display: flex;
    align-items: center;
    gap: 8px;
    border-radius: var(--shell-radius);
    border: 1px solid var(--shell-border);
    background: var(--shell-surface);
    color: var(--shell-muted);
    font: 400 14px var(--shell-font);
    cursor: pointer;
}

@supports not (inset: 0) {
    .helm-bar__search > * + * {
        margin-left: 8px;
    }
}

.helm-bar__search:hover {
    color: var(--shell-text);
}

.helm-bar__keys {
    white-space: nowrap;
}

.helm-bar__stop-short {
    display: none;
}

.helm-bar__search-icon {
    display: none;
}

/* The emergency stop sits in the top right corner, the easiest place to hit (Fitts). */
.helm-bar__stop {
    min-height: 48px;
    min-width: 96px;
    padding: 0 16px;
    border-radius: var(--shell-radius);
    border: 1px solid var(--shell-danger);
    background: transparent;
    color: var(--shell-danger);
    font: 600 14px var(--shell-font);
    cursor: pointer;
}

.helm-bar__stop:hover:not(:disabled) {
    background: var(--shell-hover);
    background: color-mix(in srgb, var(--shell-danger) 12%, transparent);
}

.helm-bar__stop:disabled {
    opacity: 0.5;
}

/* Narrow windows: the search shrinks to an icon and the chip drops the state word. */
@media (max-width: 1180px) {
    .helm-bar {
        gap: 8px;
        padding: 6px 12px;
    }

    .helm-bar__dock {
        gap: 0;
    }

    @supports not (inset: 0) {
        .helm-bar__dock > * + * {
            margin-left: 0;
        }
    }

    .helm-bar__link {
        min-width: 0;
        padding: 0 10px;
    }

    .helm-bar__stop {
        min-width: 0;
        padding: 0 12px;
    }

    .helm-bar__search {
        width: 44px;
        padding: 0;
        justify-content: center;
    }

    .helm-bar__search-icon {
        display: inline-flex;
    }

    .helm-bar__search-text,
    .helm-bar__keys {
        display: none;
    }

    /* Hidden visually but still read aloud; a paused print keeps its state word. */
    .helm-bar__job:not(.helm-bar__job--paused) .helm-bar__job-state:not(:last-child) {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }
}

/*
 * Narrow screens: the destinations move to a bar at the bottom, where a thumb reaches them (Fitts), the
 * emergency stop stays in the top corner, and the rarely used tools are left to Settings.
 */
@media (max-width: 959px) {
    .helm-bar {
        grid-template-columns: minmax(0, 1fr) auto auto;
        gap: 4px;
        padding: 4px 12px;
    }

    .helm-bar__name {
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
    }

    @supports not (inset: 0) {
        .helm-bar__name > * + * {
            margin-top: 2px;
            margin-left: 0;
        }
    }

    .helm-bar__name-text {
        max-width: 100%;
        font-size: 14px;
    }

    /* In the stacked layout the chip cannot reach the dock, so it need not be clipped; this widens its tap area. */
    .helm-bar__name {
        overflow: visible;
    }

    .helm-bar__job {
        margin-left: 0;
        padding: 2px 10px;
    }

    .helm-bar__job::after {
        content: '';
        position: absolute;
        inset: -10px -6px;
    }

    .helm-bar__optional {
        display: none !important;
    }

    .helm-bar__dock {
        position: fixed;
        z-index: 6;
        left: 0;
        right: 0;
        bottom: 0;
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 2px;
        padding: 4px 8px calc(4px + env(safe-area-inset-bottom, 0px));
        background: var(--shell-bg);
        border-top: 1px solid var(--shell-line);
    }

    .helm-bar__link {
        min-width: 0;
        min-height: 52px;
        padding: 0 4px;
        font-size: 14px;
    }

    .helm-bar__stop {
        min-width: 56px;
        padding: 0 10px;
    }

    .helm-bar__stop-long {
        display: none;
    }

    .helm-bar__stop-short {
        display: inline;
    }
}

/* Small landscape displays: the name and the chip share a row, and the bars give height back to the page. */
@media (max-width: 959px) and (orientation: landscape) {
    .helm-bar__name {
        flex-direction: row;
        align-items: center;
        gap: 10px;
    }

    @supports not (inset: 0) {
        .helm-bar__name > * + * {
            margin-left: 10px;
            margin-top: 0;
        }
    }

    .helm-bar__job {
        margin-left: 0;
    }

    .helm-bar__link {
        min-height: 46px;
    }
}

@media (max-width: 959px) and (max-height: 400px) {
    .helm-bar {
        padding-top: 0;
        padding-bottom: 0;
    }

    .helm-bar__dock {
        padding-top: 2px;
        padding-bottom: 2px;
    }

    .helm-bar__link {
        min-height: 44px;
    }

    .helm-bar__stop {
        min-height: 40px;
    }
}

/* A 320 x 240 or 480 x 272 display: every pixel of height counts, so the bars give back a few more. */
@media (max-width: 959px) and (max-height: 300px) {
    .helm-bar__tools :deep(.v-btn),
    .helm-bar__settings {
        width: 40px !important;
        height: 40px !important;
    }

    .helm-bar__stop {
        min-height: 36px;
    }

    .helm-bar__link {
        min-height: 40px;
    }

    .helm-bar__name-text {
        font-size: 13px;
    }
}

@media (prefers-reduced-motion: reduce) {
    .helm-bar__fill {
        transition: none;
    }
}

.v-icon.helm-bar__link-icon {
    color: inherit;
    flex: none;
    height: 20px;
    width: 20px;
    font-size: 20px;
}

.helm-bar__stop {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
}

@supports not (inset: 0) {
    .helm-bar__stop > * + * {
        margin-left: 6px;
    }
}

.v-icon.helm-bar__stop-icon {
    color: inherit;
    flex: none;
    height: 20px;
    width: 20px;
    font-size: 20px;
}

/* On a phone the destinations stack their picture above the label, so five fit across the bottom bar. */
@media (max-width: 959px) {
    .helm-bar__dock .helm-bar__link {
        flex-direction: column;
        gap: 2px;
    }

    @supports not (inset: 0) {
        .helm-bar__dock .helm-bar__link > * + * {
            margin-top: 2px;
            margin-left: 0;
        }
    }
}

/*
 * Between 960 and 1599 px the top bar is full: its destinations and its Stop button keep their labels and lose their
 * pictures, so the tools keep their 44 px targets (the Settings button was 20 px wide with the pictures).
 */
@media (min-width: 960px) and (max-width: 1599px) {
    .helm-bar__dock .helm-bar__link-icon,
    .helm-bar__stop-icon {
        display: none;
    }
}

/* The icons are SVGs that Vuetify draws at 24 px; set the SVG itself, not only the wrapper. */
.helm-bar__link-icon :deep(svg),
.helm-bar__stop-icon :deep(svg) {
    width: 20px;
    height: 20px;
}

/* On the smallest screens (320 px wide) the Stop button keeps its word and loses its picture, so it fits. */
@media (max-width: 359px) {
    .helm-bar__stop-icon {
        display: none;
    }
}
</style>
