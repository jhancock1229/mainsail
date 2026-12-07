<template>
    <v-row class="flex-grow-0">
        <v-col class="px-6 pt-6 pb-3 py-4">
            <v-btn density="compact" size="small" class="w-100 elevation-0" @click="showDialog = true">
                {{ mappedTool }} > {{ name }}
            </v-btn>
            <afc-unit-lane-mapping-tool-dialog v-model="showDialog" :name="name" />
        </v-col>
    </v-row>
</template>
<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import AfcMixin from '@/components/mixins/afc'

@Component
class AfcPanelUnitLaneHeader extends mixins(BaseMixin, AfcMixin) {
    @Prop({ type: String, required: true }) readonly name!: string

    showDialog = false

    get lane() {
        return this.getAfcLaneObject(this.name)
    }

    get mappedTool() {
        const map = this.lane.map
        if (!map || map.length === 0) return 'NONE'

        return Array.isArray(map) ? map.join(', ') : map
    }
}
export default toNative(AfcPanelUnitLaneHeader)
</script>
