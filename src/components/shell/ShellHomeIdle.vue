<template>
    <div :class="block ? 'sh-block-host' : 'sh-columns sh-columns--755'">
        <section
            v-if="shows('start')"
            :aria-label="$t('Shell.Idle.Start')"
            data-section="start"
            class="sh-col shell-start">
            <div class="sh-row shell-start__head">
                <h2 class="sh-h2">{{ $t('Shell.Idle.Start') }}</h2>
                <button
                    v-if="existGcodesRootDirectory"
                    type="button"
                    class="sh-btn sh-btn--strong sh-btn--44 shell-start__upload"
                    @click="chooseFile">
                    {{ uploadLabel }}
                </button>
                <input
                    ref="fileInput"
                    type="file"
                    class="shell-start__input"
                    :accept="acceptedExtensions"
                    @change="uploadFile" />
            </div>
            <div class="shell-start__files">
                <button
                    v-for="file in files"
                    :key="file.filename"
                    type="button"
                    class="shell-start__file"
                    @click="askStart(file)">
                    <span class="text-truncate">{{ shortName(file.filename) }}</span>
                    <span class="shell-start__meta">{{ fileMeta(file) }}</span>
                </button>
                <div v-if="files.length === 0" class="sh-box sh-box--dashed shell-start__empty">
                    {{ $t('Shell.Idle.NoFiles') }}
                </div>
            </div>
            <div class="sh-spacer" />
            <router-link to="/print/files" class="sh-link shell-start__all">
                {{ $t('Shell.Idle.AllFiles') }}
            </router-link>
        </section>

        <section
            v-if="shows('ready')"
            :aria-label="$t('Shell.Idle.GetReady')"
            data-section="ready"
            class="sh-col sh-col--gap-12 shell-ready">
            <h2 class="sh-h2">{{ $t('Shell.Idle.GetReady') }}</h2>
            <template v-if="presets.length">
                <div class="sh-row">
                    <div class="shell-ready__label">{{ $t('Shell.Idle.PreheatFor') }}</div>
                    <button v-if="anyHeaterOn" type="button" class="sh-link shell-ready__cooldown" @click="btnCoolDown">
                        {{ $t('Shell.Idle.CoolDown') }}
                    </button>
                </div>
                <div class="shell-ready__presets">
                    <button
                        v-for="(preset, index) in presets"
                        :key="preset.id ?? index"
                        type="button"
                        class="sh-btn shell-ready__preset"
                        @click="preheat(preset)">
                        <span class="text-truncate">{{ preset.name }}</span>
                        <span class="shell-ready__preset-values">{{ presetValues(preset) }}</span>
                    </button>
                </div>
            </template>
            <button type="button" class="sh-btn sh-btn--left sh-btn--56" data-action="home" @click="homeAll">
                {{ $t('Shell.Idle.HomeAll') }}
            </button>
            <button
                type="button"
                class="sh-btn sh-btn--left sh-btn--56"
                data-action="filament"
                @click="goTo('tune', 'extruder')">
                {{ $t('Shell.Idle.LoadFilament') }}
            </button>
            <button
                type="button"
                class="sh-btn sh-btn--left sh-btn--56"
                data-action="level"
                @click="goTo('tune', 'bed-level')">
                {{ $t('Shell.Idle.LevelBed') }}
            </button>
            <button
                type="button"
                class="sh-btn sh-btn--left sh-btn--56"
                data-action="move"
                @click="goTo('tune', 'move')">
                {{ $t('Shell.Idle.MoveToolhead') }}
            </button>
        </section>

        <section
            v-if="shows('last')"
            :aria-label="$t('Shell.Idle.CameraAndLast')"
            data-section="camera"
            class="sh-col shell-last">
            <template v-if="!block">
                <h2 class="sh-h2">{{ $t('Shell.Print.Views.camera') }}</h2>
                <shell-camera />
                <shell-spool />
            </template>
            <template v-if="lastJob">
                <h2 class="sh-h2">{{ $t('Shell.Idle.LastPrint') }}</h2>
                <div class="shell-last__name text-truncate">{{ shortName(lastJob.filename) }}</div>
                <div class="shell-last__meta">{{ lastJobMeta }}</div>
                <button
                    v-if="lastJob.exists"
                    type="button"
                    class="sh-btn sh-btn--48 shell-last__again"
                    @click="askStart({ filename: lastJob.filename })">
                    {{ $t('Shell.Print.PrintAgain') }}
                </button>
            </template>
        </section>

        <start-print-dialog v-if="startFile" v-model="showStartDialog" :file="startFile" current-path="" />
        <confirmation-dialog
            v-model="showCoolDownDialog"
            :icon="mdiSnowflake"
            :title="$t('CoolDownDialog.CoolDown')"
            :text="$t('CoolDownDialog.AreYouSure')"
            :action-button-text="$t('Buttons.Yes')"
            :cancel-button-text="$t('Buttons.No')"
            @action="cooldown" />
    </div>
