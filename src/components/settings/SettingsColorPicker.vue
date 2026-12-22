<template>
    <form class="settings-color-picker" @submit.prevent>
        <v-color-picker :model-value="pickerColor" :mode="mode" :modes="[mode]" @update:model-value="pick" />
    </form>
</template>

<script lang="ts">
import { Component, Prop, Watch, toNative, Vue } from 'vue-facing-decorator'

/**
 * A v-color-picker for settings tabs that save with a delay: it keeps the picked colour until the saved one arrives.
 * The form keeps the surrounding v-menu open when Enter confirms a typed value.
 */
@Component({ emits: ['change'] })
class SettingsColorPicker extends Vue {
    @Prop({ type: String, required: true }) readonly color!: string
    @Prop({ type: String, default: 'rgba' }) readonly mode!: 'rgba' | 'hexa'

    picked: string | null = null

    get pickerColor(): string {
        return this.picked ?? this.color
    }

    @Watch('color')
    onColorChanged(): void {
        this.picked = null
    }

    pick(color: string | null): void {
        if (!color) return

        this.picked = color
        this.$emit('change', color)
    }
}
export default toNative(SettingsColorPicker)
</script>
