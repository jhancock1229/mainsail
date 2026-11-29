<template>
    <div
        class="shell"
        :class="[
            'shell--' + shellLocation.page,
            { 'shell--helm': helm, 'shell--compact': helm && compact, 'shell--kiosk': helm && kiosk },
        ]">
        <helm-bar v-if="helm" />
        <shell-rail v-else />
        <main class="shell__main">
            <helm-sections v-if="helm && compact && !showPrintScreen" />
            <helm-print-screen v-if="showPrintScreen" key="helm-print" />
            <component :is="pageComponent" v-else :key="shellLocation.page" :tab="shellLocation.tab" />
        </main>
        <start-print-dialog
            v-if="uploadedFile"
            :value="true"
            :file="uploadedFile"
            current-path=""
            @input="closeUploadPrompt" />
    </div>
</template>

<script lang="ts">
import Component from 'vue-class-component'
import { Mixins, Prop, Watch } from 'vue-property-decorator'
import ShellMixin from '@/components/mixins/shell'
import SpoolTrackerMixin from '@/components/mixins/spoolTracker'
import StartPrintDialog from '@/components/dialogs/StartPrintDialog.vue'
import { shellUpload } from '@/plugins/shellUpload'
import { SpoolUsage } from '@/plugins/spoolTracker'
import ShellRail from '@/components/shell/ShellRail.vue'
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
import { SHELL_MIN_WIDTH, shellPath } from '@/plugins/shellNavigation'

@Component({
    components: {
        HelmBar,
        HelmPrintScreen,
        HelmSections,
        ShellRail,
        ShellHomePage,
        ShellPrintPage,
        ShellTunePage,
        ShellFixPage,
        ShellMachinePage,
        ShellSettingsPage,
        StartPrintDialog,
    },
})
export default class TheShell extends Mixins(ShellMixin, SpoolTrackerMixin) {
    @Prop({ type: Boolean, default: false }) declare readonly helm: boolean

    compact = false
    kiosk = false

    private compactQuery: MediaQueryList | null = null
    private kioskQuery: MediaQueryList | null = null

    /** A small landscape display (a 5 in or 3.5 in touchscreen) shows the dedicated print screen while a print runs. */
    get showPrintScreen(): boolean {
        return (
            this.helm &&
            this.kiosk &&
            this.shellLocation.page === 'home' &&
            ['printing', 'paused', 'finished'].includes(this.shellHomeState)
        )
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

    @Watch('settingsTabs', { immediate: true })
    publishTabsToCommandPalette(tabs: PaletteSettingsTab[]): void {
        commandPaletteBus.settingsTabs = tabs
    }

    mounted(): void {
        EventBus.$on(OPEN_SETTINGS_TAB, this.openSettingsTab)

        this.compactQuery = window.matchMedia(`(max-width: ${SHELL_MIN_WIDTH - 1}px)`)
        this.compact = this.compactQuery.matches
        this.compactQuery.addEventListener('change', this.onCompactChange)

        this.kioskQuery = window.matchMedia(`(max-width: ${SHELL_MIN_WIDTH - 1}px) and (orientation: landscape)`)
        this.kiosk = this.kioskQuery.matches
        this.kioskQuery.addEventListener('change', this.onKioskChange)
    }

    beforeDestroy(): void {
        EventBus.$off(OPEN_SETTINGS_TAB, this.openSettingsTab)
        this.compactQuery?.removeEventListener('change', this.onCompactChange)
        this.kioskQuery?.removeEventListener('change', this.onKioskChange)
    }

    onKioskChange(event: MediaQueryListEvent): void {
        this.kiosk = event.matches
    }

    onCompactChange(event: MediaQueryListEvent): void {
        this.compact = event.matches
    }

    closeUploadPrompt(): void {
        shellUpload.uploadedFilename = null
    }

    openSettingsTab(name: string): void {
        const path = shellPath('settings', name)
        if (this.$route.path !== path) this.$router.push(path)
    }
}
</script>
