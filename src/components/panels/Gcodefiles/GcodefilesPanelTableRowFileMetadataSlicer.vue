<template>
    <td class="text-no-wrap">
        {{ item.slicer }}
        <template v-if="item.slicer_version">
            <br />
            <small>{{ item.slicer_version }}</small>
        </template>
    </td>
</template>
<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { FileStateGcodefile } from '@/store/files/types'

@Component
class GcodefilesPanelTableRowFileMetadataSlicer extends mixins(BaseMixin) {
    @Prop({ type: Object, required: true }) readonly item!: FileStateGcodefile
}
export default toNative(GcodefilesPanelTableRowFileMetadataSlicer)
</script>
