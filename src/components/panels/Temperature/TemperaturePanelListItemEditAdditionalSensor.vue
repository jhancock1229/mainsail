<template>
    <v-row>
        <v-col cols="12" class="py-1">
            <v-checkbox v-model="value" :label="label" hide-details class="mt-0" />
        </v-col>
    </v-row>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'

@Component
class TemperaturePanelListItemEditAdditionalSensor extends mixins(BaseMixin) {
    @Prop({ type: String, required: true }) readonly objectName!: string
    @Prop({ type: String, required: true }) readonly additionalSensor!: string

    get value() {
        return this.$store.getters['gui/getDatasetAdditionalSensorValue']({
            name: this.objectName,
            type: this.additionalSensor,
        })
    }

    set value(newVal) {
        this.$store.dispatch('gui/setDatasetAdditionalSensorStatus', {
            objectName: this.objectName,
            dataset: this.additionalSensor,
            value: newVal,
        })
    }

    get label() {
        return this.$t('Panels.TemperaturePanel.ShowNameInList', {
            name: this.additionalSensor,
        })
    }
}
export default toNative(TemperaturePanelListItemEditAdditionalSensor)
</script>
