<template>
    <v-row>
        <v-col cols="12" class="py-2 d-flex align-center">
            <span>
                <b class="mr-1">{{ $t('Files.CurrentPath') }}:</b>
                <path-navigation
                    :path="currentPath"
                    :base-directory-label="'/gcodes'"
                    :on-segment-click="clickPathNavGoToDirectory" />
            </span>
            <v-spacer />
            <v-tooltip v-if="disk_usage !== null" location="top">
                <template #activator="{ props }">
                    <span v-bind="props">
                        <b>{{ $t('Files.FreeDisk') }}:</b>
                        {{ formatFilesize(disk_usage.free) }}
                    </span>
                </template>
                <span>
                    {{ $t('Files.Used') }}: {{ formatFilesize(disk_usage.used) }}
                    <br />
                    {{ $t('Files.Free') }}: {{ formatFilesize(disk_usage.free) }}
                    <br />
                    {{ $t('Files.Total') }}: {{ formatFilesize(disk_usage.total) }}
                </span>
            </v-tooltip>
        </v-col>
    </v-row>
</template>
<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import GcodefilesMixin from '@/components/mixins/gcodefiles'
import { formatFilesize } from '@/plugins/helpers'

@Component
class GcodefilesPanelHeaderPathSize extends mixins(BaseMixin, GcodefilesMixin) {
    formatFilesize = formatFilesize

    get directory() {
        return this.$store.getters['files/getDirectory']('gcodes' + this.currentPath)
    }

    get disk_usage() {
        return this.directory?.disk_usage ?? { used: 0, free: 0, total: 0 }
    }

    clickPathNavGoToDirectory(segment: { location: string }) {
        this.currentPath = segment.location
    }
}
export default toNative(GcodefilesPanelHeaderPathSize)
</script>

<style scoped></style>
