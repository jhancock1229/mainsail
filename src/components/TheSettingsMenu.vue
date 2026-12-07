<template>
    <div>
        <v-btn icon variant="text" rounded="0" @click="showSettings = true">
            <v-icon>{{ mdiCogs }}</v-icon>
        </v-btn>
        <!-- Vuetify 3 removes the content of a closed dialog, Vuetify 2 mounted it on the first opening and kept it:
             eager from the first opening on does the same, so the tabs do not mount (and load) at start-up -->
        <v-dialog
            v-model="showSettings"
            width="900"
            :eager="openedOnce"
            persistent
            :fullscreen="isMobile"
            scrollable
            @keydown.esc="showSettings = false">
            <panel
                :title="$t('Settings.InterfaceSettings')"
                :icon="mdiCogs"
                card-class="settings-menu-dialog"
                :margin-bottom="false"
                style="overflow: hidden"
                :height="isMobile ? 0 : 548">
                <template #buttons>
                    <v-btn icon variant="text" rounded="0" @click="showSettings = false">
                        <v-icon>{{ mdiCloseThick }}</v-icon>
                    </v-btn>
                </template>
                <template v-if="isMobile">
                    <v-tabs v-model="activeTab" :center-active="true" :show-arrows="true">
                        <v-tab v-for="(tab, index) of tabTitles" :key="index" :value="tab.name" class="justify-start">
                            <v-icon start>{{ tab.icon }}</v-icon>
                            {{ tab.title }}
                        </v-tab>
                    </v-tabs>
                </template>
                <v-row class="flex-row flex-nowrap">
                    <v-col v-if="!isMobile" cols="auto" class="pr-0">
                        <overlay-scrollbars ref="settingsTabsScroll" class="settings-tabs-bar height500">
                            <v-tabs v-model="activeTab" direction="vertical">
                                <v-tab
                                    v-for="(tab, index) of tabTitles"
                                    :key="index"
                                    :value="tab.name"
                                    class="justify-start"
                                    style="width: 200px">
                                    <v-icon start>{{ tab.icon }}</v-icon>
                                    <span class="text-truncate">{{ tab.title }}</span>
                                </v-tab>
                            </v-tabs>
                        </overlay-scrollbars>
                    </v-col>
                    <v-col :class="isMobile ? '' : 'pl-0'" :style="isMobile ? '' : 'min-width: 500px;'">
                        <overlay-scrollbars
                            ref="settingsScroll"
                            :class="'settings-tabs ' + (isMobile ? '' : 'height500')"
                            :options="{ overflowBehavior: { x: 'hidden' } }">
                            <component :is="'settings-' + activeTab + '-tab'" @scroll-to-top="scrollToTop" />
                        </overlay-scrollbars>
                    </v-col>
                </v-row>
            </panel>
        </v-dialog>
    </div>
</template>

