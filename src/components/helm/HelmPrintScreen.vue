<template>
    <div
        class="helm-print"
        :class="[`helm-print--${state}`, { 'helm-print--tiny': tiny }, `helm-print--tab-${activeTab}`]"
        :data-state="state">
        <div v-if="tiny && isActive" class="helm-print__tabs" role="tablist" :aria-label="$t('Helm.Print.TabsLabel')">
            <button
                v-for="entry in tabs"
                :key="entry.id"
                type="button"
                role="tab"
                class="helm-print__tab"
                :aria-selected="activeTab === entry.id ? 'true' : 'false'"
                @click="tab = entry.id">
                {{ entry.label }}
            </button>
        </div>

        <div class="helm-print__grid">
            <section class="helm-print__preview" :aria-label="$t('Helm.Print.Preview')">
                <helm-model-preview
                    :percent="printPercent"
                    :finished="completed"
                    :thumbnail="thumbnailUrl"
                    :label="layerLabel"
                    :alt-text="$t('Helm.Print.PreviewAlt', { percent: shownPercent })" />
                <div v-if="!tiny && isActive" class="helm-print__temps">
                    <button
                        v-for="heater in heaters"
                        :key="heater.id"
                        type="button"
                        class="helm-print__temp"
                        :data-heater="heater.id"
                        @click="goTo('tune', 'heater-tuning')">
                        <small>{{ heater.label }}</small>
                        <b>
                            {{ heater.temperature }}°
                            <small>/ {{ heater.target }}</small>
                        </b>
                    </button>
                </div>
            </section>

            <div class="helm-print__side">
                <section class="helm-print__card helm-print__progress" :aria-label="$t('Shell.Print.Title')">
                    <div class="helm-print__file">{{ printShortFilename }}</div>
                    <template v-if="state === 'finished'">
                        <h2 class="helm-print__done">{{ doneTitle }}</h2>
                        <div class="helm-print__eta">{{ finishedLine }}</div>
                    </template>
                    <template v-else>
                        <div class="helm-print__percent">
                            {{ shownPercent }}
                            <small>%</small>
                        </div>
                        <div class="helm-print__eta">{{ etaLine }}</div>
                        <div
                            class="helm-print__track"
                            role="progressbar"
                            aria-valuemin="0"
                            aria-valuemax="100"
                            :aria-valuenow="shownPercent">
                            <i
                                :class="{ 'helm-print__fill--paused': state === 'paused' }"
                                :style="{ width: shownPercent + '%' }" />
                        </div>
                    </template>
                </section>

                <section v-if="isActive" class="helm-print__controls">
                    <div v-if="tiny" class="helm-print__temps helm-print__temps--inline">
                        <button
                            v-for="heater in heaters"
                            :key="heater.id"
                            type="button"
                            class="helm-print__temp"
                            :data-heater="heater.id"
                            @click="goTo('tune', 'heater-tuning')">
                            <small>{{ heater.label }}</small>
                            <b>
                                {{ heater.temperature }}°
                                <small>/ {{ heater.target }}</small>
                            </b>
                        </button>
                    </div>
                    <div class="helm-print__speed">
                        <p class="helm-print__label">{{ $t('Helm.Print.Speed') }}</p>
                        <div class="helm-print__modes" role="group" :aria-label="$t('Helm.Print.Speed')">
                            <button
                                v-for="mode in speedModes"
                                :key="mode.id"
                                type="button"
                                class="helm-print__mode"
                                :class="{ 'helm-print__mode--on': activeMode === mode.id }"
                                :data-mode="mode.id"
                                :aria-pressed="activeMode === mode.id ? 'true' : 'false'"
                                @click="setSpeed(mode.id)">
                                <v-icon class="helm-print__mode-icon" aria-hidden="true">
                                    {{ speedIcon(mode.id) }}
                                </v-icon>
                                {{ $t(`Helm.Print.Modes.${mode.id}`) }}
                            </button>
                        </div>
                        <p v-if="activeMode === null" class="helm-print__custom">
                            {{ $t('Helm.Print.CustomSpeed', { percent: speedPercent }) }}
                        </p>
                    </div>
                    <div v-if="toggles.length" class="helm-print__toggles" :style="{ '--count': toggles.length }">
                        <button
                            v-for="toggle in toggles"
                            :key="toggle.id"
                            type="button"
                            class="helm-print__toggle"
                            :class="{ 'helm-print__toggle--on': isOn(toggle) }"
                            :data-toggle="toggle.id"
                            :aria-pressed="isOn(toggle) ? 'true' : 'false'"
                            @click="flip(toggle)">
                            <v-icon class="helm-print__toggle-icon" aria-hidden="true">{{ toggleIcon(toggle) }}</v-icon>
                            {{ $t(`Helm.Print.Toggles.${toggle.id}`) }}
                            <small>{{ isOn(toggle) ? $t('Helm.Print.On') : $t('Helm.Print.Off') }}</small>
                        </button>
                    </div>
                </section>

                <div class="helm-print__actions">
                    <template v-if="state === 'finished'">
                        <button type="button" class="helm-print__button helm-print__button--main" @click="reprintJob">
                            <v-icon class="helm-print__icon" aria-hidden="true">{{ mdiReplay }}</v-icon>
                            {{ $t('Shell.Print.PrintAgain') }}
                        </button>
                        <button type="button" class="helm-print__button" @click="clearJob">
                            <v-icon class="helm-print__icon" aria-hidden="true">{{ mdiCheck }}</v-icon>
                            {{ $t('Shell.Print.Done') }}
                        </button>
                    </template>
                    <template v-else>
                        <button
                            v-if="state === 'printing'"
                            type="button"
                            class="helm-print__button helm-print__button--main"
                            data-action="pause"
                            :disabled="loadings.includes('statusPrintPause')"
                            @click="pauseJob">
                            <v-icon class="helm-print__icon" aria-hidden="true">{{ mdiPause }}</v-icon>
                            {{ $t('Shell.Print.Pause') }}
                        </button>
                        <button
                            v-else
                            type="button"
                            class="helm-print__button helm-print__button--accent"
                            data-action="resume"
                            :disabled="loadings.includes('statusPrintResume')"
                            @click="resumeJob">
                            <v-icon class="helm-print__icon" aria-hidden="true">{{ mdiPlay }}</v-icon>
                            {{ $t('Shell.Print.Resume') }}
                        </button>
                        <button type="button" class="helm-print__button" data-action="cancel" @click="askCancelJob">
                            <v-icon class="helm-print__icon" aria-hidden="true">{{ mdiCloseCircleOutline }}</v-icon>
                            {{ $t('Shell.Print.Cancel') }}
                        </button>
                    </template>
                </div>
            </div>
        </div>

        <confirmation-dialog
            v-model="showCancelJobDialog"
            :icon="mdiStopCircleOutline"
            :title="$t('CancelJobDialog.CancelJob')"
            :text="$t('CancelJobDialog.AreYouSure')"
            :action-button-text="$t('Buttons.Yes')"
            :cancel-button-text="$t('Buttons.No')"
            @action="cancelJob" />
    </div>
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import {
    mdiAirFilter,
    mdiCheck,
    mdiCloseCircleOutline,
    mdiFan,
    mdiLeaf,
    mdiLightbulbOn,
    mdiLightbulbOutline,
    mdiPause,
    mdiPlay,
    mdiReplay,
    mdiRocketLaunch,
    mdiSpeedometer,
    mdiSpeedometerMedium,
    mdiStopCircleOutline,
} from '@mdi/js'
import ShellPrintMixin from '@/components/mixins/shellPrint'
import ConfirmationDialog from '@/components/dialogs/ConfirmationDialog.vue'
import { escapePath } from '@/plugins/helpers'
import { listenToMedia } from '@/plugins/mediaQuery'
import {
    HelmSpeedMode,
    helmSpeedModes,
    HelmSpeedModeId,
    helmSpeedScript,
    HelmThumbnail,
    HelmToggle,
    isHelmToggleOn,
    matchHelmSpeedMode,
    pickHelmThumbnail,
    resolveHelmToggles,
} from '@/plugins/helmPrint'

