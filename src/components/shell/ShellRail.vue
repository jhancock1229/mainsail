<template>
    <nav class="shell-rail" :class="{ 'shell-rail--compact': compact }" :aria-label="$t('Shell.Rail.Main')">
        <div class="shell-rail__name">
            <span class="shell-rail__name-text">{{ printerName }}</span>
            <printer-selector v-if="countPrinters" />
        </div>
        <div class="shell-rail__links">
            <router-link
                v-for="page in pages"
                :key="page.id"
                :to="page.path"
                class="shell-rail__link"
                :class="{ 'shell-rail__link--active': page.id === shellLocation.page }"
                :data-page="page.id"
                :aria-label="page.title"
                :aria-current="page.id === shellLocation.page ? 'page' : undefined">
                {{ compact ? page.short : page.title }}
            </router-link>
        </div>
        <div class="sh-spacer" />
        <div class="shell-rail__tools">
            <the-notification-menu />
            <v-tooltip v-if="showModeToggle" location="top">
                <template #activator="{ props }">
                    <v-btn
                        icon
                        variant="text"
                        class="mode-toggle-button"
                        :aria-label="modeToggleLabel"
                        v-bind="props"
                        @click="toggleMode">
                        <v-icon>{{ $vuetify.theme.global.current.dark ? mdiWeatherSunny : mdiWeatherNight }}</v-icon>
                    </v-btn>
                </template>
                <span>{{ modeToggleLabel }}</span>
            </v-tooltip>
            <the-top-corner-menu />
            <span class="shell-rail__about"><about-dialog /></span>
            <v-btn
                v-if="compact && showSearch"
                icon
                variant="text"
                class="shell-rail__search-icon"
                :aria-label="$t('Shell.Rail.Search')"
                @click="openPalette">
                <v-icon>{{ mdiMagnify }}</v-icon>
            </v-btn>
            <v-btn
                v-if="shellTouchMode"
                icon
                variant="text"
                class="shell-rail__leave"
                :aria-label="$t('Kiosk.Exit')"
                :title="$t('Kiosk.Exit')"
                @click="leaveTouchMode">
                <v-icon>{{ kioskHasPin ? mdiLockOutline : mdiExitToApp }}</v-icon>
            </v-btn>
        </div>
        <the-command-palette ref="palette" class="shell-rail__palette" />
        <button v-if="showSearch" type="button" class="shell-rail__search" @click="openPalette">
            <span>{{ $t('Shell.Rail.Search') }}</span>
            <span class="shell-rail__keys">{{ paletteShortcutKeys.join('') }}</span>
        </button>
        <button
            v-if="klippyIsConnected"
            type="button"
            class="shell-rail__stop emergency-button"
            :disabled="loadings.includes('topbarEmergencyStop')"
            :aria-label="$t('Shell.Rail.EmergencyStop')"
            @click="btnEmergencyStop">
            {{ compact ? $t('Shell.Compact.Stop') : $t('Shell.Rail.EmergencyStop') }}
        </button>
        <emergency-stop-dialog v-model="showEmergencyStopDialog" />
    </nav>
</template>

<script lang="ts">
import { Component, Prop, Ref, mixins, toNative } from 'vue-facing-decorator'
import { mdiExitToApp, mdiLockOutline, mdiMagnify, mdiWeatherNight, mdiWeatherSunny } from '@mdi/js'
import ShellMixin from '@/components/mixins/shell'
import KioskMixin from '@/components/mixins/kiosk'
import CommandPaletteMixin from '@/components/mixins/commandPalette'
import TheCommandPalette from '@/components/TheCommandPalette.vue'
import TheNotificationMenu from '@/components/notifications/TheNotificationMenu.vue'
import TheTopCornerMenu from '@/components/TheTopCornerMenu.vue'
import AboutDialog from '@/components/dialogs/AboutDialog.vue'
import EmergencyStopDialog from '@/components/dialogs/EmergencyStopDialog.vue'
import PrinterSelector from '@/components/ui/PrinterSelector.vue'
import { resolveShellLocation, shellPages } from '@/plugins/shellNavigation'
import { systemPrefersDarkQuery, toggledThemeMode } from '@/plugins/themeMode'
import { exposedShellPages } from '@/plugins/kiosk'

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
class ShellRail extends mixins(ShellMixin, CommandPaletteMixin, KioskMixin) {
    @Prop({ type: Boolean, default: false }) declare readonly compact: boolean

