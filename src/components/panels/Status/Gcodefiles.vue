<template>
    <v-card ref="filesGcodeCard" class="filesGcodeCard" flat>
        <!-- gcodeFiles is sorted and limited already, and the rows are this panel's own, so there is no header -->
        <v-data-table
            :items="gcodeFiles"
            :headers="headers"
            item-value="filename"
            hide-default-header
            hide-default-footer
            class="dashboard-gcodes-table">
            <template #no-data>
                <div class="text-center">{{ $t('Panels.StatusPanel.EmptyGcodes') }}</div>
            </template>

            <template #item="{ item }">
                <status-panel-gcodefiles-entry :key="item.filename" :content-td-width="contentTdWidth" :item="item" />
            </template>
        </v-data-table>
    </v-card>
</template>

<script lang="ts">
import { markRaw } from 'vue'
import { Component, Ref, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import ControlMixin from '@/components/mixins/control'
import { FileStateGcodefile } from '@/store/files/types'
import Panel from '@/components/ui/Panel.vue'
import StatusPanelGcodefilesEntry from '@/components/panels/Status/GcodefilesEntry.vue'
import type { ComponentPublicInstance as Vue } from 'vue'
import { Debounce } from '@/plugins/debounce'

@Component({
    components: { Panel, StatusPanelGcodefilesEntry },
})
class StatusPanelGcodefiles extends mixins(BaseMixin, ControlMixin) {
    contentTdWidth = 100
    resizeObserver: ResizeObserver | null = null

    @Ref() readonly filesGcodeCard!: Vue

    get filesLimit() {
        return this.$store.state.gui.uiSettings.dashboardFilesLimit ?? 5
    }

    get filesFilter() {
        return this.$store.state.gui.uiSettings.dashboardFilesFilter ?? []
    }

    get headers() {
        return [{ key: 'filename', sortable: false }]
    }

    get gcodeFiles(): FileStateGcodefile[] {
        let gcodes: FileStateGcodefile[] = this.$store.getters['files/getAllGcodes'] ?? []

        if (this.filesFilter.length > 0 && this.filesFilter.length < 3) {
            gcodes = gcodes.filter((file: FileStateGcodefile) => {
                if (this.filesFilter.includes('new') && file.last_status === null) return true
                if (this.filesFilter.includes('completed') && file.last_status === 'completed') return true
                if (
                    this.filesFilter.includes('failed') &&
                    file.last_status !== null &&
                    file.last_status !== 'completed'
                )
                    return true

                return false
            })
        }

        gcodes = gcodes
            .sort((a: FileStateGcodefile, b: FileStateGcodefile) => {
                return b.modified.getTime() - a.modified.getTime()
            })
            .slice(0, this.filesLimit)

        const requestItems = gcodes.filter(
            (file: FileStateGcodefile) => !file.metadataRequested && !file.metadataPulled
        )
        this.$store.dispatch(
            'files/requestMetadata',
            requestItems.map((file: FileStateGcodefile) => ({
                filename: 'gcodes/' + file.filename,
            }))
        )
        return gcodes
    }

    mounted() {
        this.resizeObserver = markRaw(new ResizeObserver(() => this.handleResize()))
        this.resizeObserver.observe(this.filesGcodeCard.$el)

        this.calcContentTdWidth()
    }

    beforeUnmount() {
        this.resizeObserver?.disconnect()
    }

    calcContentTdWidth() {
        this.contentTdWidth = this.filesGcodeCard?.$el.clientWidth - 48 - 48 - 32
    }

    @Debounce(200)
    handleResize() {
        this.$nextTick(() => {
            this.calcContentTdWidth()
        })
    }
}
export default toNative(StatusPanelGcodefiles)
</script>

<style scoped>
.filesGcodeCard {
    position: relative;
}
</style>
