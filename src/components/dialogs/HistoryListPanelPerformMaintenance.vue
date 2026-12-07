<template>
    <v-dialog v-model="showDialog" :max-width="400" persistent @keydown.esc="closeDialog">
        <panel
            :title="$t('History.PerformMaintenance')"
            :icon="mdiNotebook"
            card-class="history-perform-maintenance-dialog"
            :margin-bottom="false">
            <template #buttons>
                <v-btn icon variant="text" rounded="0" @click="closeDialog">
                    <v-icon>{{ mdiCloseThick }}</v-icon>
                </v-btn>
            </template>
            <v-card-text class="pb-0">
                <v-row>
                    <v-col>
                        <v-textarea
                            v-model="note"
                            variant="outlined"
                            hide-details="auto"
                            :label="$t('History.AddANote')" />
                    </v-col>
                </v-row>
            </v-card-text>
            <v-card-actions>
                <v-spacer />
                <v-btn variant="text" @click="closeDialog">{{ $t('Buttons.Cancel') }}</v-btn>
                <v-btn v-if="showPerformButton" variant="text" color="primary" @click="perform">
                    {{ performButtonText }}
                </v-btn>
            </v-card-actions>
        </panel>
    </v-dialog>
</template>

<script lang="ts">
import { Component, Prop, Watch, VModel, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'
import { mdiCloseThick, mdiNotebook } from '@mdi/js'
import { GuiMaintenanceStateEntry } from '@/store/gui/maintenance/types'
import HistoryListPanelDetailMaintenanceHistoryEntry from '@/components/dialogs/HistoryListPanelDetailMaintenanceHistoryEntry.vue'

@Component({
    emits: ['close-details-dialog'],
    components: { Panel, HistoryListPanelDetailMaintenanceHistoryEntry },
})
class HistoryListPanelPerformMaintenance extends mixins(BaseMixin) {
    mdiCloseThick = mdiCloseThick
    mdiNotebook = mdiNotebook

    @VModel({ type: Boolean }) showDialog!: boolean
    @Prop({ type: Object, default: false }) readonly item!: GuiMaintenanceStateEntry

    note: string = ''

    get showPerformButton() {
        if (this.item.end_time) return false

        return this.item.reminder?.type ?? false
    }

    get performButtonText() {
        if (this.item.reminder?.type === 'repeat') return this.$t('History.PerformedAndReschedule')

        return this.$t('History.Performed')
    }

    closeDialog() {
        this.showDialog = false
    }

    perform() {
        this.$store.dispatch('gui/maintenance/perform', { id: this.item.id, note: this.note })
        this.$emit('close-details-dialog')
    }

    @Watch('showDialog')
    onShowDialogChanged(newVal: boolean) {
        if (!newVal) return

        this.note = ''
    }
}
export default toNative(HistoryListPanelPerformMaintenance)
</script>
