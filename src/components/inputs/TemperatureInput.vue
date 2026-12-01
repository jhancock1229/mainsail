<template>
    <div class="d-flex align-center">
        <form @submit.prevent="setTemps">
            <v-text-field
                v-model.number="value"
                suffix="°C"
                type="number"
                density="compact"
                variant="outlined"
                hide-details
                hide-spin-buttons
                class="_temp-input"
                :style="inputStyle"
                @blur="value = target"
                @focus="$event.target.select()" />
        </form>
        <!-- Vuetify 2 `offset-y left`: below the button, right edges aligned -->
        <v-menu v-if="presets" location="bottom end" title="Preheat">
            <template #activator="{ props }">
                <v-btn
                    :disabled="['printing', 'paused'].includes(printer_state)"
                    tabindex="-1"
                    size="x-small"
                    variant="plain"
                    v-bind="props"
                    class="pa-0"
                    style="min-width: 24px">
                    <v-icon>{{ mdiMenuDown }}</v-icon>
                </v-btn>
            </template>
            <v-list density="compact" class="py-0">
                <v-list-item
                    v-for="preset of presets"
                    :key="preset.value"
                    link
                    style="min-height: 32px"
                    @click="doSend(`${command} ${attributeName}=${name} TARGET=${preset.value}`)">
                    <div class="_preset">
                        <v-icon v-if="preset.value === 0" else color="primary" size="small" class="_preset-icon">
                            {{ mdiSnowflake }}
                        </v-icon>
                        <v-icon v-else size="small" class="_preset-icon">{{ mdiFire }}</v-icon>
                        <span style="padding-top: 2px">{{ preset.value }}°C</span>
                    </div>
                </v-list-item>
            </v-list>
        </v-menu>
    </div>
</template>

<script lang="ts">
import { Component, Prop, Watch, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import ControlMixin from '@/components/mixins/control'
import { mdiSnowflake, mdiFire, mdiMenuDown } from '@mdi/js'
import { GuiPresetsHeaterPreset } from '@/store/gui/presets/types'

@Component
class TemperatureInput extends mixins(BaseMixin, ControlMixin) {
    mdiSnowflake = mdiSnowflake
    mdiFire = mdiFire
    mdiMenuDown = mdiMenuDown

    value: number | string = 0

    @Prop({ type: String, required: true }) readonly name!: string
    @Prop({ type: Number, required: true, default: 0 }) readonly target!: number
    @Prop({ type: Number, required: true }) readonly min_temp!: number
    @Prop({ type: Number, required: true }) readonly max_temp!: number
    @Prop({ type: String, required: true }) readonly command!: string
    @Prop({ type: String, required: true }) readonly attributeName!: string
    @Prop({ type: Array, default: () => [] }) readonly presets!: GuiPresetsHeaterPreset[]
    @Prop({ type: Number, default: 3 }) readonly inputDigits!: number

    get inputStyle() {
        const PER_DIGIT = 10
        const WIDTH_C_GRAD = 21
        const PADDING = 20
        const SPACE_FOR_DECIMAL = 10

        const width = this.inputDigits * PER_DIGIT + WIDTH_C_GRAD + PADDING + SPACE_FOR_DECIMAL

        return {
            width: `${width}px`,
        }
    }

    private normalizeValue(raw: number | string | null): number {
        if (typeof raw === 'string') raw = parseFloat(raw)
        if (raw === null || isNaN(raw)) return 0
        return raw
    }

    setTemps(): void {
        const temp = this.normalizeValue(this.value)

        if (temp > this.max_temp) {
            this.value = this.target
            const msg = this.$t('Panels.TemperaturePanel.TempTooHigh', {
                name: this.name,
                max: this.max_temp,
            }).toString()
            this.$toast.error(msg)
            return
        }

        if (temp < this.min_temp && temp !== 0) {
            this.value = this.target
            const msg = this.$t('Panels.TemperaturePanel.TempTooLow', {
                name: this.name,
                min: this.min_temp,
            }).toString()
            this.$toast.error(msg)
            return
        }

        // don't send a command if the temperature is unchanged
        if (this.target === temp) return

        this.doSend(`${this.command} ${this.attributeName}=${this.name} TARGET=${temp}`)
    }

    mounted(): void {
        this.value = this.target
    }

    @Watch('target')
    targetChanged(newVal: number): void {
        this.value = newVal
    }
}
export default toNative(TemperatureInput)
</script>

<style scoped>
/* Vuetify 2 `.v-input__slot { min-height: 1rem; padding: 0 8px }` and 4px input padding */
._temp-input :deep(.v-field) {
    --v-input-control-height: 1rem;
    --v-input-padding-top: 0px;
    --v-field-padding-top: 4px;
    --v-field-padding-bottom: 4px;
    --v-field-padding-start: 8px;
    --v-field-padding-end: 8px;
}

._preset {
    font-size: 0.875rem;
}

._preset-icon {
    margin-top: -1px;
    margin-right: 4px;
}
</style>
