<template>
    <div role="tablist" :aria-label="label" class="sh-tabs" :class="{ 'sh-tabs--small': small }">
        <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            role="tab"
            class="sh-tab"
            :data-tab="tab.id"
            :aria-selected="tab.id === modelValue ? 'true' : 'false'"
            @click="$emit('update:modelValue', tab.id)">
            {{ tab.label }}
        </button>
    </div>
</template>

<script lang="ts">
import { Component, Prop, toNative, Vue } from 'vue-facing-decorator'

export interface ShellTabItem {
    id: string
    label: string
}

@Component({ emits: ['update:modelValue'] })
class ShellTabs extends Vue {
    @Prop({ type: Array, required: true }) declare readonly tabs: ShellTabItem[]
    @Prop({ type: String, default: '' }) declare readonly modelValue: string
    @Prop({ type: String, required: true }) declare readonly label: string
    @Prop({ type: Boolean, default: false }) declare readonly small: boolean
}
export default toNative(ShellTabs)
</script>