type HelmTab = 'progress' | 'preview' | 'controls'

interface HeaterChip {
    id: string
    label: string
    temperature: number
    target: number
}

/**
 * The print screen for small landscape displays (a 5 in or 3.5 in touchscreen): the model preview,
 * one progress card, speed modes, the toggles the printer has, and Pause as the one main action.
 * On the smallest screens the same parts are split over three tabs.
 */
@Component({ components: { ConfirmationDialog } })
class HelmPrintScreen extends mixins(ShellPrintMixin) {
    mdiAirFilter = mdiAirFilter
    mdiCheck = mdiCheck
    mdiFan = mdiFan
    mdiLeaf = mdiLeaf
    mdiLightbulbOn = mdiLightbulbOn
    mdiLightbulbOutline = mdiLightbulbOutline
    mdiRocketLaunch = mdiRocketLaunch
    mdiSpeedometer = mdiSpeedometer
    mdiSpeedometerMedium = mdiSpeedometerMedium
    mdiCloseCircleOutline = mdiCloseCircleOutline
    mdiPause = mdiPause
    mdiPlay = mdiPlay
    mdiReplay = mdiReplay
    mdiStopCircleOutline = mdiStopCircleOutline

    tab: HelmTab = 'progress'
    tiny = false
    showCancelJobDialog = false

