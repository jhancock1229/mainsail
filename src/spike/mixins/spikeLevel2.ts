import { Component } from 'vue-facing-decorator'
import SpikeLevel1Mixin from '@/spike/mixins/spikeLevel1'

/** Level 2: plain class inheritance from level 1 (the way some Mainsail mixins extend each other). */
@Component
export default class SpikeLevel2Mixin extends SpikeLevel1Mixin {
    get level2Quadrupled(): number {
        return this.level1Doubled * 2
    }

    bumpLevel1(): void {
        this.level1Counter++
    }
}