</template>

<script lang="ts">
import { Component, Prop, Ref, mixins, toNative } from 'vue-facing-decorator'
import { mdiSnowflake } from '@mdi/js'
import ShellMixin from '@/components/mixins/shell'
import ShellCamera from '@/components/shell/ShellCamera.vue'
import ShellSpool from '@/components/shell/ShellSpool.vue'
import StartPrintDialog from '@/components/dialogs/StartPrintDialog.vue'
import ConfirmationDialog from '@/components/dialogs/ConfirmationDialog.vue'
import { FileStateGcodefile } from '@/store/files/types'
import { GuiPresetsStatePreset } from '@/store/gui/presets/types'
import { ServerHistoryStateJob } from '@/store/server/history/types'
import { validGcodeExtensions } from '@/store/variables'
import { presetScripts } from '@/plugins/commandPalette'
import { cancelShellUpload, shellUpload, startShellUpload } from '@/plugins/shellUpload'
import {
    DEFAULT_FILAMENT_DIAMETER,
    filamentLengthToWeight,
    formatSpoolWeight,
    materialDensity,
} from '@/plugins/spoolTracker'

const MAX_FILES = 5
const MAX_PRESETS = 6
const MS_PER_SECOND = 1000

@Component({ components: { ConfirmationDialog, ShellCamera, ShellSpool, StartPrintDialog } })
class ShellHomeIdle extends mixins(ShellMixin) {
    @Prop({ type: String, default: '' }) declare readonly block: string

    mdiSnowflake = mdiSnowflake

    showStartDialog = false
    startFile: Partial<FileStateGcodefile> | null = null
    showCoolDownDialog = false

    @Ref() readonly fileInput!: HTMLInputElement

    get uploadLabel(): string {
        if (!shellUpload.uploading) return this.$t('Shell.Idle.Upload').toString()

        return this.$t('Shell.Idle.Uploading', { percent: shellUpload.percent }).toString()
    }

    get acceptedExtensions(): string {
        return this.isIOS ? '' : validGcodeExtensions.join(', ')
    }

    get files(): FileStateGcodefile[] {
        const gcodes: FileStateGcodefile[] = [...(this.$store.getters['files/getAllGcodes'] ?? [])]
        const recent = gcodes.sort((a, b) => b.modified.getTime() - a.modified.getTime()).slice(0, MAX_FILES)
        const missing = recent.filter((file) => !file.metadataRequested && !file.metadataPulled)
        if (missing.length) {
            this.$store.dispatch(
                'files/requestMetadata',
                missing.map((file) => ({ filename: 'gcodes/' + file.filename }))
            )
        }

        return recent
    }

    get presets(): GuiPresetsStatePreset[] {
        const presets: GuiPresetsStatePreset[] = this.$store.getters['gui/presets/getPresets'] ?? []

        return presets.slice(0, MAX_PRESETS)
    }

    get anyHeaterOn(): boolean {
        const heaters: string[] = this.$store.state.printer.heaters?.available_heaters ?? []

        return heaters.some((name) => (this.$store.state.printer[name]?.target ?? 0) > 0)
    }

    get lastJob(): ServerHistoryStateJob | null {
        const jobs: ServerHistoryStateJob[] = this.$store.state.server.history?.jobs ?? []
        const ended = jobs.filter((job) => job.status !== 'in_progress' && job.end_time > 0)
        if (ended.length === 0) return null

        return ended.reduce((latest, job) => (job.end_time > latest.end_time ? job : latest))
    }

    get lastJobMeta(): string {
        const job = this.lastJob
        if (job === null) return ''

        const key = job.status === 'completed' ? 'Shell.Idle.Finished' : 'Shell.Idle.Stopped'
        const end = job.end_time * MS_PER_SECOND
        const sameDay = new Date(end).toDateString() === new Date().toDateString()
        const time = sameDay ? this.formatTime(end) : `${this.formatDate(end)} ${this.formatTime(end)}`

        return [this.$t(key, { time }).toString(), this.formatDuration(job.total_duration)].join(' · ')
    }