    private stopListening: (() => void) | null = null

    get state(): 'printing' | 'paused' | 'finished' {
        const state = this.shellHomeState

        return state === 'paused' || state === 'finished' ? state : 'printing'
    }

    get isActive(): boolean {
        return this.state !== 'finished'
    }

    /** A cancelled print also counts as finished for the page, but it is not a completed print. */
    get cancelled(): boolean {
        return this.state === 'finished' && this.printer_state === 'cancelled'
    }

    get completed(): boolean {
        return this.state === 'finished' && !this.cancelled
    }

    /** After the print ends only the result is shown, whichever tab was open. */
    get activeTab(): HelmTab {
        return this.isActive ? this.tab : 'progress'
    }

    get doneTitle(): string {
        return this.$t(this.cancelled ? 'Helm.Print.Cancelled' : 'Helm.Print.Finished').toString()
    }

    get tabs(): { id: HelmTab; label: string }[] {
        return (['progress', 'preview', 'controls'] as HelmTab[]).map((id) => ({
            id,
            label: this.$t(`Helm.Print.Tabs.${id}`).toString(),
        }))
    }

    get shownPercent(): number {
        return this.completed ? 100 : this.printPercent
    }

    get layerLabel(): string {
        if (this.completed) return this.$t('Helm.Print.AllLayers').toString()
        if (this.cancelled) return this.$t('Shell.Print.Results.cancelled').toString()

        return this.$t('Helm.Print.Layer', { layer: this.printLayer }).toString()
    }

    get etaLine(): string {
        if (this.state === 'paused') return this.$t('Shell.States.paused').toString()
        if (this.printIsWarmingUp) return this.$t('Shell.States.printing').toString()

        const parts = [this.$t('Helm.Print.TimeLeft', { time: this.printRemaining }).toString()]
        if (this.printEta !== '--') parts.push(this.$t('Shell.Status.DoneAt', { time: this.printEta }).toString())

        return parts.join(' · ')
    }

    get finishedLine(): string {
        const took = this.$t('Shell.Print.Facts.took').toString() + ' ' + this.printTotalDuration

        // Klipper resets its progress when a print is cancelled, so no percentage is shown for it.
        return this.cancelled ? took : [took, this.printFilamentUsed].join(' · ')
    }

