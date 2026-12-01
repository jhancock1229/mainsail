<template>
    <v-dialog v-model="showDialog" width="400">
        <panel :title="$t('Files.NewDirectory')" card-class="gcodefiles-new-directory-dialog" :margin-bottom="false">
            <template #buttons>
                <v-btn icon rounded="0" @click="closePrompt">
                    <v-icon>{{ mdiCloseThick }}</v-icon>
                </v-btn>
            </template>
            <v-card-text>
                <v-text-field
                    ref="inputField"
                    v-model="name"
                    :label="$t('Files.Name')"
                    required
                    :rules="nameInputRules"
                    @update:error="updateIsInvalidName"
                    @keydown.enter="createDirectoryAction" />
            </v-card-text>
            <v-card-actions>
                <v-spacer />
                <v-btn variant="text" @click="closePrompt">{{ $t('Buttons.Cancel') }}</v-btn>
                <v-btn
                    :disabled="isInvalidName || name.length === 0"
                    color="primary"
                    variant="text"
                    @click="createDirectoryAction">
                    {{ $t('Files.Create') }}
                </v-btn>
            </v-card-actions>
        </panel>
    </v-dialog>
</template>

<script lang="ts">
import { Component, Watch, Ref, VModel, mixins, toNative } from 'vue-facing-decorator'
import type { FocusableRef } from '@/types/vuetify'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'
import { mdiCloseThick } from '@mdi/js'
import GcodefilesMixin from '@/components/mixins/gcodefiles'

@Component({
    components: { Panel },
})
class GcodefilesCreateDirectoryDialog extends mixins(BaseMixin, GcodefilesMixin) {
    mdiCloseThick = mdiCloseThick

    name = ''
    isInvalidName = false

    @VModel({ type: Boolean }) showDialog!: boolean
    @Ref() readonly inputField!: FocusableRef

    get nameInputRules() {
        return [
            (value: string) => !!value || this.$t('Files.InvalidNameEmpty'),
            (value: string) => !this.existsFilename(value) || this.$t('Files.InvalidNameAlreadyExists'),
        ]
    }

    updateIsInvalidName(value: boolean) {
        this.isInvalidName = value
    }

    createDirectoryAction() {
        this.$socket.emit(
            'server.files.post_directory',
            { path: 'gcodes' + this.currentPath + '/' + this.name },
            { action: 'files/getCreateDir' }
        )

        this.closePrompt()
    }

    closePrompt() {
        this.showDialog = false
    }

    @Watch('showDialog')
    onShowDialogChanged(newVal: boolean) {
        if (!newVal) return

        this.name = ''
        this.isInvalidName = false

        setTimeout(() => {
            this.inputField?.focus()
        })
    }
}
export default toNative(GcodefilesCreateDirectoryDialog)
</script>