<script lang="ts">
import { Component, Watch, Ref, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import SettingsGeneralTab from '@/components/settings/SettingsGeneralTab.vue'
import SettingsWebcamsTab from '@/components/settings/SettingsWebcamsTab.vue'
import SettingsMacrosTab from '@/components/settings/SettingsMacrosTab.vue'
import SettingsControlTab from '@/components/settings/SettingsControlTab.vue'
import SettingsConsoleTab from '@/components/settings/SettingsConsoleTab.vue'
import SettingsPresetsTab from '@/components/settings/SettingsPresetsTab.vue'
import SettingsRemotePrintersTab from '@/components/settings/SettingsRemotePrintersTab.vue'
import SettingsUiSettingsTab from '@/components/settings/SettingsUiSettingsTab.vue'
import SettingsDashboardTab from '@/components/settings/SettingsDashboardTab.vue'
import SettingsGCodeViewerTab from '@/components/settings/SettingsGCodeViewerTab.vue'
import SettingsEditorTab from '@/components/settings/SettingsEditorTab.vue'
import SettingsTimelapseTab from '@/components/settings/SettingsTimelapseTab.vue'
import SettingsNavigationTab from '@/components/settings/SettingsNavigationTab.vue'
import SettingsNotificationsTab from '@/components/settings/SettingsNotificationsTab.vue'
import SettingsCommandPaletteTab from '@/components/settings/SettingsCommandPaletteTab.vue'
import SettingsKioskTab from '@/components/settings/SettingsKioskTab.vue'
import SettingsAppearanceTab from '@/components/settings/SettingsAppearanceTab.vue'
import { commandPaletteBus, OPEN_SETTINGS_TAB, PaletteSettingsTab } from '@/plugins/commandPaletteBus'
import { EventBus } from '@/plugins/eventBus'

import Panel from '@/components/ui/Panel.vue'
import {
    mdiBellOutline,
    mdiCloseThick,
    mdiCodeTags,
    mdiCog,
    mdiCogs,
    mdiConsoleLine,
    mdiFileDocumentEditOutline,
    mdiFire,
    mdiMonitorDashboard,
    mdiPalette,
    mdiPrinter3d,
    mdiTimelapse,
    mdiTune,
    mdiVideo3d,
    mdiWebcam,
    mdiDipSwitch,
    mdiMenu,
    mdiGrid,
    mdiKeyboardOutline,
    mdiGestureTap,
    mdiBrush,
} from '@mdi/js'
import SettingsMiscellaneousTab from '@/components/settings/SettingsMiscellaneousTab.vue'
import SettingsHeightmapTab from '@/components/settings/SettingsHeightmapTab.vue'
import OverlayScrollbars from '@/components/ui/OverlayScrollbars.vue'

@Component({
    components: {
        Panel,
        SettingsUiSettingsTab,
        SettingsRemotePrintersTab,
        SettingsPresetsTab,
        SettingsConsoleTab,
        SettingsControlTab,
        SettingsMacrosTab,
        SettingsWebcamsTab,
        SettingsGeneralTab,
        SettingsDashboardTab,
        SettingsGCodeViewerTab,
        SettingsEditorTab,
        SettingsTimelapseTab,
        SettingsMiscellaneousTab,
        SettingsNavigationTab,
        SettingsNotificationsTab,
        SettingsHeightmapTab,
        SettingsCommandPaletteTab,
        SettingsKioskTab,
        SettingsAppearanceTab,
    },
})
class TheSettingsMenu extends mixins(BaseMixin) {
    @Ref() readonly settingsScroll!: InstanceType<typeof OverlayScrollbars>

    mdiCloseThick = mdiCloseThick
    mdiCogs = mdiCogs

    showSettings = false
    openedOnce = false
    activeTab = 'general'

    get tabTitles() {
        const tabs = [
            {
                icon: mdiCog,
                name: 'general',
                title: this.$t('Settings.GeneralTab.General'),
            },
            {
                icon: mdiPalette,
                name: 'ui-settings',
                title: this.$t('Settings.UiSettingsTab.UiSettings'),
            },
            {
                icon: mdiMonitorDashboard,
                name: 'dashboard',
                title: this.$t('Settings.DashboardTab.Dashboard'),
            },
            {
                icon: mdiWebcam,
                name: 'webcams',
                title: this.$t('Settings.WebcamsTab.Webcams'),
            },
            {
                icon: mdiCodeTags,
                name: 'macros',
                title: this.$t('Settings.MacrosTab.Macros'),
            },
            {
                icon: mdiTune,
                name: 'control',
                title: this.$t('Settings.ControlTab.Control'),
            },
            {
                icon: mdiConsoleLine,
                name: 'console',
                title: this.$t('Settings.ConsoleTab.Console'),
            },
            {
                icon: mdiFire,
                name: 'presets',
                title: this.$t('Settings.PresetsTab.PreheatPresets'),
            },
            {
                icon: mdiPrinter3d,
                name: 'remote-printers',
                title: this.$t('Settings.RemotePrintersTab.RemotePrinters'),
            },
            {
                icon: mdiVideo3d,
                name: 'g-code-viewer',
                title: this.$t('Settings.GCodeViewerTab.GCodeViewer'),
            },
            {
                icon: mdiFileDocumentEditOutline,
                name: 'editor',
                title: this.$t('Settings.EditorTab.Editor'),
            },
            {
                icon: mdiDipSwitch,
                name: 'miscellaneous',
                title: this.$t('Settings.MiscellaneousTab.Miscellaneous'),
            },
            {
                icon: mdiMenu,
                name: 'navigation',
                title: this.$t('Settings.NavigationTab.Navigation'),
            },
            {
                icon: mdiGrid,
                name: 'heightmap',
                title: this.$t('Settings.HeightmapTab.Heightmap'),
            },
            {
                icon: mdiBellOutline,
                name: 'notifications',
                title: this.$t('Settings.NotificationsTab.Notifications'),
            },
            {
                icon: mdiKeyboardOutline,
                name: 'command-palette',
                title: this.$t('Settings.CommandPaletteTab.CommandPalette'),
            },
            {
                icon: mdiGestureTap,
                name: 'kiosk',
                title: this.$t('Settings.KioskTab.Kiosk'),
            },
            {
                icon: mdiBrush,
                name: 'appearance',
                title: this.$t('Settings.AppearanceTab.Appearance'),
            },
        ]

        if (this.moonrakerComponents.includes('timelapse')) {
            tabs.push({
                icon: mdiTimelapse,
                name: 'timelapse',
                title: this.$t('Settings.TimelapseTab.Timelapse'),
            })
        }

        return tabs.sort((a, b) => {
            if (a.name === 'general') return -1
            if (b.name === 'general') return 1

            const stringA = a.title.toString().toLowerCase()
            const stringB = b.title.toString().toLowerCase()

            if (stringA < stringB) return -1
            if (stringA > stringB) return 1

            return 0
        })
    }

    @Watch('showSettings')
    showSettingsChanged(show: boolean): void {
        if (show) this.openedOnce = true
    }

    @Watch('activeTab')
    activeTabWatch() {
        this.scrollToTop()
    }

    @Watch('tabTitles', { immediate: true })
    publishTabsToCommandPalette(tabs: { name: string; title: unknown; icon: string }[]): void {
        commandPaletteBus.settingsTabs = tabs.map((tab): PaletteSettingsTab => ({ ...tab, title: String(tab.title) }))
    }

    mounted(): void {
        EventBus.on(OPEN_SETTINGS_TAB, this.openTab)
    }

    beforeUnmount(): void {
        EventBus.off(OPEN_SETTINGS_TAB, this.openTab)
    }

    scrollToTop() {
        this.settingsScroll?.scrollTo({ y: '0%' })
    }

    openTab(name: string): void {
        if (this.tabTitles.some((tab) => tab.name === name)) this.activeTab = name
        this.showSettings = true
    }
}
export default toNative(TheSettingsMenu)
</script>

<style scoped>
.settings-tabs {
    min-height: 100%;
    height: calc(var(--app-height) - 96px);
}

.settings-tabs-bar {
    border-right: 1px solid rgba(255, 255, 255, 0.12);
    height: 100%;
}

html.theme--light .settings-tabs-bar {
    border-right: 1px solid rgba(0, 0, 0, 0.12);
}

.settings-tabs.height500 {
    height: 500px;
    max-height: calc(var(--app-height) - 111px);
}
</style>
