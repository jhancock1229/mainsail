<template>
    <div>
        <v-card flat>
            <v-card-text>
                <settings-row
                    :title="$t('Settings.UiSettingsTab.InterfaceShell')"
                    :sub-title="$t('Settings.UiSettingsTab.InterfaceShellDescription')">
                    <v-select
                        v-model="interfaceShell"
                        :items="interfaceShells"
                        item-title="text"
                        class="mt-0 interface-shell-select"
                        hide-details
                        variant="outlined"
                        density="compact" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.SpoolTracker')"
                    :sub-title="$t('Settings.UiSettingsTab.SpoolTrackerDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="spoolTrackerEnabled" hide-details class="mt-0 spool-tracker-switch" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.Mode')"
                    :sub-title="$t('Settings.UiSettingsTab.ModeDescription')">
                    <v-select
                        v-model="mode"
                        :items="modes"
                        item-title="text"
                        class="mt-0"
                        hide-details
                        variant="outlined"
                        density="compact" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.ShowModeToggle')"
                    :sub-title="$t('Settings.UiSettingsTab.ShowModeToggleDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="showModeToggle" hide-details class="mt-0 show-mode-toggle-switch" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.Theme')"
                    :sub-title="$t('Settings.UiSettingsTab.ThemeDescription')">
                    <v-select
                        v-model="themeName"
                        :items="themes"
                        item-title="text"
                        class="mt-0"
                        hide-details
                        variant="outlined"
                        density="compact" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row :title="$t('Settings.UiSettingsTab.Logo')">
                    <v-btn
                        v-if="logoColor.toLowerCase() !== defaultLogoColor.toLowerCase()"
                        size="small"
                        variant="text"
                        class="minwidth-0"
                        @click="logoColor = defaultLogoColor">
                        <v-icon size="small">{{ mdiRestart }}</v-icon>
                    </v-btn>
                    <v-menu location="bottom left" :close-on-content-click="false">
                        <template #activator="{ props }">
                            <v-btn v-bind="props" :color="logoColor" class="minwidth-0 px-5" size="small" />
                        </template>
                        <settings-color-picker :color="logoColor" @change="updateLogoColor" />
                    </v-menu>
                </settings-row>
                <v-divider class="my-2" />
                <settings-row :title="$t('Settings.UiSettingsTab.Primary')">
                    <v-btn
                        v-if="primaryColor.toLowerCase() !== defaultPrimaryColor.toLowerCase()"
                        size="small"
                        variant="text"
                        class="minwidth-0"
                        @click="primaryColor = defaultPrimaryColor">
                        <v-icon size="small">{{ mdiRestart }}</v-icon>
                    </v-btn>
                    <v-menu location="bottom left" :close-on-content-click="false">
                        <template #activator="{ props }">
                            <v-btn v-bind="props" :color="primaryColor" class="minwidth-0 px-5" size="small" />
                        </template>
                        <settings-color-picker :color="primaryColor" @change="updatePrimaryColor" />
                    </v-menu>
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.GcodeThumbnails')"
                    :sub-title="$t('Settings.UiSettingsTab.GcodeThumbnailsDescription')"
                    :dynamic-slot-width="true">
                    <v-btn
                        variant="outlined"
                        size="small"
                        color="primary"
                        href="https://docs.mainsail.xyz/overview/features/thumbnails"
                        target="_blank">
                        {{ $t('Settings.UiSettingsTab.Guide') }}
                    </v-btn>
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.BoolBigThumbnail')"
                    :sub-title="$t('Settings.UiSettingsTab.BoolBigThumbnailDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="boolBigThumbnail" hide-details class="mt-0" />
                </settings-row>
                <template v-if="boolBigThumbnail">
                    <v-divider class="my-2" />
                    <settings-row
                        :title="$t('Settings.UiSettingsTab.PrintstatusThumbnailZoom')"
                        :sub-title="$t('Settings.UiSettingsTab.PrintstatusThumbnailZoomDescription')"
                        :dynamic-slot-width="true">
                        <v-switch v-model="printstatusThumbnailZoom" hide-details class="mt-0" />
                    </settings-row>
                    <v-divider class="my-2" />
                    <settings-row :title="$t('Settings.UiSettingsTab.BigThumbnailBackground')">
                        <v-btn
                            v-if="bigThumbnailBackground.toLowerCase() !== defaultBigThumbnailBackground.toLowerCase()"
                            size="small"
                            variant="text"
                            class="minwidth-0"
                            @click="bigThumbnailBackground = defaultBigThumbnailBackground">
                            <v-icon size="small">{{ mdiRestart }}</v-icon>
                        </v-btn>
                        <v-menu location="bottom left" :close-on-content-click="false">
                            <template #activator="{ props }">
                                <v-btn
                                    v-bind="props"
                                    :color="bigThumbnailBackground"
                                    class="minwidth-0 px-5"
                                    size="small" />
                            </template>
                            <settings-color-picker
                                :color="bigThumbnailBackground"
                                @change="updateBigThumbnailBackground" />
                        </v-menu>
                    </settings-row>
                </template>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.DisplayCANCEL_PRINT')"
                    :sub-title="$t('Settings.UiSettingsTab.DisplayCANCEL_PRINTDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="displayCancelPrint" hide-details class="mt-0" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.ProgressAsFavicon')"
                    :sub-title="$t('Settings.UiSettingsTab.ProgressAsFaviconDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="progressAsFavicon" hide-details class="mt-0" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.LockSliders')"
                    :sub-title="$t('Settings.UiSettingsTab.LockSlidersDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="lockSliders" hide-details class="mt-0" />
                </settings-row>
                <v-divider class="my-2" />
                <v-expand-transition>
                    <settings-row
                        v-show="lockSliders"
                        :title="$t('Settings.UiSettingsTab.LockSlidersDelay')"
                        :sub-title="$t('Settings.UiSettingsTab.LockSlidersDelayDescription')"
                        :dynamic-slot-width="true">
                        <v-text-field
                            v-model="lockSlidersDelay"
                            class="mt-0"
                            :prepend-icon="mdiTimerOutline"
                            :style="isMobile ? { 'max-width': '140px' } : {}"
                            label="Timeout"
                            type="number"
                            :rules="[(t) => t >= 0]"
                            min="0"
                            step="0.5"
                            suffix="s"
                            hide-details
                            variant="outlined"
                            density="compact"
                            hide-spin-buttons />
                    </settings-row>
                </v-expand-transition>
                <v-divider v-show="lockSliders" class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.ConfirmOnEmergencyStop')"
                    :sub-title="$t('Settings.UiSettingsTab.ConfirmOnEmergencyStopDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="confirmOnEmergencyStop" hide-details class="mt-0" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.ConfirmOnCoolDown')"
                    :sub-title="$t('Settings.UiSettingsTab.ConfirmOnCoolDownDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="confirmOnCoolDown" hide-details class="mt-0" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.ConfirmOnPowerDeviceChange')"
                    :sub-title="$t('Settings.UiSettingsTab.ConfirmOnPowerDeviceChangeDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="confirmOnPowerDeviceChange" hide-details class="mt-0" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.ConfirmOnCancelJob')"
                    :sub-title="$t('Settings.UiSettingsTab.ConfirmOnCancelJobDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="confirmOnCancelJob" hide-details class="mt-0" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.NavigationStyle')"
                    :sub-title="$t('Settings.UiSettingsTab.NavigationStyleDescription')">
                    <v-select
                        v-model="navigationStyleSetting"
                        :items="navigationStyles"
                        item-title="text"
                        class="mt-0"
                        hide-details
                        variant="outlined"
                        density="compact" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.DefaultNavigationState')"
                    :sub-title="$t('Settings.UiSettingsTab.DefaultNavigationStateDescription')">
                    <v-select
                        v-model="defaultNavigationStateSetting"
                        :items="defaultNavigationStateSettings"
                        item-title="text"
                        class="mt-0"
                        hide-details
                        variant="outlined"
                        density="compact" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.BoolHideUploadAndPrintButton')"
                    :sub-title="$t('Settings.UiSettingsTab.BoolHideUploadAndPrintButtonDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="boolHideUploadAndPrintButton" hide-details class="mt-0" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.PowerDeviceName')"
                    :sub-title="$t('Settings.UiSettingsTab.PowerDeviceNameDescription')"
                    :dynamic-slot-width="true">
                    <v-select
                        v-model="powerDeviceName"
                        :items="powerDeviceOptions"
                        item-title="text"
                        class="mt-0"
                        hide-details
                        variant="outlined"
                        density="compact" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.HideSaveConfigButtonForBedMesh')"
                    :sub-title="$t('Settings.UiSettingsTab.HideSaveConfigButtonForBedMeshDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="hideSaveConfigForBedMash" hide-details class="mt-0" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.DisableFanAnimation')"
                    :sub-title="$t('Settings.UiSettingsTab.DisableFanAnimationDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="disableFanAnimation" hide-details class="mt-0" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.ManualProbeDialog')"
                    :sub-title="$t('Settings.UiSettingsTab.ManualProbeDialogDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="boolManualProbeDialog" hide-details class="mt-0" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.BedScrewsDialog')"
                    :sub-title="$t('Settings.UiSettingsTab.BedScrewsDialogDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="boolBedScrewsDialog" hide-details class="mt-0" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.ScrewsTiltAdjustDialog')"
                    :sub-title="$t('Settings.UiSettingsTab.ScrewsTiltAdjustDialogDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="boolScrewsTiltAdjustDialog" hide-details class="mt-0" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.TempchartHeight')"
                    :sub-title="$t('Settings.UiSettingsTab.TempchartHeightDescription')">
                    <v-slider
                        :model-value="sliderValue('tempchartHeight')"
                        hide-details
                        :min="100"
                        :max="500"
                        :step="1"
                        :label="sliderValue('tempchartHeight') + 'px'"
                        @update:model-value="moveSlider('tempchartHeight', $event)" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.HideUpdateWarnings')"
                    :sub-title="$t('Settings.UiSettingsTab.HideUpdateWarningsDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="hideUpdateWarnings" hide-details class="mt-0" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.DashboardFilesLimit')"
                    :sub-title="$t('Settings.UiSettingsTab.DashboardFilesLimitDescription')">
                    <v-slider
                        :model-value="sliderValue('dashboardFilesLimit')"
                        hide-details
                        :min="0"
                        :max="10"
                        :step="1"
                        :label="
                            $t('Settings.UiSettingsTab.DashboardFilesLimitLabel', {
                                count: sliderValue('dashboardFilesLimit'),
                            })
                        "
                        @update:model-value="moveSlider('dashboardFilesLimit', $event)" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.DashboardFilesFilter')"
                    :sub-title="$t('Settings.UiSettingsTab.DashboardFilesFilterDescription')">
                    <v-select
                        v-model="dashboardFilesFilter"
                        :items="dashboardFilesFilters"
                        item-title="text"
                        multiple
                        hide-details
                        density="compact"
                        variant="outlined" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.DashboardHistoryLimit')"
                    :sub-title="$t('Settings.UiSettingsTab.DashboardHistoryLimitDescription')">
                    <v-slider
                        :model-value="sliderValue('dashboardHistoryLimit')"
                        hide-details
                        :min="0"
                        :max="10"
                        :step="1"
                        :label="
                            $t('Settings.UiSettingsTab.DashboardHistoryLimitLabel', {
                                count: sliderValue('dashboardHistoryLimit'),
                            })
                        "
                        @update:model-value="moveSlider('dashboardHistoryLimit', $event)" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row
                    :title="$t('Settings.UiSettingsTab.HideOtherInstances')"
                    :sub-title="$t('Settings.UiSettingsTab.HideOtherInstancesDescription')"
                    :dynamic-slot-width="true">
                    <v-switch v-model="hideOtherInstances" hide-details class="mt-0" />
                </settings-row>
            </v-card-text>
        </v-card>
    </div>
