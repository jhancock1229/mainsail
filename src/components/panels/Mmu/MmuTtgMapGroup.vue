<template>
    <g>
        <path :d="path" stroke-width="2" stroke-linecap="round" :class="elementClass" fill="none" />
        <text :x="textPositionX" :y="textPositionY" :class="elementClass" stroke-width="0" font-size="8px">
            {{ groupChar }}
        </text>
    </g>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import MmuMixin, {
    MmuTtgMap_GROUP_SPACING,
    MmuTtgMap_START_Y,
    MmuTtgMap_VERTICAL_SPACING,
} from '@/components/mixins/mmu'

@Component
class MmuTtgMapLine extends mixins(BaseMixin, MmuMixin) {
    @Prop({ required: true }) readonly groupNumber!: number
    @Prop({ required: true }) readonly group!: number[]
    @Prop({ required: true }) readonly index!: number
    @Prop({ required: true }) readonly gateX!: number
    @Prop({ required: true }) readonly groupX!: number
    @Prop({ default: -1 }) readonly currentGroup!: number

    get textPositionX() {
        return this.groupX + this.index * MmuTtgMap_GROUP_SPACING
    }

    get textPositionY() {
        return MmuTtgMap_START_Y + this.mmuNumGates * MmuTtgMap_VERTICAL_SPACING + 2
    }

    get path() {
        const tick = 5 // length of the horizontal tick
        const y1 = MmuTtgMap_START_Y + 4 // small offset to align with gate lines

        const paths: string[] = []
        let y0: number | null = null

        this.group.forEach((gate) => {
            const y = y1 + gate * MmuTtgMap_VERTICAL_SPACING
            paths.push(`M ${this.textPositionX + tick} ${y} L ${this.textPositionX} ${y}`)
            if (y0 !== null) {
                paths.push(`M ${this.textPositionX + tick} ${y0} L ${this.textPositionX + tick} ${y}`)
            }
            y0 = y
        })

        return paths.join(' ')
    }

    get groupChar() {
        return String.fromCharCode(this.groupNumber + 65)
    }

    get elementClass() {
        return this.groupNumber === this.currentGroup ? 'selected' : 'regular'
    }
}
export default toNative(MmuTtgMapLine)
</script>

<style scoped>
.regular {
    stroke: rgb(var(--v-theme-secondary-lighten-2));
    fill: rgb(var(--v-theme-secondary-lighten-2));
    font-weight: normal;
}
.selected {
    stroke: rgb(var(--v-theme-primary-lighten-1));
    fill: rgb(var(--v-theme-primary-lighten-1));
    font-weight: bold;
}
</style>
