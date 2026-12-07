<template>
    <div v-if="klipperState !== 'ready' && socketIsConnected">
        <v-alert
            v-if="klippyIsConnected"
            :color="messageType.color"
            density="compact"
            variant="tonal"
            border="start"
            class="mb-0 mb-6">
            <!-- KLIPPER MESSAGE TITLE -->
            <p class="font-weight-medium d-flex align-center">
                <v-icon :color="messageType.color" class="pr-2">{{ messageType.icon }}</v-icon>
                {{ serviceReportsKlipper }}
            </p>
            <!-- KLIPPER MESSAGE -->
            <div v-if="klippy_message !== null">
                <error-explainer v-if="explanation" :explanation="explanation" :color="messageType.color" />
                <pre v-else style="white-space: pre-wrap">{{ klippy_message.trim() }}</pre>
                <v-divider class="mt-2 pb-3" />
                <v-row>
                    <!-- RESTART BUTTONS -->
                    <v-col>
                        <v-btn
                            v-if="!suggestedActions.includes('restart')"
                            size="small"
                            variant="outlined"
                            :class="buttonClasses"
                            @click="restart">
                            <v-icon class="mr-sm-2">{{ mdiRestart }}</v-icon>
                            {{ $t('Panels.KlippyStatePanel.Restart') }}
                        </v-btn>
                        <v-btn
                            v-if="!suggestedActions.includes('firmwareRestart')"
                            size="small"
                            variant="outlined"
                            :class="buttonClasses"
                            @click="firmwareRestart">
                            <v-icon class="mr-sm-2">{{ mdiRestart }}</v-icon>
                            {{ $t('Panels.KlippyStatePanel.FirmwareRestart') }}
                        </v-btn>
                    </v-col>
                    <!-- LOG DOWNLOAD BUTTONS -->
                    <v-col>
                        <v-btn
                            v-if="!suggestedActions.includes('klipperLog')"
                            :href="apiUrl + '/server/files/klippy.log'"
                            size="small"
                            variant="outlined"
                            :class="buttonClasses"
                            @click="downloadLog">
                            <v-icon class="mr-2">{{ mdiDownload }}</v-icon>
                            {{ $t('Panels.KlippyStatePanel.KlipperLog') }}
                        </v-btn>
                        <v-btn
                            :href="apiUrl + '/server/files/moonraker.log'"
                            size="small"
                            variant="outlined"
                            :class="buttonClasses"
                            @click="downloadLog">
                            <v-icon class="mr-2">{{ mdiDownload }}</v-icon>
                            {{ $t('Panels.KlippyStatePanel.MoonrakerLog') }}
                        </v-btn>
                    </v-col>
                </v-row>
            </div>
            <!-- LOADER -->
            <v-card-text v-else class="text-center py-3">
                <v-progress-circular indeterminate :color="messageType.color" />
            </v-card-text>
        </v-alert>
        <!-- Power OFF panel -->
        <v-alert v-else-if="isPrinterPowerOff" density="compact" variant="tonal" border="start" class="mb-6">
            <p class="font-weight-medium d-flex align-center">
                <v-icon class="pr-2">{{ messageType.icon }}</v-icon>
                {{ $t('Panels.KlippyStatePanel.PrinterSwitchedOff') }}
            </p>
            <p>{{ $t('Panels.KlippyStatePanel.PrinterSwitchedOffDescription') }}</p>
            <v-row>
                <v-col class="text-center">
                    <v-btn size="small" variant="outlined" :class="powerButtonClasses" @click="powerOn">
                        <v-icon class="mr-sm-2">{{ mdiPower }}</v-icon>
                        {{ $t('Panels.KlippyStatePanel.PowerOn') }}
                    </v-btn>
                </v-col>
            </v-row>
        </v-alert>
        <!-- DISCONNECTED INFOGRAPHIC -->
        <v-alert
            v-else-if="klipperState === 'disconnected'"
            density="compact"
            variant="tonal"
            border="start"
            class="mb-6">
            <p class="font-weight-medium d-flex align-center">
                <v-icon class="pr-2">{{ messageType.icon }}</v-icon>
                {{ serviceReportsMoonraker }}
            </p>
            <connection-status :moonraker="true" :klipper="false" />
            <p class="mt-2 mb-0 text-center">{{ $t('Panels.KlippyStatePanel.MoonrakerCannotConnect') }}</p>
            <p class="mb-0 text-center">{{ $t('Panels.KlippyStatePanel.CheckKlippyAndUdsAddress') }}</p>
        </v-alert>
    </div>
