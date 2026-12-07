<template>
    <v-tooltip location="top" :disabled="!showTooltip">
        <template #activator="{ props }">
            <v-btn
                ref="button"
                block
                :size="btnSizeSmall ? 'small' : btnSizeLarge ? 'large' : undefined"
                color="secondary"
                :disabled="disabled"
                :loading="btnLoading"
                v-bind="props"
                @click="sendCommand">
                <v-icon :start="!showTooltip">{{ icon }}</v-icon>
                <template v-if="!showTooltip">{{ text }}</template>
            </v-btn>
        </template>
        <span>{{ text }}</span>
    </v-tooltip>
</template>

<script lang="ts">
import { Component, Prop, Watch, Ref, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import MmuMixin from '@/components/mixins/mmu'
import type { ComponentPublicInstance as Vue } from 'vue'

@Component
class MmuControlsButton extends mixins(BaseMixin, MmuMixin) {
    @Prop({ required: true }) readonly disabled!: boolean
    @Prop({ required: true }) readonly icon!: string
    @Prop({ required: true }) readonly text!: string
    @Prop({ required: true }) readonly command!: string
    @Prop({ default: 'small' }) readonly size!: 'small' | 'large'
    @Ref() readonly button!: Vue

    showTooltip = false

    get largeFilamentStatus(): boolean {
        return this.$store.state.gui.view.mmu.largeFilamentStatus ?? false
    }

    get btnSizeSmall() {
        return this.size === 'small'
    }

    get btnSizeLarge() {
        return this.size === 'large'
    }

    get btnLoading() {
        return this.loadings.includes(this.command.toLowerCase())
    }

    calcBtnSize() {
        const width = this.button.$el.clientWidth ?? undefined

        if (width === undefined || width > 130) {
            this.showTooltip = false
            return
        }

        this.showTooltip = true
    }

    mounted() {
        this.calcBtnSize()
        window.addEventListener('resize', this.calcBtnSize)
    }

    beforeUnmount() {
        window.removeEventListener('resize', this.calcBtnSize)
    }

    sendCommand() {
        this.doSend(this.command, this.command.toLowerCase())
    }

    @Watch('largeFilamentStatus')
    onFilamentStatusSizeChange() {
        this.calcBtnSize()
    }
}
export default toNative(MmuControlsButton)
</script>
