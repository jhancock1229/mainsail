<template>
    <v-dialog v-model="showDialog" width="400" persistent>
        <panel
            :title="$t('EmergencyStopDialog.EmergencyStop')"
            toolbar-color="error"
            card-class="emergency-stop-dialog"
            :icon="mdiAlertOctagonOutline"
            :margin-bottom="false">
            <template #buttons>
                <v-btn icon rounded="0" @click="closePrompt">
                    <v-icon>{{ mdiCloseThick }}</v-icon>
                </v-btn>
            </template>
            <v-card-text>{{ $t('EmergencyStopDialog.AreYouSure') }}</v-card-text>
            <v-card-actions>
                <v-spacer />
                <v-btn variant="text" @click="closePrompt">{{ $t('Buttons.No') }}</v-btn>
                <v-btn color="error" variant="text" @click="emergencyStop">{{ $t('Buttons.Yes') }}</v-btn>
            </v-card-actions>
        </panel>
    </v-dialog>
</template>

<script lang="ts">
import { Component, VModel, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'

import { mdiAlertOctagonOutline, mdiCloseThick } from '@mdi/js'

@Component({
    components: { Panel },
})
class EmergencyStopDialog extends mixins(BaseMixin) {
    mdiAlertOctagonOutline = mdiAlertOctagonOutline
    mdiCloseThick = mdiCloseThick

    @VModel({ type: Boolean }) showDialog!: boolean

    emergencyStop() {
        this.$socket.emit('printer.emergency_stop', {}, { loading: 'topbarEmergencyStop' })

        this.closePrompt()
    }

    closePrompt() {
        this.showDialog = false
    }
}
export default toNative(EmergencyStopDialog)
</script>

<style scoped></style>
