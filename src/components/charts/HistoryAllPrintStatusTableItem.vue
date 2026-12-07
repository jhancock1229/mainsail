<template>
    <tr>
        <td>{{ item.displayName }}</td>
        <td class="text-right">{{ value }}</td>
    </tr>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { HistoryStatsValueNames, ServerHistoryStateAllPrintStatusEntry } from '@/store/server/history/types'
import { formatPrintTime } from '@/plugins/helpers'

@Component({
    components: {},
})
class HistoryAllPrintStatusTableItem extends mixins(BaseMixin) {
    @Prop({ type: Object }) item!: ServerHistoryStateAllPrintStatusEntry
    @Prop({ type: String, default: 'amount' }) valueName!: HistoryStatsValueNames

    get value() {
        if (this.valueName === 'filament') {
            if (this.item.value > 1000) return Math.round(this.item.value / 1000).toFixed(2) + ' m'

            return this.item.value.toFixed(0) + ' mm'
        }

        if (this.valueName === 'time') {
            return formatPrintTime(this.item.value, false)
        }

        return this.item.value.toString()
    }
}
export default toNative(HistoryAllPrintStatusTableItem)
</script>