    get thumbnailUrl(): string {
        const file = this.$store.state.printer.current_file ?? {}
        const thumbnail = pickHelmThumbnail(file.thumbnails as HelmThumbnail[] | undefined)
        if (thumbnail === null || typeof file.filename !== 'string') return ''

        const folder = file.filename.includes('/') ? file.filename.slice(0, file.filename.lastIndexOf('/') + 1) : ''

        return `${String(this.apiUrl)}/server/files/gcodes/${escapePath(folder + thumbnail.relative_path)}?timestamp=${file.modified}`
    }

    get heaters(): HeaterChip[] {
        const printer = this.$store.state.printer
        const extruder = printer.toolhead?.extruder ?? 'extruder'
        const chip = (id: string, label: string, object: { temperature?: number; target?: number } | undefined) =>
            object === undefined
                ? []
                : [
                      {
                          id,
                          label,
                          temperature: Math.round(object.temperature ?? 0),
                          target: Math.round(object.target ?? 0),
                      },
                  ]

        return [
            ...chip('nozzle', this.$t('Helm.Print.Nozzle').toString(), printer[extruder]),
            ...chip('bed', this.$t('Helm.Print.Bed').toString(), printer.heater_bed),
        ]
    }

    get speedModes(): HelmSpeedMode[] {
        return helmSpeedModes
    }

    get speedPercent(): number {
        return Math.round((this.$store.state.printer.gcode_move?.speed_factor ?? 1) * 100)
    }

    get activeMode(): HelmSpeedModeId | null {
        return matchHelmSpeedMode(this.$store.state.printer.gcode_move?.speed_factor ?? 1)
    }

    get toggles(): HelmToggle[] {
        return resolveHelmToggles(Object.keys(this.$store.state.printer))
    }

    /** Each speed mode has a picture that matches its feel: a leaf for quiet, a dial that climbs for the faster ones, and a rocket for Max. */
    speedIcon(mode: HelmSpeedModeId): string {
        const icons: Record<HelmSpeedModeId, string> = {
            fast: this.mdiSpeedometer,
            max: this.mdiRocketLaunch,
            normal: this.mdiSpeedometerMedium,
            quiet: this.mdiLeaf,
        }

        return icons[mode]
    }

    /** A light shows a filled bulb while it is on and an outline while it is off. The part fan and the chamber fan each have their own picture. */
    toggleIcon(toggle: HelmToggle): string {
        if (toggle.id === 'light') return this.isOn(toggle) ? this.mdiLightbulbOn : this.mdiLightbulbOutline

        return toggle.id === 'chamberFan' ? this.mdiAirFilter : this.mdiFan
    }

    isOn(toggle: HelmToggle): boolean {
        return isHelmToggleOn(toggle, this.$store.state.printer)
    }

    flip(toggle: HelmToggle): void {
        const script = this.isOn(toggle) ? toggle.offScript : toggle.onScript

        this.$socket.emit('printer.gcode.script', { script }, { loading: `helmToggle${toggle.id}` })
    }

    setSpeed(mode: HelmSpeedModeId): void {
        this.$socket.emit('printer.gcode.script', { script: helmSpeedScript(mode) }, { loading: 'helmSpeed' })
    }

    mounted(): void {
        this.stopListening = listenToMedia('(max-height: 400px)', (matches) => (this.tiny = matches))
    }

    beforeUnmount(): void {
        this.stopListening?.()
    }

    pauseJob(): void {
        this.$socket.emit('printer.print.pause', {}, { loading: 'statusPrintPause' })
    }

    resumeJob(): void {
        this.$socket.emit('printer.print.resume', {}, { loading: 'statusPrintResume' })
    }

    askCancelJob(): void {
        if (this.state === 'printing' || this.$store.state.gui.uiSettings.confirmOnCancelJob) {
            this.showCancelJobDialog = true
            return
        }

        this.cancelJob()
    }