    shows(section: string): boolean {
        return this.block === '' || this.block === section
    }

    shortName(filename: string): string {
        return filename.slice(filename.lastIndexOf('/') + 1)
    }

    fileMeta(file: FileStateGcodefile): string {
        const parts: string[] = []
        const estimatedTime = file.estimated_time ?? 0
        if (estimatedTime > 0) parts.push(this.formatDuration(estimatedTime))

        const diameter =
            this.$store.state.printer.configfile?.settings?.extruder?.filament_diameter ?? DEFAULT_FILAMENT_DIAMETER
        const weightTotal = file.filament_weight_total ?? 0
        const weight =
            weightTotal > 0
                ? weightTotal
                : filamentLengthToWeight(file.filament_total ?? 0, diameter, materialDensity(file.filament_type))
        if (weight > 0) parts.push(formatSpoolWeight(weight))

        return parts.join(' · ')
    }

    presetValues(preset: GuiPresetsStatePreset): string {
        return Object.values(preset.values ?? {})
            .filter((attributes) => attributes.bool)
            .map((attributes) => attributes.value)
            .join(' / ')
    }

    askStart(file: Partial<FileStateGcodefile>): void {
        this.startFile = file
        this.showStartDialog = true
    }

    preheat(preset: GuiPresetsStatePreset): void {
        const scripts = presetScripts(preset)
        if (scripts.length) this.sendGcode(scripts.join('\n'))
    }

    btnCoolDown(): void {
        if (this.$store.state.gui.uiSettings.confirmOnCoolDown) {
            this.showCoolDownDialog = true
            return
        }

        this.cooldown()
    }

    cooldown(): void {
        this.sendGcode(this.$store.getters['gui/presets/getCooldownGcode'])
    }

    homeAll(): void {
        this.sendGcode('G28', 'homeAll')
    }

    chooseFile(): void {
        if (shellUpload.uploading) return cancelShellUpload()

        this.fileInput.click()
    }

    uploadFile(): void {
        const file = this.fileInput.files?.[0]
        this.fileInput.value = ''
        if (file) startShellUpload(file, String(this.apiUrl))
    }
}
export default toNative(ShellHomeIdle)
</script>

<style scoped>
.shell-start__head {
    align-items: center;
}

.shell-start__upload {
    font-weight: 600;
}

.shell-start__input {
    display: none;
}

.shell-start__files {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 0;
    overflow: hidden;
}

@supports not (inset: 0) {
    .shell-start__files > * + * {
        margin-top: 8px;
    }
}

.shell-start__file {
    min-height: 64px;
    flex: 0 0 64px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 16px;
    padding: 0 16px;
    border-radius: var(--shell-radius);
    border: 1px solid var(--shell-line);
    background: var(--shell-surface);
    color: var(--shell-text);
    text-align: left;
    font: 500 16px var(--shell-font);
    cursor: pointer;
}

.shell-start__file:hover {
    background: var(--shell-hover);
    border-color: var(--shell-border);
}

.shell-start__file:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
}

.shell-start__meta {
    font: 400 14px var(--shell-font);
    color: var(--shell-muted);
    white-space: nowrap;
}

.shell-start__empty {
    min-height: 120px;
}

.shell-ready__label {
    font-size: 14px;
    color: var(--shell-muted);
}

.shell-ready__cooldown {
    padding: 0;
    font-size: 13px;
}

.shell-ready__presets {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
}

.shell-ready__preset {
    min-height: 60px;
    padding: 0 8px;
    font-weight: 600;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-width: 0;
}

.shell-ready__preset > span {
    max-width: 100%;
}

.shell-ready__preset-values {
    font: 400 12px var(--shell-font);
    color: var(--shell-muted);
}

.shell-last__name {
    font-size: 16px;
    font-weight: 500;
}

.shell-last__meta {
    font-size: 14px;
    color: var(--shell-muted);
}

@media (max-height: 760px) {
    .shell-ready .sh-btn--56 {
        min-height: 48px;
    }

    .shell-last {
        gap: 10px;
    }

    @supports not (inset: 0) {
        .shell-last > * + * {
            margin-top: 10px;
        }
    }
}
</style>
