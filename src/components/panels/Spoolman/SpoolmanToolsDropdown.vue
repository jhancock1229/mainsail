<template>
    <v-menu :close-on-content-click="false" location="left">
        <template #activator="{ props }">
            <v-btn icon rounded="0" v-bind="props">
                <v-icon>{{ mdiSwapVertical }}</v-icon>
            </v-btn>
        </template>
        <v-list density="compact">
            <v-list-item>
                <v-btn size="small" @click="showChangeSpoolDialog = true">
                    <v-icon start>{{ mdiSwapVertical }}</v-icon>
                    {{ $t('Panels.SpoolmanPanel.ActiveSpool') }}
                </v-btn>
            </v-list-item>
            <spoolman-tools-dropdown-item v-for="tool in tools" :key="tool" :object-name="tool" />
        </v-list>
        <spoolman-change-spool-dialog v-model="showChangeSpoolDialog" />
    </v-menu>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { mdiSwapVertical } from '@mdi/js'
import SpoolmanToolsDropdownItem from '@/components/panels/Spoolman/SpoolmanToolsDropdownItem.vue'

@Component({
    components: { SpoolmanToolsDropdownItem },
})
class SpoolmanToolsDropdown extends mixins(BaseMixin) {
    mdiSwapVertical = mdiSwapVertical

    showChangeSpoolDialog = false

    @Prop({ required: false, default: false }) readonly tools!: string[]
}
export default toNative(SpoolmanToolsDropdown)
</script>
