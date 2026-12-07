<template>
    <tr
        :key="item.job_id"
        v-longpress:600="showContextMenu"
        :class="cssClasses"
        @contextmenu="showContextMenu($event)"
        @click="detailsDialogBool = true">
        <td class="pr-0">
            <v-checkbox-btn :model-value="isSelected" class="pa-0 mr-0" @click.stop="toggleSelect" />
        </td>
        <td class="px-0 text-center" style="width: 32px">
            <template v-if="!item.exists">
                <v-icon class="text-disabled">{{ mdiFileCancel }}</v-icon>
            </template>
            <template v-else-if="smallThumbnail && bigThumbnail">
                <v-tooltip location="top">
                    <template #activator="{ props }">
                        <load-image>
                            <template #image>
                                <img :alt="item.filename" :src="smallThumbnail" width="32" height="32" v-bind="props" />
                            </template>
                            <template #preloader>
                                <div>
                                    <v-progress-circular indeterminate color="primary" />
                                </div>
                            </template>
                            <template #error>
                                <div>
                                    <v-icon>{{ mdiFile }}</v-icon>
                                </div>
                            </template>
                        </load-image>
                    </template>
                    <span><img :alt="item.filename" :src="bigThumbnail" width="250" /></span>
                </v-tooltip>
            </template>
            <template v-else-if="smallThumbnail">
                <load-image>
                    <template #image>
                        <img :alt="item.filename" :src="smallThumbnail" width="32" height="32" />
                    </template>
                    <template #preloader>
                        <div>
                            <v-progress-circular indeterminate color="primary" />
                        </div>
                    </template>
                    <template #error>
                        <div>
                            <v-icon>{{ mdiFile }}</v-icon>
                        </div>
                    </template>
                </load-image>
            </template>
            <template v-else>
                <v-icon>{{ mdiFile }}</v-icon>
            </template>
        </td>
        <td>{{ item.filename }}</td>
        <td class="text-right text-no-wrap">
            <template v-if="'note' in item && item.note">
                <v-tooltip location="top">
                    <template #activator="{ props }">
                        <v-icon size="small" class="mr-2" v-bind="props">
                            {{ mdiNoteTextOutline }}
                        </v-icon>
                    </template>
                    <span v-html="noteHtml" />
                </v-tooltip>
            </template>
            <v-tooltip location="top">
                <template #activator="{ props }">
                    <span v-bind="props">
                        <v-icon size="small" :color="statusColor" :disabled="!item.exists">
                            {{ statusIcon }}
                        </v-icon>
                    </span>
                </template>
                <span>{{ statusName }}</span>
            </v-tooltip>
        </td>
        <td v-for="col in tableFields" :key="col.value" class="text-no-wrap" v-html="outputHtml(col, item)" />
        <!-- Context menu -->
        <v-menu v-model="contextMenuBool" :target="[contextMenuX, contextMenuY]">
            <v-list>
                <v-list-item @click="detailsDialogBool = true">
                    <v-icon class="mr-1">{{ mdiTextBoxSearch }}</v-icon>
                    {{ $t('History.Details') }}
                </v-list-item>
                <v-list-item v-if="item.note" @click="editNote">
                    <v-icon class="mr-1">{{ mdiNoteEditOutline }}</v-icon>
                    {{ $t('History.EditNote') }}
                </v-list-item>
                <v-list-item v-else @click="createNote">
                    <v-icon class="mr-1">{{ mdiNotePlusOutline }}</v-icon>
                    {{ $t('History.AddNote') }}
                </v-list-item>
                <v-list-item
                    v-if="item.exists && file"
                    :disabled="printerIsPrinting || !klipperReadyForGui"
                    @click="startPrintDialogBool = true">
                    <v-icon class="mr-1">{{ mdiPrinter }}</v-icon>
                    {{ $t('History.Reprint') }}
                </v-list-item>
                <v-list-item v-if="item.exists && isJobQueueAvailable" @click="addToQueue">
                    <v-icon class="mr-1">{{ mdiPlaylistPlus }}</v-icon>
                    {{ $t('Files.AddToQueue') }}
                </v-list-item>
                <v-list-item v-if="item.exists && isJobQueueAvailable" @click="addBatchToQueueDialogBool = true">
                    <v-icon class="mr-1">{{ mdiPlaylistPlus }}</v-icon>
                    {{ $t('Files.AddBatchToQueue') }}
                </v-list-item>
                <v-list-item class="text-red" @click="deleteJob">
                    <v-icon class="mr-1" color="error">{{ mdiDelete }}</v-icon>
                    {{ $t('Buttons.Delete') }}
                </v-list-item>
            </v-list>
        </v-menu>
        <history-list-panel-details-dialog v-model="detailsDialogBool" :job="item" />
        <history-list-panel-note-dialog v-model="noteDialogBool" :type="noteDialogType" :job="item" />
        <add-batch-to-queue-dialog v-model="addBatchToQueueDialogBool" :show-toast="true" :filename="item.filename" />
        <start-print-dialog
            v-if="item.exists && file"
            v-model="startPrintDialogBool"
            :file="file"
            :current-path="currentPath" />
    </tr>
