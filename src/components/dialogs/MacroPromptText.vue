<template>
    <v-row>
        <v-col>
            <p class="mb-0">{{ text }}</p>
        </v-col>
    </v-row>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { ServerStateEventPromptContent } from '@/store/server/types'

@Component({})
class MacroPromptText extends mixins(BaseMixin) {
    @Prop({ type: Object, required: true }) readonly event!: ServerStateEventPromptContent

    get text() {
        return this.event.message
    }
}
export default toNative(MacroPromptText)
</script>
