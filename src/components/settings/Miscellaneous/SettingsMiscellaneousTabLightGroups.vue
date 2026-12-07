<template>
    <settings-miscellaneous-tab-light-groups-form
        v-if="page === 'form'"
        :type="type"
        :name="name"
        :group-id="groupId"
        @close="openPage('')" />
    <settings-miscellaneous-tab-light-groups-list
        v-else
        :type="type"
        :name="name"
        @create-group="openPage('form')"
        @edit-group="editGroup"
        @close="close" />
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'

@Component({ emits: ['close'] })
class SettingsMiscellaneousTabLightGroups extends mixins(BaseMixin) {
    @Prop({ type: String, required: true }) readonly type!: string
    @Prop({ type: String, required: true }) readonly name!: string

    page = ''
    groupId: string | null = null

    editGroup(groupId: string) {
        this.openPage('form')
        this.groupId = groupId
    }

    openPage(name: string) {
        this.page = name
        this.groupId = null
    }

    close() {
        this.$emit('close')
    }
}
export default toNative(SettingsMiscellaneousTabLightGroups)
</script>