</template>
<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import type { LongpressEvent } from '@/directives/longpress'
import HistoryListPanelDetailsDialog from '@/components/dialogs/HistoryListPanelDetailsDialog.vue'
import Panel from '@/components/ui/Panel.vue'
import BaseMixin from '@/components/mixins/base'
import StartPrintDialog from '@/components/dialogs/StartPrintDialog.vue'
import { FileStateFileThumbnail, FileStateGcodefile } from '@/store/files/types'
import { ServerHistoryStateJob } from '@/store/server/history/types'
import { thumbnailBigMin, thumbnailSmallMax, thumbnailSmallMin } from '@/store/variables'
import {
    mdiCloseThick,
    mdiDelete,
    mdiFile,
    mdiFileCancel,
    mdiNoteEditOutline,
    mdiNotePlusOutline,
    mdiNoteTextOutline,
    mdiPlaylistPlus,
    mdiPrinter,
    mdiTextBoxSearch,
} from '@mdi/js'
import { CLOSE_CONTEXT_MENU, EventBus } from '@/plugins/eventBus'
import { escapeHtml, sanitizeHtml } from '@/plugins/sanitizeHtml'
import {
    convertPrintStatusIcon,
    convertPrintStatusIconColor,
    escapePath,
    formatFilesize,
    formatPrintTime,
} from '@/plugins/helpers'
import { HistoryListPanelCol } from '@/store/server/history/types'
import HistoryListPanelNoteDialog from '@/components/dialogs/HistoryListPanelNoteDialog.vue'
import AddBatchToQueueDialog from '@/components/dialogs/AddBatchToQueueDialog.vue'

@Component({
    components: {
        AddBatchToQueueDialog,
        HistoryListPanelNoteDialog,
        HistoryListPanelDetailsDialog,
        Panel,
        StartPrintDialog,
    },
})
class HistoryListPanel extends mixins(BaseMixin) {
    mdiCloseThick = mdiCloseThick
    mdiDelete = mdiDelete
    mdiFile = mdiFile
    mdiFileCancel = mdiFileCancel
    mdiNoteEditOutline = mdiNoteEditOutline
    mdiNotePlusOutline = mdiNotePlusOutline
    mdiNoteTextOutline = mdiNoteTextOutline
    mdiPrinter = mdiPrinter
    mdiTextBoxSearch = mdiTextBoxSearch
    mdiPlaylistPlus = mdiPlaylistPlus

    detailsDialogBool = false

    contextMenuBool = false
    contextMenuX = 0
    contextMenuY = 0

    noteDialogBool = false
    noteDialogType: 'create' | 'edit' = 'create'

    addBatchToQueueDialogBool = false
    startPrintDialogBool = false

    @Prop({ type: Object, required: true }) readonly item!: ServerHistoryStateJob
    @Prop({ type: Array, required: true }) readonly tableFields!: HistoryListPanelCol[]
    @Prop({ type: Boolean, required: true }) readonly isSelected!: boolean
    @Prop({ type: Function, required: true }) readonly toggleSelect!: (event: MouseEvent) => void

    get file(): FileStateGcodefile | undefined {
        return this.$store.getters['files/getFile']('gcodes/' + this.item.filename) ?? undefined
    }

    get currentPath(): string {
        const lastSlash = this.item.filename.lastIndexOf('/')
        return lastSlash > 0 ? '/' + this.item.filename.slice(0, lastSlash) : ''
    }

    // the note is stored in the Moonraker database and may be edited by anyone with access to it
    get noteHtml(): string {
        if (!this.item.note) return ''

        return sanitizeHtml(this.item.note.replaceAll('\n', '<br />'))
    }

    get smallThumbnail() {
        if ((this.item.metadata?.thumbnails?.length ?? 0) < 1) return false

        const thumbnail = this.item.metadata?.thumbnails?.find(
            (thumb) =>
                thumb.width >= thumbnailSmallMin &&
                thumb.width <= thumbnailSmallMax &&
                thumb.height >= thumbnailSmallMin &&
                thumb.height <= thumbnailSmallMax
        )

        return thumbnail ? this.createThumbnailUrl(thumbnail) : false
    }