    cancelJob(): void {
        this.$socket.emit('printer.print.cancel', {}, { loading: 'statusPrintCancel' })
    }

    clearJob(): void {
        this.$socket.emit('printer.gcode.script', { script: 'SDCARD_RESET_FILE' }, { loading: 'statusPrintClear' })
    }

    reprintJob(): void {
        this.$socket.emit('printer.print.start', { filename: this.printFilename }, { loading: 'statusPrintReprint' })
    }
}
export default toNative(HelmPrintScreen)
</script>

<style scoped>
.helm-print {
    flex: 1 1 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 0 12px 10px;
}

.helm-print__grid {
    flex: 1 1 0;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 12px;
    padding-top: 10px;
}

.helm-print__preview {
    min-height: 0;
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    gap: 8px;
}

.helm-print__side {
    min-height: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 8px;
}

@supports not (inset: 0) {
    .helm-print__side > * + * {
        margin-top: 8px;
    }
}

.helm-print__card {
    border: 1px solid var(--shell-line);
    border-radius: var(--shell-radius);
    background: var(--shell-raised);
    padding: 10px 12px;
}

.helm-print__file {
    font-size: 13px;
    color: var(--shell-text-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.helm-print__percent {
    font-size: 38px;
    font-weight: 600;
    line-height: 1.1;
}

.helm-print__percent small {
    font-size: 18px;
    color: var(--shell-muted);
}

.helm-print__done {
    margin: 2px 0 0;
    font-size: 22px;
    font-weight: 600;
}

.helm-print__eta {
    font-size: 13px;
    color: var(--shell-muted);
}

.helm-print__track {
    height: 8px;
    margin-top: 10px;
    border-radius: 99px;
    background: var(--shell-track);
    overflow: hidden;
}

.helm-print__track i {
    display: block;
    height: 100%;
    border-radius: 99px;
    background: var(--shell-accent);
    transition: width 0.4s ease;
}

.helm-print__fill--paused {
    background: var(--shell-warn) !important;
}

.helm-print__controls {
    display: grid;
    gap: 8px;
}

.helm-print__label {
    margin: 0 0 4px;
    font-size: 12px;
    color: var(--shell-muted);
}

.helm-print__custom {
    margin: 4px 0 0;
    font-size: 12px;
    color: var(--shell-muted);
}

.helm-print__modes {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
    padding: 3px;
    border-radius: var(--shell-radius);
    background: var(--shell-track);
}

.helm-print__mode {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-height: 40px;
    border: 0;
    border-radius: calc(var(--shell-radius) - 2px);
    background: transparent;
    color: var(--shell-text-2);
    font: 500 13px var(--shell-font);
    cursor: pointer;
}

@supports not (inset: 0) {
    .helm-print__mode > * + * {
        margin-left: 4px;
    }
}

.helm-print__mode--on {
    background: var(--shell-strong-bg);
    color: var(--shell-strong-text);
    font-weight: 700;
}

.helm-print__toggles {
    display: grid;
    grid-template-columns: repeat(var(--count), minmax(0, 1fr));
    gap: 8px;
}

.helm-print__toggle {
    gap: 2px;
    min-height: 60px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--shell-border);
    border-radius: var(--shell-radius);
    background: var(--shell-surface);
    color: var(--shell-text);
    font: 600 13px var(--shell-font);
    cursor: pointer;
}

@supports not (inset: 0) {
    .helm-print__toggle > * + * {
        margin-top: 2px;
    }
}

.helm-print__toggle small {
    font-size: 11px;
    font-weight: 500;
    color: var(--shell-muted);
}

.helm-print__toggle--on {
    border-color: var(--shell-accent);
    background: var(--shell-hover);
    background: color-mix(in srgb, var(--shell-accent) 16%, var(--shell-surface));
}

.helm-print__toggle--on small {
    color: var(--shell-accent);
}

.helm-print__temps {
    display: flex;
    gap: 8px;
}

@supports not (inset: 0) {
    .helm-print__temps > * + * {
        margin-left: 8px;
    }
}

.helm-print__temp {
    flex: 1 1 0;
    min-height: 48px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 12px;
    border: 1px solid var(--shell-border);
    border-radius: var(--shell-radius);
    background: var(--shell-raised);
    color: var(--shell-text);
    font: 400 14px var(--shell-font);
    cursor: pointer;
}

.helm-print__temp small {
    font-size: 12px;
    color: var(--shell-muted);
}

.helm-print__temp b {
    font-size: 18px;
    font-weight: 600;
}

.helm-print__actions {
    display: grid;
    grid-template-columns: 2fr 1fr;
    gap: 8px;
}

.helm-print__button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 54px;
    border: 1px solid var(--shell-border);
    border-radius: var(--shell-radius);
    background: transparent;
    color: var(--shell-text);
    font: 600 16px var(--shell-font);
    cursor: pointer;
}