</template>

<script lang="ts">
import { Component, Watch, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '../mixins/base'
import ConnectionStatus from '../ui/ConnectionStatus.vue'
import Panel from '@/components/ui/Panel.vue'
import ErrorExplainer from '@/components/ui/ErrorExplainer.vue'
import { ErrorActionId, ErrorExplanation, explainError, isKlipperFault } from '@/plugins/errorExplainer'
import { resolveAlertSettings } from '@/plugins/notificationRules'
import {
    mdiRestart,
    mdiDownload,
    mdiMessageOutline,
    mdiAlertOutline,
    mdiRocketLaunch,
    mdiConnection,
    mdiPrinter3d,
    mdiPower,
} from '@mdi/js'

@Component({
    components: { Panel, ConnectionStatus, ErrorExplainer },
})
class KlippyStatePanel extends mixins(BaseMixin) {
    mdiPrinter3d = mdiPrinter3d
    mdiRestart = mdiRestart
    mdiDownload = mdiDownload
    mdiPower = mdiPower

    lastKlippyMessage: string | null = null

    get currentKlippyMessage(): string | null {
        return this.$store.state.server.klippy_message ?? null
    }

    get klippy_message(): string | null {
        return this.currentKlippyMessage ?? this.lastKlippyMessage
    }

    get explanation(): ErrorExplanation | null {
        if (!resolveAlertSettings(this.$store.state.gui.alerts).explainErrors) return null
        if (!isKlipperFault(this.klipperState)) return null

        return explainError(this.klippy_message, { klipperState: this.klipperState })
    }

    get suggestedActions(): ErrorActionId[] {
        return this.explanation?.actions ?? []
    }

    get messageType(): { color: string; icon: string } {
        switch (this.klipperState) {
            case 'startup':
                return { color: 'info', icon: mdiRocketLaunch }
            case 'shutdown':
                return { color: 'warning', icon: mdiAlertOutline }
            case 'error':
                return { color: 'error', icon: mdiAlertOutline }
            case 'disconnected':
                return { color: '', icon: mdiConnection }
            default:
                return { color: '', icon: mdiMessageOutline }
        }
    }

    get textColorClass(): string {
        return this.messageType.color ? `text-${this.messageType.color}` : ''
    }

    get buttonClasses() {
        return [this.textColorClass, 'my-1', 'w-100']
    }

    get powerButtonClasses() {
        return [this.textColorClass, 'my-1']
    }

    get serviceReportsKlipper() {
        return `${this.$t('Panels.KlippyStatePanel.ServiceReports', {
            service: 'Klipper',
        })}: ${this.klipperState.toUpperCase()}`
    }

    get serviceReportsMoonraker() {
        return `${this.$t('Panels.KlippyStatePanel.ServiceReports', {
            service: 'Moonraker',
        })}: ${this.klipperState.toUpperCase()}`
    }

    @Watch('klipperState')
    klipperStateChanged(): void {
        this.lastKlippyMessage = this.currentKlippyMessage
    }

    @Watch('currentKlippyMessage', { immediate: true })
    currentKlippyMessageChanged(message: string | null): void {
        if (message !== null) this.lastKlippyMessage = message
    }

    restart() {
        this.$socket.emit('printer.restart', {}, { loading: 'restart' })
    }

    firmwareRestart() {
        this.$socket.emit('printer.firmware_restart', {}, { loading: 'firmwareRestart' })
    }

    downloadLog(event: MouseEvent) {
        event.preventDefault()

        const target = event.target as HTMLElement | null
        const href = target?.closest('a')?.href ?? ''
        if (href) window.open(href)
    }

    powerOn() {
        this.$socket.emit(
            'machine.device_power.post_device',
            {
                device: this.printerPowerDevice,
                action: 'on',
            },
            { action: 'server/power/responseToggle' }
        )
    }
}
export default toNative(KlippyStatePanel)
</script>
