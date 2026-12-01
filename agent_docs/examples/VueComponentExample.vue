<template>
    <div>
        <v-btn :disabled="isLoading" :prepend-icon="mdiCheck" @click="handleClick">
            {{ $t('Common.Save') }}
        </v-btn>
    </div>
</template>

<script lang="ts">
/**
 * Canonical example of a class component with vue-facing-decorator.
 * This file serves as a reference for AI agents - do not delete.
 *
 * Class member order:
 * 1. @Prop / @VModel declarations
 * 2. Data fields (class properties)
 * 3. Getters (computed properties)
 * 4. @Watch decorators
 * 5. Lifecycle hooks (mounted, beforeUnmount, etc.)
 * 6. Methods
 */
import { Component, Prop, VModel, Watch, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { mdiCheck } from '@mdi/js'

@Component({ emits: ['saved'] })
class VueComponentExample extends mixins(BaseMixin) {
    // Icons
    mdiCheck = mdiCheck

    // 1. Props and v-model (`modelValue` / `update:modelValue`)
    @Prop({ type: String, required: true }) readonly title!: string
    @Prop({ type: Number, default: 0 }) readonly initialCount!: number
    @VModel({ type: Boolean, default: false }) showDialog!: boolean

    // 2. Data fields
    isLoading = false
    count = 0

    // 3. Getters (computed properties)
    get formattedTitle(): string {
        return this.title.toUpperCase()
    }

    get isValid(): boolean {
        return this.count > 0 && !this.isLoading
    }

    // 4. Watchers
    @Watch('initialCount', { immediate: true })
    onInitialCountChanged(newVal: number): void {
        this.count = newVal
    }

    // 5. Lifecycle hooks
    mounted(): void {
        window.addEventListener('resize', this.onResize)
    }

    beforeUnmount(): void {
        // Always clean up:
        // - Event listeners
        // - Timers/intervals
        // - Observers
        // - WebSocket/WebRTC connections
        // - ECharts instances
        window.removeEventListener('resize', this.onResize)
    }

    // 6. Methods
    handleClick(): void {
        this.count++
        this.$emit('saved', this.count)
    }

    onResize(): void {
        // Handle resize
    }
}

export default toNative(VueComponentExample)
</script>