@supports not (inset: 0) {
    .helm-print__button > * + * {
        margin-left: 8px;
    }
}

.helm-print__button--main {
    border-color: var(--shell-strong-bg);
    background: var(--shell-strong-bg);
    color: var(--shell-strong-text);
}

.helm-print__button--accent {
    border-color: var(--shell-accent);
    background: var(--shell-accent);
    color: var(--shell-on-accent);
}

.helm-print button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
}

/* The smallest screens: the same parts as three tabs, with Pause always in reach. */
.helm-print__tabs {
    display: flex;
    gap: 4px;
    padding: 4px 0 0;
    flex: none;
}

@supports not (inset: 0) {
    .helm-print__tabs > * + * {
        margin-left: 4px;
    }
}

.helm-print__tab {
    position: relative;
    min-height: 36px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--shell-radius);
    background: transparent;
    color: var(--shell-text-2);
    font: 500 13px var(--shell-font);
    cursor: pointer;
}

/* Looks 36 px high, but the tap area is 44 px (Fitts). */
.helm-print__tab::after {
    content: '';
    position: absolute;
    inset: -4px 0;
}

.helm-print__tab[aria-selected='true'] {
    background: var(--shell-active);
    color: var(--shell-active-text);
    font-weight: 600;
}

.helm-print--tiny .helm-print__grid {
    grid-template-columns: minmax(0, 1fr);
    padding-top: 6px;
}

.helm-print--tiny {
    padding-bottom: 6px;
}

.helm-print--tiny .helm-print__percent {
    font-size: 32px;
}

.helm-print--tiny .helm-print__card {
    padding: 8px 12px;
}

.helm-print--tiny .helm-print__track {
    margin-top: 6px;
}

.helm-print--tiny .helm-print__temp {
    min-height: 44px;
}

.helm-print--tiny .helm-print__toggle {
    min-height: 56px;
}

.helm-print--tiny .helm-print__button {
    min-height: 50px;
}

.helm-print--tiny .helm-print__grid {
    overflow-y: auto;
}

.helm-print--tiny .helm-print__preview,
.helm-print--tiny .helm-print__side {
    display: none;
}

.helm-print--tiny.helm-print--tab-preview .helm-print__preview {
    display: grid;
}

/* The Preview tab keeps Pause and Cancel under the picture. */
.helm-print--tiny.helm-print--tab-preview .helm-print__grid {
    grid-template-rows: minmax(0, 1fr) auto;
}

.helm-print--tiny.helm-print--tab-preview .helm-print__side {
    display: flex;
}

.helm-print--tiny.helm-print--tab-preview .helm-print__progress,
.helm-print--tiny.helm-print--tab-preview .helm-print__controls {
    display: none;
}

.helm-print--tiny.helm-print--tab-progress .helm-print__side,
.helm-print--tiny.helm-print--tab-controls .helm-print__side {
    display: flex;
}

