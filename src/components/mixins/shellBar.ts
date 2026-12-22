import { Component, mixins } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { systemPrefersDarkQuery, toggledThemeMode } from '@/plugins/themeMode'

@Component
export default class ShellBarMixin extends mixins(BaseMixin) {
    showEmergencyStopDialog = false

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
