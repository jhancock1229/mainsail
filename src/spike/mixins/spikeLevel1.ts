import { Component, Vue, Watch } from 'vue-facing-decorator'

/** Level 1 of the spike's mixin chain: holds data and a getter that level 3 watches. */
@Component
export default class SpikeLevel1Mixin extends Vue {
    level1Counter = 0

    get level1Doubled(): number {
        return this.level1Counter * 2
    }

    level1Log: string[] = []

    @Watch('level1Counter')
    onLevel1CounterChanged(value: number): void {
        this.level1Log.push(`level1 watch ${value}`)
    }
}
