<template>
    <responsive :breakpoints="{ small: (el: { width: number }) => el.width <= 350 }">
        <template #default="{ el }">
            <v-container>
                <v-row>
                    <v-col class="pa-0">
                        <v-list-subheader class="_subheadline">{{ subheadline }}</v-list-subheader>
                    </v-col>
                </v-row>
                <pressure-advance-settings :extruder="extruderStepper" :is-small="el.is.small" />
            </v-container>
        </template>
    </responsive>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import Responsive from '@/components/ui/Responsive.vue'
import { capitalize } from '@/plugins/helpers'

@Component({
    components: { Responsive },
})
class ExtruderStepperPressureAdvanceSettings extends mixins(BaseMixin) {
    @Prop({ required: true }) readonly extruderStepper!: string

    get name() {
        return this.extruderStepper.substring('extruder_stepper '.length)
    }

    get subheadline() {
        if (this.motionQueue) {
            return `${capitalize(this.name)} (${this.$t('Panels.ExtruderControlPanel.PressureAdvanceSettings.SyncedWithExtruder', { extruder: this.motionQueue })})`
        }

        return capitalize(this.name)
    }

    get extruderStepperObject() {
        return this.$store.state.printer?.[this.extruderStepper] ?? undefined
    }

    get motionQueue() {
        return this.extruderStepperObject?.motion_queue ?? ''
    }
}
export default toNative(ExtruderStepperPressureAdvanceSettings)
</script>

<style scoped>
._subheadline {
    height: auto;
}
</style>
