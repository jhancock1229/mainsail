<template>
    <div class="shell" :class="shellClasses">
        <helm-bar v-if="helm" />
        <shell-rail v-else :compact="shellCompact" />
        <main class="shell__main">
            <helm-sections v-if="helm && compact && !showPrintScreen" />
            <helm-print-screen v-if="showPrintScreen" key="helm-print" />
            <component :is="pageComponent" v-else :key="shellLocation.page" :tab="shellLocation.tab" />
        </main>
        <shell-sections v-if="compactShell" />
        <start-print-dialog
            v-if="uploadedFile"
            :model-value="true"
            :file="uploadedFile"
            current-path=""
            @update:model-value="closeUploadPrompt" />
    </div>
</template>

<script lang="ts">
import { Component, Prop, Watch, mixins, toNative } from 'vue-facing-decorator'
import ShellMixin from '@/components/mixins/shell'
import SpoolTrackerMixin from '@/components/mixins/spoolTracker'
import StartPrintDialog from '@/components/dialogs/StartPrintDialog.vue'
import { shellUpload } from '@/plugins/shellUpload'
import { SpoolUsage } from '@/plugins/spoolTracker'
import ShellRail from '@/components/shell/ShellRail.vue'
import ShellSections from '@/components/shell/ShellSections.vue'
import HelmBar from '@/components/helm/HelmBar.vue'
import HelmPrintScreen from '@/components/helm/HelmPrintScreen.vue'
import HelmSections from '@/components/helm/HelmSections.vue'
import ShellHomePage from '@/components/shell/ShellHomePage.vue'
import ShellPrintPage from '@/components/shell/ShellPrintPage.vue'
import ShellTunePage from '@/components/shell/ShellTunePage.vue'
import ShellFixPage from '@/components/shell/ShellFixPage.vue'
import ShellMachinePage from '@/components/shell/ShellMachinePage.vue'
import ShellSettingsPage from '@/components/shell/ShellSettingsPage.vue'
import { buildShellSettingsTabs } from '@/components/shell/settingsTabs'
import { commandPaletteBus, OPEN_SETTINGS_TAB, PaletteSettingsTab } from '@/plugins/commandPaletteBus'
import { EventBus } from '@/plugins/eventBus'
import { listenToMedia } from '@/plugins/mediaQuery'
import { SHELL_MIN_WIDTH, shellPath } from '@/plugins/shellNavigation'

@Component({
    components: {
        HelmBar,
        HelmPrintScreen,
        HelmSections,
        ShellRail,
        ShellSections,
        ShellHomePage,
        ShellPrintPage,
        ShellTunePage,
        ShellFixPage,
        ShellMachinePage,
        ShellSettingsPage,
        StartPrintDialog,
    },
})
class TheShell extends mixins(ShellMixin, SpoolTrackerMixin) {
    @Prop({ type: Boolean, default: false }) declare readonly helm: boolean

    compact = false
    kiosk = false

    private stopListening: (() => void)[] = []

    /** A small landscape display (a 5 in or 3.5 in touchscreen) shows the dedicated print screen while a print runs. */
    get showPrintScreen(): boolean {
        return (
            this.helm &&
            this.kiosk &&
            this.shellLocation.page === 'home' &&
            ['printing', 'paused', 'finished'].includes(this.shellHomeState)
        )
    }

    /** The compact layout of the new interface (narrow screens or touch mode). Helm has its own small-screen layout. */
    get compactShell(): boolean {
        return !this.helm && this.shellCompact
    }

    get shellClasses(): Record<string, boolean> {
        const page = `shell--${this.shellLocation.page}`
        // Helm keeps its own small-screen classes, so the compact rules of the new interface do not reach its layout
        if (this.helm) return { [page]: true, 'shell--helm': true, 'shell--kiosk': this.kiosk }

        return { [page]: true, 'shell--compact': this.shellCompact }
    }

    get pageComponent(): string {
        return `shell-${this.shellLocation.page}-page`
    }

    get settingsTabs(): PaletteSettingsTab[] {
        const available = this.availableShellTabs('settings').map((tab) => tab.id)

        return buildShellSettingsTabs((key) => this.$t(key).toString()).filter((tab) => available.includes(tab.name))
    }

    get uploadedFile(): { filename: string } | null {
        return shellUpload.uploadedFilename === null ? null : { filename: shellUpload.uploadedFilename }
    }

    get uploadFailed(): boolean {
        return shellUpload.failed
    }

    @Watch('spoolUsage', { immediate: true })
    persistSpoolUsage(usage: SpoolUsage): void {
        const stored = this.spoolSettings
        if (this.spoolSource !== 'builtin' || stored.loadedAt === null) return
        if (usage.usedLength === stored.usedLength && usage.lastJobId === stored.lastJobId) return

        this.$store.dispatch('gui/saveSetting', { name: 'spoolTracker', value: { ...stored, ...usage } })
    }

    @Watch('uploadedFile')
    onUploaded(file: { filename: string } | null): void {
        if (file === null) return

        this.$toast.success(this.$t('App.TopBar.UploadOfFileSuccessful', { file: file.filename }).toString())
    }

    @Watch('uploadFailed')
    onUploadFailed(failed: boolean): void {
        if (failed) this.$toast.error(this.$t('App.TopBar.CannotUploadTheFile').toString())
    }

    @Watch('compactShell', { immediate: true })
    onCompactChanged(compact: boolean): void {
        document.documentElement.classList.toggle('shell-compact', compact)
    }

    @Watch('settingsTabs', { immediate: true })
    publishTabsToCommandPalette(tabs: PaletteSettingsTab[]): void {
        commandPaletteBus.settingsTabs = tabs
    }

    mounted(): void {
        EventBus.on(OPEN_SETTINGS_TAB, this.openSettingsTab)

        this.stopListening = [
            listenToMedia(`(max-width: ${SHELL_MIN_WIDTH - 1}px)`, (matches) => (this.compact = matches)),
            listenToMedia(`(max-width: ${SHELL_MIN_WIDTH - 1}px) and (orientation: landscape)`, (matches) => {
                this.kiosk = matches
            }),
        ]
    }

    beforeUnmount(): void {
        EventBus.off(OPEN_SETTINGS_TAB, this.openSettingsTab)
        document.documentElement.classList.remove('shell-compact')
        this.stopListening.forEach((stop) => stop())
    }

    closeUploadPrompt(): void {
        shellUpload.uploadedFilename = null
    }

    openSettingsTab(name: string): void {
        const path = shellPath('settings', name)
        if (this.$route.path !== path) this.$router.push(path)
    }
}
export default toNative(TheShell)
</script>
