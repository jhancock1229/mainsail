<template>
    <panel
        :title="$t('Machine.LogfilesPanel.Logfiles')"
        :icon="mdiFileDocumentEdit"
        card-class="machine-logfiles-panel"
        :collapsible="true">
        <template #buttons>
            <v-tooltip location="top">
                <template #activator="{ props }">
                    <v-btn
                        icon
                        rounded="0"
                        color="primary"
                        :ripple="true"
                        :loading="loadings.includes('loadingBtnRolloverLogs')"
                        :disabled="['printing', 'paused'].includes(printer_state)"
                        v-bind="props"
                        @click="showRolloverDialog = true">
                        <v-icon>{{ mdiFileSyncOutline }}</v-icon>
                    </v-btn>
                </template>
                <span>{{ $t('Machine.LogfilesPanel.Rollover') }}</span>
            </v-tooltip>
        </template>
        <v-card-text class="logfiles-grid pa-3">
            <logfiles-panel-generic-log v-for="logfile in logfiles" :key="logfile" :name="logfile" />
        </v-card-text>
        <logfiles-panel-rollover-dialog v-model="showRolloverDialog" />
    </panel>
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'
import { mdiFileDocumentEdit, mdiFileSyncOutline } from '@mdi/js'
import { genericLogfiles } from '@/store/variables'
import LogfilesPanelGenericLog from '@/components/panels/Machine/LogfilesPanel/LogfilesPanelGenericLog.vue'
import { FileStateFile } from '@/store/files/types'
@Component({
    components: { LogfilesPanelGenericLog, Panel },
})
class LogfilesPanel extends mixins(BaseMixin) {
    mdiFileDocumentEdit = mdiFileDocumentEdit
    mdiFileSyncOutline = mdiFileSyncOutline

    showRolloverDialog = false

    get filesInLogRoot(): FileStateFile[] {
        return this.$store.getters['files/getDirectory']('logs')?.childrens ?? []
    }

    get logfiles() {
        const logfiles = ['klippy', 'moonraker']

        genericLogfiles.forEach((logfile: string) => {
            const existsLogfile = this.filesInLogRoot.some((file) => file.filename === `${logfile}.log`)
            if (!existsLogfile) return

            logfiles.push(logfile)
        })

        return logfiles
    }
}
export default toNative(LogfilesPanel)
</script>

<style scoped>
.logfiles-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 12px;
}
</style>