.helm-print--tiny.helm-print--tab-progress .helm-print__controls,
.helm-print--tiny.helm-print--tab-controls .helm-print__progress,
.helm-print--tiny.helm-print--tab-controls .helm-print__actions {
    display: none;
}

.helm-print--tiny .helm-print__temps--inline {
    display: flex;
}

.helm-print--tiny.helm-print--finished .helm-print__preview {
    display: none;
}

.helm-print--tiny.helm-print--finished .helm-print__side {
    display: flex;
}

/* A 320 x 240 display: drop the file name, shrink the numbers and put Pause first so it stays on screen. */
@media (max-height: 300px) {
    .helm-print__tabs {
        padding-top: 2px;
    }

    .helm-print__tab {
        min-height: 32px;
    }

    .helm-print--tiny .helm-print__grid {
        padding-top: 4px;
    }

    .helm-print--tiny .helm-print__actions {
        order: -1;
    }

    .helm-print--tiny .helm-print__file {
        display: none;
    }

    .helm-print--tiny .helm-print__percent {
        font-size: 26px;
    }

    .helm-print--tiny .helm-print__card {
        padding: 6px 12px;
    }

    .helm-print--tiny .helm-print__track {
        margin-top: 4px;
    }

    .helm-print--tiny .helm-print__button {
        min-height: 44px;
    }
}

@media (prefers-reduced-motion: reduce) {
    .helm-print__track i {
        transition: none;
    }
}

.v-icon.helm-print__icon {
    color: inherit;
    flex: none;
    height: 20px;
    width: 20px;
    font-size: 20px;
}

.v-icon.helm-print__mode-icon {
    color: inherit;
    flex: none;
    height: 18px;
    width: 18px;
    font-size: 18px;
}

.v-icon.helm-print__toggle-icon {
    color: inherit;
    height: 22px;
    width: 22px;
    font-size: 22px;
}

/* On the smallest screens (320 px wide) the speed buttons keep their words and lose their pictures, so the words fit. */
@media (max-width: 359px) {
    .helm-print__mode-icon {
        display: none;
    }
}

.helm-print__icon ::v-deep svg,
.helm-print__mode-icon ::v-deep svg,
.helm-print__toggle-icon ::v-deep svg {
    width: 100%;
    height: 100%;
}

/*
 * The shortest screens (320x240, 480x272, 480x320): the controls you use while printing come first, above the bottom
 * bar. The temperatures come last and scroll if they must, so the toggles and speed modes are never hidden.
 */
@media (max-height: 340px) {
    /* No reserved space under the scrolling area, so the speed buttons are not cut off by the bottom bar. */
    .helm-print--tiny {
        padding-bottom: 0;
    }

    .helm-print--tiny .helm-print__controls {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    @supports not (inset: 0) {
        .helm-print--tiny .helm-print__controls > * + * {
            margin-top: 2px;
            margin-left: 0;
        }
    }

    .helm-print--tiny .helm-print__toggle small {
        line-height: 1.2;
    }

    .helm-print--tiny .helm-print__toggles {
        order: 1;
    }

    .helm-print--tiny .helm-print__speed {
        order: 2;
    }

    .helm-print--tiny .helm-print__temps--inline {
        order: 3;
    }

    .helm-print--tiny .helm-print__toggle {
        min-height: 44px;
    }

    .v-icon.helm-print__toggle-icon {
        font-size: 16px;
        height: 16px;
        width: 16px;
    }

    .helm-print--tiny .helm-print__speed .helm-print__label {
        margin: 0;
    }

    /* The button is 34 px high to fit; its tap area is 44 px, as tap targets must be (Fitts). */
    .helm-print--tiny .helm-print__mode {
        position: relative;
        min-height: 34px;
    }

    /* Extends upward only: below the buttons is the bottom bar, which must not sit on a tap area. */
    .helm-print--tiny .helm-print__mode::after {
        content: '';
        position: absolute;
        inset: -10px 0 0;
    }
}
</style>
