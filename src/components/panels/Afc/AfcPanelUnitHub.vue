<template>
    <div class="ml-3">
        <v-tooltip location="top">
            <template #activator="{ props }">
                <span
                    v-bind="props"
                    class="sensor-status rounded-circle d-inline-block mr-2"
                    :class="sensorClass"
 />
            </template>
            <span>{{ sensorOutput }}</span>
        </v-tooltip>
        <span class="text-body-1">{{ $t('Panels.AfcPanel.Hub') }}</span>
    </div>
</template>
<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import AfcMixin from '@/components/mixins/afc'

@Component
class AfcPanelUnitHub extends mixins(BaseMixin, AfcMixin) {
    @Prop({ type: String, required: true }) readonly name!: string

    get hub() {
        return this.getAfcHubObject(this.name)
    }

    get sensorStatus() {
        return this.hub.state ?? false
    }

    get sensorOutput() {
        const status = this.sensorStatus ? this.$t('Panels.AfcPanel.Detected') : this.$t('Panels.AfcPanel.Empty')

        return `${this.name} ${this.$t('Panels.AfcPanel.HubLoad')} - ${status}`
    }

    get sensorClass() {
        return {
            success: this.sensorStatus,
            error: !this.sensorStatus,
        }
    }
}
export default toNative(AfcPanelUnitHub)
</script>

<style scoped>
.sensor-status {
    width: 10px;
    height: 10px;
}
</style>