    mdiExitToApp = mdiExitToApp
    mdiLockOutline = mdiLockOutline
    mdiMagnify = mdiMagnify
    mdiWeatherNight = mdiWeatherNight
    mdiWeatherSunny = mdiWeatherSunny

    showEmergencyStopDialog = false

    @Ref() readonly palette!: InstanceType<typeof TheCommandPalette>

    get pages(): { id: string; path: string; title: string; short: string }[] {
        const landing = shellPages.map((page) => resolveShellLocation(page.path, this.shellAvailability))
        const exposed = this.shellTouchMode
            ? exposedShellPages(landing, this.kioskSettings)
            : shellPages.map((page) => page.id as string)

        return shellPages
            .filter((page) => exposed.includes(page.id))
            .map((page) => ({
                id: page.id,
                path: page.path,
                title: this.$t(`Shell.Pages.${page.id}`).toString(),
                short: this.$t(`Shell.Compact.Pages.${page.id}`).toString(),
            }))
    }

    get showSearch(): boolean {
        return this.paletteSettings.enabled && !this.shellTouchMode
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

    leaveTouchMode(): void {
        this.leaveKiosk()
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
export default toNative(ShellRail)
</script>

<style scoped>
.shell-rail {
    border-right: 1px solid var(--shell-line);
    padding: 20px 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-height: 0;
    min-width: 0;
}

@supports not (inset: 0) {
    .shell-rail > * + * {
        margin-top: 4px;
    }
}

.shell-rail__name {
    display: flex;
    align-items: center;
    gap: 4px;
    font-weight: 600;
    font-size: 15px;
    line-height: 1.5;
    min-height: 43px;
    padding: 4px 12px 16px;
}

@supports not (inset: 0) {
    .shell-rail__name > * + * {
        margin-left: 4px;
    }
}

.shell-rail__name-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.shell-rail__links {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

@supports not (inset: 0) {
    .shell-rail__links > * + * {
        margin-top: 4px;
        margin-left: 0;
    }
}

.shell-rail__link {
    padding: 12px;
    border-radius: var(--shell-radius);
    text-decoration: none;
    font-size: 15px;
    line-height: 1.5;
    color: var(--shell-text-2);
}

.shell-rail__link:hover {
    background: var(--shell-hover);
    color: var(--shell-text);
}

.shell-rail__link--active,
.shell-rail__link--active:hover {
    background: var(--shell-active);
    color: var(--shell-active-text);
    font-weight: 500;
}

.shell-rail__tools {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 2px 6px;
}

.shell-rail__tools :deep(.v-btn) {
    width: 40px !important;
    height: 40px !important;
    border-radius: var(--shell-radius);
    color: var(--shell-muted);
}

.shell-rail__tools :deep(.v-btn .v-icon) {
    font-size: 20px;
    height: 20px;
    width: 20px;
}

.shell-rail__tools :deep(.v-btn .v-icon svg) {
    height: 20px;
    width: 20px;
}

.shell-rail__about {
    width: 40px;
    height: 40px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}

.shell-rail__about :deep(.v-icon) {
    color: var(--shell-muted);
}

.shell-rail__about :deep(.v-icon svg) {
    height: 20px;
    width: 20px;
}

.shell-rail__palette :deep(.command-palette-trigger),
.shell-rail__palette :deep(.command-palette-trigger-icon) {
    display: none !important;
}

.shell-rail__search {
    min-height: 44px;
    border-radius: var(--shell-radius);
    border: 1px solid var(--shell-border);
    background: var(--shell-surface);
    color: var(--shell-muted);
    font: 400 14px var(--shell-font);
    text-align: left;
    padding: 0 12px;
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
}

@supports not (inset: 0) {
    .shell-rail__search > * + * {
        margin-left: 8px;
    }
}

.shell-rail__search:hover {
    color: var(--shell-text);
}

.shell-rail__keys {
    white-space: nowrap;
}

.shell-rail__stop {
    min-height: 48px;
    border-radius: var(--shell-radius);
    border: 1px solid var(--shell-danger);
    background: transparent;
    color: var(--shell-danger);
    font: 600 14px var(--shell-font);
    cursor: pointer;
}

.shell-rail__stop:hover:not(:disabled) {
    background: var(--shell-hover);
    background: color-mix(in srgb, var(--shell-danger) 12%, transparent);
}

.shell-rail__stop:disabled {
    opacity: 0.5;
}
</style>
