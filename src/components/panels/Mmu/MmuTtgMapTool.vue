<template>
    <text :x="positionX" :y="positionY" text-anchor="end" :fill="fill" font-size="10px" :font-weight="fontWeight">
        {{ name }}
    </text>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import MmuMixin, {
    MmuTtgMap_START_X,
    MmuTtgMap_START_Y,
    MmuTtgMap_VERTICAL_SPACING,
    TOOL_GATE_UNKNOWN,
} from '@/components/mixins/mmu'

@Component
class MmuTtgMapTool extends mixins(BaseMixin, MmuMixin) {
    @Prop({ required: true }) readonly tool!: number
    @Prop({ default: TOOL_GATE_UNKNOWN }) readonly selectedTool!: number

    get name() {
        return `T${this.tool}`
    }

    get positionX() {
        return MmuTtgMap_START_X + 14
    }

    get positionY() {
        return this.tool * MmuTtgMap_VERTICAL_SPACING + MmuTtgMap_START_Y + 8
    }

    get fill() {
        return this.tool === this.selectedTool ? 'rgb(var(--v-theme-primary-lighten-1))' : 'currentColor'
    }

    get fontWeight() {
        return this.tool === this.selectedTool ? 'bold' : 'inherit'
    }
}
export default toNative(MmuTtgMapTool)
</script>
