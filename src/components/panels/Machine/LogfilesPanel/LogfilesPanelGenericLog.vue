<template>
    <v-btn :href="href" class="text-primary logfile-btn" @click="downloadLog">
        <v-icon class="mr-2">{{ mdiDownload }}</v-icon>
        {{ name }}
    </v-btn>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { mdiDownload } from '@mdi/js'

@Component
class LogfilesPanel extends mixins(BaseMixin) {
    mdiDownload = mdiDownload

    @Prop({ type: String, required: true }) name!: string

    get filename() {
        return this.name + '.log'
    }

    get href() {
        let path = '/server/files/logs/'
        if (['klippy', 'moonraker'].includes(this.name)) path = '/server/files/'

        return this.apiUrl + path + this.filename
    }

    downloadLog(event: MouseEvent) {
        event.preventDefault()

        const target = event.target as HTMLElement | null
        const href = target?.closest('a')?.href ?? ''
        if (href) window.open(href)
    }
}
export default toNative(LogfilesPanel)
</script>

<style scoped>
.logfile-btn {
    width: 100%;
    min-width: 0 !important;
}
</style>
