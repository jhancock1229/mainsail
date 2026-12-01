<template>
    <text x="228" y="412" font-size="11px" font-weight="bold" text-anchor="end" :class="temperatureClass">
        {{ temperatureText }}
    </text>
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import MmuMixin from '@/components/mixins/mmu'

@Component
class MmuFilamentStatusTemperature extends mixins(BaseMixin, MmuMixin) {
    get temperatureClass() {
        const canExtrude = this.$store.state.printer.extruder?.can_extrude ?? false

        return {
            'text-disabled': !canExtrude,
        }
    }

    get temperatureText() {
        const extTemp = this.$store.state.printer.extruder?.temperature ?? null

        return extTemp ? `${extTemp.toFixed(0)}°C` : ''
    }
}
export default toNative(MmuFilamentStatusTemperature)
</script>
