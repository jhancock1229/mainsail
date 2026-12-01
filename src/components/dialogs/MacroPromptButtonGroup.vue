<template>
    <v-row>
        <v-col class="text-center py-0">
            <macro-prompt-button
                v-for="(button, index) in children"
                :key="'prompt_' + groupIndex + '_' + index"
                :event="button" />
        </v-col>
    </v-row>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { ServerStateEventPrompt } from '@/store/server/types'

@Component({})
class MacroPromptButton extends mixins(BaseMixin) {
    @Prop({ type: Array, required: true }) readonly children!: ServerStateEventPrompt[]
    @Prop({ type: Number, required: true }) readonly groupIndex!: number
}
export default toNative(MacroPromptButton)
</script>