</template>

<script lang="ts">
import { DEFAULT_INTERFACE_SHELL, InterfaceShell } from '@/plugins/shellNavigation'
import { resolveSpoolTrackerSettings } from '@/plugins/spoolTracker'
import { Component, Watch, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import SettingsRow from '@/components/settings/SettingsRow.vue'
import SettingsColorPicker from '@/components/settings/SettingsColorPicker.vue'
import { defaultLogoColor, defaultPrimaryColor, defaultBigThumbnailBackground, themes } from '@/store/variables'
import { Debounce } from '@/plugins/debounce'
import { mdiRestart, mdiTimerOutline } from '@mdi/js'
import { ServerPowerStateDevice } from '@/store/server/power/types'
import ThemeMixin from '@/components/mixins/theme'
import { clearColorObject } from '@/plugins/helpers'

type SliderSetting = 'tempchartHeight' | 'dashboardFilesLimit' | 'dashboardHistoryLimit'

@Component({
    components: { SettingsRow, SettingsColorPicker },
})
class SettingsUiSettingsTab extends mixins(BaseMixin, ThemeMixin) {
    mdiRestart = mdiRestart
    mdiTimerOutline = mdiTimerOutline

    defaultBigThumbnailBackground = defaultBigThumbnailBackground

    // Slider values that are not saved yet. Vue 2's v-model.lazy saved a slider on change; a draft keeps the thumb
    // moving and saves the value once the slider rests, from the pointer and from the keyboard alike.
    sliderDrafts: Partial<Record<SliderSetting, number>> = {}

    get interfaceShells(): { text: string; value: InterfaceShell }[] {
        return [
            { text: this.$t('Settings.UiSettingsTab.InterfaceShellNew').toString(), value: 'new' },
            { text: this.$t('Settings.UiSettingsTab.InterfaceShellHelm').toString(), value: 'helm' },
            { text: this.$t('Settings.UiSettingsTab.InterfaceShellClassic').toString(), value: 'classic' },
        ]
    }

    get interfaceShell(): InterfaceShell {
        const stored = this.$store.state.gui.uiSettings.interfaceShell

        return stored === 'classic' || stored === 'helm' ? stored : DEFAULT_INTERFACE_SHELL
    }

    set interfaceShell(newVal: InterfaceShell) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.interfaceShell', value: newVal })
    }

    get spoolTrackerEnabled(): boolean {
        return resolveSpoolTrackerSettings(this.$store.state.gui.spoolTracker).enabled
    }

    set spoolTrackerEnabled(newVal: boolean) {
        this.$store.dispatch('gui/saveSetting', { name: 'spoolTracker.enabled', value: newVal })
    }

    get mode() {
        return this.$store.state.gui.uiSettings.mode
    }

    set mode(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.mode', value: newVal })
    }

    get themeName() {
        return this.$store.getters['gui/theme']
    }

    set themeName(newVal: string) {
        const newTheme = themes.find((theme) => theme.name === newVal)
        if (this.logoColor === this.defaultLogoColor) {
            this.logoColor = newTheme?.colorLogo ?? defaultLogoColor
        }
        if (this.primaryColor === this.defaultPrimaryColor) {
            this.primaryColor = newTheme?.colorPrimary ?? defaultPrimaryColor
        }

        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.theme', value: newVal })
    }

    get modes() {
        return [
            {
                text: this.$t('Settings.UiSettingsTab.ThemeDark'),
                value: 'dark',
            },
            {
                text: this.$t('Settings.UiSettingsTab.ThemeLight'),
                value: 'light',
            },
            {
                text: this.$t('Settings.UiSettingsTab.ThemeAuto'),
                value: 'auto',
            },
        ]
    }

    get showModeToggle(): boolean {
        return this.$store.state.gui.uiSettings.showModeToggle ?? true
    }

    set showModeToggle(newVal: boolean) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.showModeToggle', value: newVal })
    }

    get themes() {
        return themes.map((theme) => {
            return {
                text: theme.displayName,
                value: theme.name,
            }
        })
    }

    get logoColor() {
        return this.$store.state.gui.uiSettings.logo
    }

    set logoColor(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.logo', value: newVal })
    }

    get defaultLogoColor() {
        return this.theme?.colorLogo ?? defaultLogoColor
    }

    get defaultPrimaryColor() {
        return this.theme?.colorPrimary ?? defaultPrimaryColor
    }

    get primaryColor() {
        return this.$store.state.gui.uiSettings.primary
    }

    set primaryColor(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.primary', value: newVal })
    }

    get boolBigThumbnail() {
        return this.$store.state.gui.uiSettings.boolBigThumbnail
    }

    set boolBigThumbnail(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.boolBigThumbnail', value: newVal })
    }

    get bigThumbnailBackground() {
        return this.$store.state.gui.uiSettings.bigThumbnailBackground
    }

    set bigThumbnailBackground(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.bigThumbnailBackground', value: newVal })
    }

    get displayCancelPrint() {
        return this.$store.state.gui.uiSettings.displayCancelPrint
    }

    set displayCancelPrint(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.displayCancelPrint', value: newVal })
    }

    get progressAsFavicon() {
        return this.$store.state.gui.uiSettings.progressAsFavicon
    }

    set progressAsFavicon(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.progressAsFavicon', value: newVal })
    }

    get confirmOnEmergencyStop() {
        return this.$store.state.gui.uiSettings.confirmOnEmergencyStop
    }

    set confirmOnEmergencyStop(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.confirmOnEmergencyStop', value: newVal })
    }

    get confirmOnCoolDown() {
        return this.$store.state.gui.uiSettings.confirmOnCoolDown
    }

    set confirmOnCoolDown(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.confirmOnCoolDown', value: newVal })
    }

    get confirmOnPowerDeviceChange() {
        return this.$store.state.gui.uiSettings.confirmOnPowerDeviceChange
    }

    set confirmOnPowerDeviceChange(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.confirmOnPowerDeviceChange', value: newVal })
    }

    get confirmOnCancelJob() {
        return this.$store.state.gui.uiSettings.confirmOnCancelJob
    }

    set confirmOnCancelJob(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.confirmOnCancelJob', value: newVal })
    }

    get lockSliders() {
        return this.$store.state.gui.uiSettings.lockSlidersOnTouchDevices
    }

    set lockSliders(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.lockSlidersOnTouchDevices', value: newVal })
    }

    get lockSlidersDelay() {
        return this.$store.state.gui.uiSettings.lockSlidersDelay
    }

    set lockSlidersDelay(newVal) {
        const value = Number(newVal)
        if (!Number.isFinite(value) || value < 0) return

        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.lockSlidersDelay', value })
    }

    get boolWideNavDrawer() {
        return this.$store.state.gui.uiSettings.boolWideNavDrawer ?? false
    }

    get navigationStyleSetting() {
        return this.$store.state.gui.uiSettings.navigationStyle
    }

    set navigationStyleSetting(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.navigationStyle', value: newVal })
    }

    get navigationStyles() {
        return [
            {
                text: this.$t('Settings.UiSettingsTab.NavigationStyleIconsOnly'),
                value: 'iconsOnly',
            },
            {
                text: this.$t('Settings.UiSettingsTab.NavigationStyleIconsAndText'),
                value: 'iconsAndText',
            },
        ]
    }

    get defaultNavigationStateSetting() {
        return this.$store.state.gui.uiSettings.defaultNavigationStateSetting
    }

    set defaultNavigationStateSetting(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.defaultNavigationStateSetting', value: newVal })
    }

    get defaultNavigationStateSettings() {
        return [
            {
                text: this.$t('Settings.UiSettingsTab.DefaultNavigationStateAlwaysOpen'),
                value: 'alwaysOpen',
            },
            {
                text: this.$t('Settings.UiSettingsTab.DefaultNavigationStateAlwaysClosed'),
                value: 'alwaysClosed',
            },
            {
                text: this.$t('Settings.UiSettingsTab.DefaultNavigationStateLastState'),
                value: 'lastState',
            },
        ]
    }

    get boolHideUploadAndPrintButton() {
        return this.$store.state.gui.uiSettings.boolHideUploadAndPrintButton ?? false
    }

    set boolHideUploadAndPrintButton(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.boolHideUploadAndPrintButton', value: newVal })
    }

    get powerDevices() {
        return this.$store.getters['server/power/getDevices'] ?? []
    }

    get autoPowerDevice() {
        return (
            this.powerDevices.find((device: ServerPowerStateDevice) => device.device.toLowerCase() === 'printer')
                ?.device ?? '--'
        )
    }

    get powerDeviceName() {
        return this.$store.state.gui.uiSettings.powerDeviceName ?? null
    }

    set powerDeviceName(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.powerDeviceName', value: newVal })
    }

    get powerDeviceOptions() {
        const items: { text: string; value: string | null }[] = [
            { text: `Auto (${this.autoPowerDevice})`, value: null },
        ]

        this.powerDevices.forEach((device: ServerPowerStateDevice) => {
            items.push({
                text: `${device.device} (${device.type})`,
                value: device.device.toString(),
            })
        })

        return items
    }

    get hideSaveConfigForBedMash() {
        return this.$store.state.gui.uiSettings.hideSaveConfigForBedMash ?? false
    }

    set hideSaveConfigForBedMash(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.hideSaveConfigForBedMash', value: newVal })
    }

    get disableFanAnimation() {
        return this.$store.state.gui.uiSettings.disableFanAnimation ?? false
    }

    set disableFanAnimation(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.disableFanAnimation', value: newVal })
    }

    get boolManualProbeDialog() {
        return this.$store.state.gui.uiSettings.boolManualProbeDialog ?? true
    }

    set boolManualProbeDialog(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.boolManualProbeDialog', value: newVal })
    }

    get boolBedScrewsDialog() {
        return this.$store.state.gui.uiSettings.boolBedScrewsDialog ?? true
    }

    set boolBedScrewsDialog(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.boolBedScrewsDialog', value: newVal })
    }

    get boolScrewsTiltAdjustDialog() {
        return this.$store.state.gui.uiSettings.boolScrewsTiltAdjustDialog ?? true
    }

    set boolScrewsTiltAdjustDialog(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.boolScrewsTiltAdjustDialog', value: newVal })
    }

    get printstatusThumbnailZoom() {
        return this.$store.state.gui.uiSettings.printstatusThumbnailZoom ?? true
    }

    set printstatusThumbnailZoom(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.printstatusThumbnailZoom', value: newVal })
    }

    get tempchartHeight() {
        return this.$store.state.gui.uiSettings.tempchartHeight ?? 250
    }

    set tempchartHeight(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.tempchartHeight', value: newVal })
    }

    get hideUpdateWarnings() {
        return this.$store.state.gui.uiSettings.hideUpdateWarnings ?? false
    }

    set hideUpdateWarnings(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.hideUpdateWarnings', value: newVal })
    }

    get dashboardFilesLimit() {
        return this.$store.state.gui.uiSettings.dashboardFilesLimit ?? 5
    }

    set dashboardFilesLimit(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.dashboardFilesLimit', value: newVal })
    }

    get dashboardFilesFilter() {
        return this.$store.state.gui.uiSettings.dashboardFilesFilter ?? []
    }

    set dashboardFilesFilter(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.dashboardFilesFilter', value: newVal })
    }

    get dashboardFilesFilters() {
        return [
            {
                text: this.$t('Settings.UiSettingsTab.DashboardFilesFilterNew'),
                value: 'new',
            },
            {
                text: this.$t('Settings.UiSettingsTab.DashboardFilesFilterFailed'),
                value: 'failed',
            },
            {
                text: this.$t('Settings.UiSettingsTab.DashboardFilesFilterCompleted'),
                value: 'completed',
            },
        ]
    }

    get dashboardHistoryLimit() {
        return this.$store.state.gui.uiSettings.dashboardHistoryLimit ?? 5
    }

    set dashboardHistoryLimit(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.dashboardHistoryLimit', value: newVal })
    }

    get hideOtherInstances() {
        return this.$store.state.gui.uiSettings.hideOtherInstances ?? false
    }

    set hideOtherInstances(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.hideOtherInstances', value: newVal })
    }

    sliderValue(name: SliderSetting): number {
        return this.sliderDrafts[name] ?? this[name]
    }

    moveSlider(name: SliderSetting, value: number): void {
        this.sliderDrafts = { ...this.sliderDrafts, [name]: value }
        this.saveSliders()
    }

    @Debounce(500)
    saveSliders(): void {
        const drafts = this.sliderDrafts
        this.sliderDrafts = {}
        for (const name of Object.keys(drafts) as SliderSetting[]) this[name] = drafts[name] ?? this[name]
    }

    @Debounce(500)
    updateLogoColor(newVal: string) {
        this.logoColor = clearColorObject(newVal)
    }

    @Debounce(500)
    updatePrimaryColor(newVal: string) {
        this.primaryColor = clearColorObject(newVal)
    }

    @Debounce(500)
    updateBigThumbnailBackground(newVal: string) {
        this.bigThumbnailBackground = clearColorObject(newVal)
    }

    @Watch('theme')
    onThemeChanged(newVal: string) {
        const theme = themes.find((theme) => theme.name === newVal)

        // stop here when no theme was found with this name
        if (!theme) return

        // update logo color to theme logo color if the theme has a colorLogo
        if (theme.colorLogo) this.logoColor = theme.colorLogo
    }
}
export default toNative(SettingsUiSettingsTab)
</script>
