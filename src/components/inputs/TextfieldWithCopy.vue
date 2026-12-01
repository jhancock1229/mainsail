<template>
    <v-text-field
        class="textfield-with-copy"
        readonly
        density="compact"
        variant="outlined"
        hide-details
        :label="label"
        :model-value="value">
        <template #append-inner>
            <v-icon @click="copy">{{ mdiContentCopy }}</v-icon>
            <!-- shown by copy() only; Vuetify 3 places it beside the icon (Vuetify 2 needed position-x/-y and CSS) -->
            <v-tooltip
                v-model="isShowTooltip"
                activator="parent"
                location="start"
                :open-on-click="false"
                :open-on-hover="false"
                :open-on-focus="false">
                <span>{{ $t('App.TextfieldWithCopy.Copied') }}</span>
            </v-tooltip>
        </template>
    </v-text-field>
</template>
<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { mdiContentCopy } from '@mdi/js'
import { copyToClipboard } from '@/plugins/helpers'

@Component
class TextfieldWithCopy extends mixins(BaseMixin) {
    mdiContentCopy = mdiContentCopy

    @Prop({ type: String, required: true }) label!: string
    @Prop({ type: String, required: true }) value!: string

    isShowTooltip = false

    copy() {
        copyToClipboard(this.value)

        this.isShowTooltip = true
        setTimeout(() => (this.isShowTooltip = false), 2000)
    }
}
export default toNative(TextfieldWithCopy)
</script>
