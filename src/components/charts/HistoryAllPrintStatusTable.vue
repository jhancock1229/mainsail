<template>
    <v-table>
        <tbody>
            <history-all-print-status-table-item
                v-for="status in printStatusArrayChart"
                :key="status.name"
                :item="status"
                :value-name="valueName" />
        </tbody>
    </v-table>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import HistoryStatsMixin from '@/components/mixins/historyStats'
import HistoryAllPrintStatusTableItem from '@/components/charts/HistoryAllPrintStatusTableItem.vue'
import { HistoryStatsValueNames } from '@/store/server/history/types'

@Component({
    components: { HistoryAllPrintStatusTableItem },
})
class HistoryAllPrintStatusTable extends mixins(BaseMixin, HistoryStatsMixin) {
    @Prop({ type: String, default: 'amount' }) valueName!: HistoryStatsValueNames
}
export default toNative(HistoryAllPrintStatusTable)
</script>
