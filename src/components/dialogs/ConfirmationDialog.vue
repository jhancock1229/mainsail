<template>
    <v-dialog v-model="showDialog" width="400" :fullscreen="isMobile">
        <panel card-class="confirm-top-corner-menu-dialog" :icon="iconToUse" :title="title" :margin-bottom="false">
            <template #buttons>
                <v-btn icon variant="text" rounded="0" @click="close">
                    <v-icon>{{ mdiCloseThick }}</v-icon>
                </v-btn>
            </template>
            <v-card-text>{{ text }}</v-card-text>
            <v-card-actions>
                <v-spacer />
                <v-btn variant="text" @click="close">{{ cancelButtonComputed }}</v-btn>
                <v-btn variant="text" :color="actionButtonColor" @click="action">{{ actionButtonText }}</v-btn>
            </v-card-actions>
        </panel>
    </v-dialog>
</template>
<script lang="ts">
import { Component, Prop, VModel, mixins, toNative } from 'vue-facing-decorator'
import Panel from '@/components/ui/Panel.vue'
import BaseMixin from '@/components/mixins/base'
import { mdiAlert, mdiCloseThick } from '@mdi/js'

@Component({
    emits: ['action'],
    components: { Panel },
})
class ConfirmationDialog extends mixins(BaseMixin) {
    mdiAlert = mdiAlert
    mdiCloseThick = mdiCloseThick

    @VModel({ type: Boolean }) showDialog!: boolean
    @Prop({ type: String, required: true }) title!: string
    @Prop({ type: String, required: true }) text!: string
    @Prop({ type: String, required: true }) actionButtonText!: string
    @Prop({ type: String, default: '' }) cancelButtonText!: string
    @Prop({ type: String, default: 'error' }) actionButtonColor!: string
    @Prop({ type: String, default: null }) icon!: string | null

    get iconToUse() {
        return this.icon ?? this.mdiAlert
    }

    get cancelButtonComputed(): string {
        return this.cancelButtonText || this.$t('Buttons.Cancel').toString()
    }

    action() {
        this.$emit('action')
        this.showDialog = false
    }

    close() {
        this.showDialog = false
    }
}
export default toNative(ConfirmationDialog)
</script>
