<style scoped></style>

<template>
    <div>
        <v-dialog v-model="showDialog" width="900" persistent :fullscreen="isMobile">
            <panel
                :title="$t('Panels.StatusPanel.ExcludeObject.ExcludeObject')"
                :icon="mdiSelectionRemove"
                card-class="exclude-object-dialog"
                :margin-bottom="false">
                <template #buttons>
                    <v-btn icon variant="text" rounded="0" @click="hideDialog">
                        <v-icon>{{ mdiCloseThick }}</v-icon>
                    </v-btn>
                </template>
                <v-container>
                    <v-row>
                        <v-col cols="12" sm="6" class="pb-0 pb-sm-3">
                            <status-panel-exclude-object-dialog-map
                                :hover-name="hoverName"
                                @update:name="updateExcludeObjectDialogName"
                                @update:bool="updateExcludeObjectDialogBool"></status-panel-exclude-object-dialog-map>
                        </v-col>
                        <v-col cols="12" sm="6" class="pt-0 pt-sm-3">
                            <status-panel-exclude-object-dialog-list
                                :exclude-object-dialog-name="excludeObjectDialogName"
                                :exclude-object-dialog-bool="excludeObjectDialogBool"
                                :hover-name="hoverName"
                                @update:name="updateExcludeObjectDialogName"
                                @update:hover-name="updateHoverObjectDialogName"
                                @update:bool="updateExcludeObjectDialogBool"></status-panel-exclude-object-dialog-list>
                        </v-col>
                    </v-row>
                </v-container>
            </panel>
        </v-dialog>
    </div>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import StatusPanelExcludeObjectDialogMap from '@/components/panels/Status/ExcludeObjectDialogMap.vue'
import StatusPanelExcludeObjectDialogList from '@/components/panels/Status/ExcludeObjectDialogList.vue'
import Panel from '@/components/ui/Panel.vue'
import { mdiCloseThick, mdiSelectionRemove } from '@mdi/js'
@Component({
    emits: ['update:showDialog', 'update:name', 'update:bool'],
    components: { Panel, StatusPanelExcludeObjectDialogList, StatusPanelExcludeObjectDialogMap },
})
class StatusPanelExcludeObjectDialog extends mixins(BaseMixin) {
    hoverName = ''

    mdiSelectionRemove = mdiSelectionRemove
    mdiCloseThick = mdiCloseThick

    @Prop({ required: true }) declare readonly showDialog: boolean
    @Prop({ required: true }) declare readonly excludeObjectDialogBool: boolean
    @Prop({ required: true }) declare readonly excludeObjectDialogName: string

    hideDialog() {
        this.$emit('update:showDialog', false)
    }

    get passName() {
        return this.excludeObjectDialogName
    }

    set passName(newVal: string) {
        this.$emit('update:name', newVal)
    }

    updateExcludeObjectDialogBool(newVal: boolean) {
        this.$emit('update:bool', newVal)
    }

    updateExcludeObjectDialogName(newVal: string) {
        this.$emit('update:name', newVal)
    }

    updateHoverObjectDialogName(newVal: string) {
        this.hoverName = newVal
    }
}
export default toNative(StatusPanelExcludeObjectDialog)
</script>
