<template>
    <div>
        <div ref="picker"></div>
    </div>
</template>

<script lang="ts">
import { markRaw } from 'vue'
import { Component, Prop, Watch, Ref, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import iro from '@jaames/iro'
import { IroColor } from '@irojs/iro-core'
import { ColorPickerProps, IroColorPicker as IroCP } from '@jaames/iro/dist/ColorPicker.d'

// declared so Vue 3 does not also bind the listeners to the root element as native events
@Component({ emits: ['change', 'update:color'] })
class ColorPicker extends mixins(BaseMixin) {
    colorPicker: IroCP | null = null

    @Ref('picker')
    readonly picker!: HTMLElement

    @Prop({ type: [Object, String], default: '#ffffff' })
    readonly color!: IroColor

    @Prop({ type: Object, default: () => ({}) })
    readonly options!: ColorPickerProps

    @Watch('color', { deep: true })
    colorChanged(value: string) {
        if (this.colorPicker && this.colorPicker.color.rgbString !== value) {
            this.colorPicker.color.rgbString = value
        }
    }

    get internalOptions(): ColorPickerProps {
        return {
            ...this.options,
            color: this.color,
            borderWidth: 2,
            sliderSize: 16,
        }
    }

    emitColorChange(color: IroColor) {
        this.$emit('change', color)
        this.$emit('update:color', color)
    }

    onColorChange(color: IroColor) {
        this.emitColorChange(color)
    }

    mounted() {
        this.colorPicker = markRaw(iro.ColorPicker(this.picker, this.internalOptions))
        this.colorPicker.on('color:change', this.onColorChange)
    }

    beforeUnmount() {
        this.colorPicker?.off('color:change', this.onColorChange)
    }
}
export default toNative(ColorPicker)
</script>

<style scoped></style>
