<template>
    <panel :title="label" card-class="spike-decorated" :icon="mdiFlask" collapsible>
        <v-card-text>
            <div data-test="label">{{ label }} / {{ $t('Panels.StatusPanel.Headline') }}</div>
            <div data-test="count">count={{ count }} watched={{ watchedCount }}</div>
            <div data-test="level">
                level1={{ level1Counter }} doubled={{ level1Doubled }} quadrupled={{
                    level2Quadrupled
                }}
                inheritedWatch={{ inheritedWatchHits }} level1Log={{ level1Log.length }}
            </div>
            <div data-test="klipper">klipperState={{ klipperState }} socket={{ socketIsConnected }}</div>
            <div data-test="dialog">dialog={{ showDialog }}</div>
            <div data-test="debounced">debounced={{ debouncedHits }}</div>
            <div data-test="rules">rule={{ ruleResult }}</div>
            <v-text-field ref="input" v-model="text" :rules="nameRules" label="Name" />
            <v-btn data-test="bump" color="primary" @click="bump">bump</v-btn>
            <v-btn data-test="level1" class="ml-2" @click="bumpLevel1">level1++</v-btn>
            <v-btn data-test="open" class="ml-2" @click="showDialog = true">open dialog</v-btn>
            <v-btn data-test="debounce" class="ml-2" @click="debounced">debounce</v-btn>
            <v-btn data-test="rule" class="ml-2" @click="runRule">rule</v-btn>
        </v-card-text>
    </panel>
</template>

<script lang="ts">
import { Component, Prop, Watch, Ref, VModel, Emit, mixins, toNative } from 'vue-facing-decorator'
import { mdiFlask } from '@mdi/js'
import BaseMixin from '@/components/mixins/base'
import SpikeLevel2Mixin from '@/spike/mixins/spikeLevel2'
import Panel from '@/components/ui/Panel.vue'
import { Debounce } from '@/plugins/debounce'

/**
 * Spike component written in today's Vue 2 style and converted by scripts/vue3-codemods.
 * Level 3 of a mixin chain: mixins(BaseMixin, SpikeLevel2Mixin), and SpikeLevel2Mixin extends SpikeLevel1Mixin.
 */
@Component({ components: { Panel } })
class SpikeDecorated extends mixins(BaseMixin, SpikeLevel2Mixin) {
    mdiFlask = mdiFlask

    @Prop({ type: String, required: true }) readonly label!: string
    @Prop({ type: Number, default: 0 }) declare readonly count: number
    @VModel({ type: Boolean }) showDialog!: boolean
    @Ref() readonly input!: HTMLElement

    text = ''
    watchedCount = -1
    inheritedWatchHits = 0
    debouncedHits = 0
    ruleResult = ''
    // B0 finding: a field initializer that closes over `this` (22 fields in 22 files today) breaks under
    // vue-facing-decorator, which builds data from a bare `new Class()`, so `this.$t` is undefined there.
    // The fix the codemod should apply: turn the field into a getter.
    get nameRules() {
        return [(value: string) => !!value || this.$t('Files.InvalidNameEmpty')]
    }

    @Watch('count', { immediate: true })
    onCountChanged(value: number): void {
        this.watchedCount = value
    }

    // @Watch on a getter inherited from level 1 through level 2
    @Watch('level1Doubled')
    onLevel1DoubledChanged(): void {
        this.inheritedWatchHits++
    }

    // @Watch on a BaseMixin getter backed by the store
    @Watch('klipperState')
    onKlipperStateChanged(value: string): void {
        window.console.debug('[spike] klipperState', value)
    }

    @Emit('bumped')
    bump(): number {
        return this.count + 1
    }

    @Debounce(50)
    debounced(): void {
        this.debouncedHits++
    }

    runRule(): void {
        try {
            this.ruleResult = String(this.nameRules[0](''))
        } catch (e) {
            this.ruleResult = 'ERROR: ' + (e as Error).message
        }
    }

    mounted(): void {
        window.console.debug('[spike] ref input', !!this.input)
    }

    beforeUnmount(): void {
        window.console.debug('[spike] beforeDestroy -> beforeUnmount')
    }
}
export default toNative(SpikeDecorated)
</script>