    get bigThumbnail() {
        if ((this.item.metadata?.thumbnails?.length ?? 0) < 1) return false

        const thumbnail = this.item.metadata?.thumbnails?.find((thumb) => thumb.width >= thumbnailBigMin)

        return thumbnail ? this.createThumbnailUrl(thumbnail) : false
    }

    get statusIcon() {
        return convertPrintStatusIcon(this.item.status)
    }

    get statusColor() {
        return convertPrintStatusIconColor(this.item.status)
    }

    get statusName() {
        // check if translation exists
        if (!this.$t(`History.StatusValues.${this.item.status}`, 'en')) return this.item.status.replace(/_/g, ' ')

        return this.$t(`History.StatusValues.${this.item.status}`)
    }

    get cssClasses() {
        const output = ['file-list-cursor', 'user-select-none']

        if (!this.item.exists) output.push('text-disabled')

        return output
    }

    get isJobQueueAvailable() {
        return this.moonrakerComponents.includes('job_queue')
    }

    showContextMenu(e: MouseEvent | LongpressEvent) {
        e?.preventDefault()
        EventBus.emit(CLOSE_CONTEXT_MENU)

        this.contextMenuX = e?.clientX || e?.pageX || window.screenX / 2
        this.contextMenuY = e?.clientY || e?.pageY || window.screenY / 2

        this.contextMenuBool = true
    }

    closeContextMenu() {
        this.contextMenuBool = false
    }

    createNote() {
        this.noteDialogType = 'create'
        this.noteDialogBool = true
    }

    editNote() {
        this.noteDialogType = 'edit'
        this.noteDialogBool = true
    }

    addToQueue() {
        this.$store.dispatch('server/jobQueue/addToQueue', [this.item.filename])
        this.$toast.info(this.$t('History.AddToQueueSuccessful', { filename: this.item.filename }).toString())
    }

    deleteJob() {
        this.$socket.emit(
            'server.history.delete_job',
            { uid: this.item.job_id },
            { action: 'server/history/getDeletedJobs' }
        )
    }

    // job and slicer metadata come from the G-code file: every value is escaped, the slicer cell adds a line break
    outputHtml(col: HistoryListPanelCol, item: ServerHistoryStateJob): string {
        const value = escapeHtml(String(this.outputValue(col, item)))
        if (col.value !== 'slicer' || value === '--') return value

        return `${value}<br />${escapeHtml(String(item.metadata.slicer_version ?? ''))}`
    }

    outputValue(col: HistoryListPanelCol, item: ServerHistoryStateJob) {
        const key = col.value
        let value: string | number | null = null
        if (key in item) {
            const raw = item[key as keyof ServerHistoryStateJob]
            if (typeof raw === 'string' || typeof raw === 'number') value = raw
        } else if (key in item.metadata) {
            const raw = item.metadata[key]
            if (typeof raw === 'string' || typeof raw === 'number') value = raw
        }

        if (key.startsWith('history_field_')) {
            const fieldName = key.replace('history_field_', '')
            const field = item.auxiliary_data?.find((field) => field.name === fieldName)
            if (field && !Array.isArray(field.value)) return `${Math.round(field.value * 1000) / 1000} ${field.units}`
        }

        if (value === null) return '--'

        if (typeof value !== 'number') return value

        switch (col.outputType) {
            case 'filesize':
                return formatFilesize(value)

            case 'date':
                return this.formatDateTime(value * 1000)

            case 'time':
                return formatPrintTime(value, false)

            case 'temp':
                return value.toFixed() + ' °C'

            case 'length':
                if (value > 1000) return (value / 1000).toFixed(2) + ' m'

                return value.toFixed(2) + ' mm'

            default:
                return value
        }
    }

    createThumbnailUrl(thumbnail: FileStateFileThumbnail) {
        let relative_url = ''
        if (this.item.filename.lastIndexOf('/') !== -1) {
            relative_url = this.item.filename.substring(0, this.item.filename.lastIndexOf('/') + 1)
        }

        return `${this.apiUrl}/server/files/gcodes/${escapePath(relative_url + thumbnail.relative_path)}?timestamp=${
            this.item.metadata.modified
        }`
    }

    mounted() {
        EventBus.on(CLOSE_CONTEXT_MENU, this.closeContextMenu)
    }

    beforeUnmount() {
        EventBus.off(CLOSE_CONTEXT_MENU, this.closeContextMenu)
    }
}
export default toNative(HistoryListPanel)
</script>
