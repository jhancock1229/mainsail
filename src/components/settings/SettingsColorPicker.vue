<template>
    <form class="settings-color-picker" @submit.prevent>
        <v-color-picker :model-value="pickerColor" :mode="mode" :modes="[mode]" @update:model-value="pick" />
    </form>
</template>

<script lang="ts">
import { Component, Prop, Watch, toNative, Vue } from 'vue-facing-decorator'

/**
 * A v-color-picker for the settings tabs, which save the picked colour with a delay.
 *
 * Vuetify 3 shows the bound colour while the picker is controlled, so a debounced save would leave the inputs and the
 * preview behind until the store catches up (Vuetify 2 kept its own copy). This keeps the picked colour until the
 * saved one arrives. `change` sends the colour in the format of `color`, a hex string. Only one mode is offered, as
 * the Vuetify 2 pickers did with hide-mode-switch.
 *
 * The form keeps the surrounding v-menu open when Enter confirms a typed value, as in Vuetify 2: a Vuetify 3 menu
 * treats Enter like Tab and closes when the focused input is its last focusable element, unless it is in a form.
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
