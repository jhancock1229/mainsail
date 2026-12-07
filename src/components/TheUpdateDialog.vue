<template>
    <v-dialog :model-value="application !== ''" persistent max-width="800" class="mx-0">
        <v-card :loading="!complete">
            <template #loader="{ isActive }">
                <v-progress-linear :active="isActive" color="primary" indeterminate></v-progress-linear>
            </template>
            <v-toolbar flat density="compact">
                <v-toolbar-title>
                    <span class="text-subtitle-1">
                        <v-icon start>{{ mdiUpdate }}</v-icon>
                        <template v-if="application.substr(0, 8) === 'recover_' && !complete">
                            {{ $t('App.UpdateDialog.Recovering', { software: application.substr(8) }) }}
                        </template>
                        <template v-else-if="application.substr(0, 8) === 'recover_'">
                            {{ $t('App.UpdateDialog.RecoveringDone', { software: application.substr(8) }) }}
                        </template>
                        <template v-else-if="!complete">
                            {{ $t('App.UpdateDialog.Updating', { software: application }) }}
                        </template>
                        <template v-else>
                            {{ $t('App.UpdateDialog.UpdatingDone', { software: application }) }}
                        </template>
                    </span>
                </v-toolbar-title>
            </v-toolbar>
            <v-card-text class="px-3">
                <v-row>
                    <v-col class="py-6 px-0">
                        <overlay-scrollbars ref="updaterLogScroll" class="updaterLogScroll">
                            <!-- a log without header, footer, paging or sorting UI: a plain table, oldest line first -->
                            <v-table class="updaterLog">
                                <tbody>
                                    <tr v-if="sortedMessages.length === 0">
                                        <td class="text-center" colspan="2">
                                            <div class="py-2">{{ $t('App.UpdateDialog.Empty') }}</div>
                                        </td>
                                    </tr>
                                    <tr v-for="(item, index) in sortedMessages" :key="index">
                                        <td class="log-cell title-cell py-2">
                                            {{ formatLogTime(item.date) }}
                                        </td>
                                        <td class="log-cell content-cell pl-0 py-2" style="width: 100%">
                                            <span
                                                v-if="item.message"
                                                class="message"
                                                v-html="messageHtml(item.message)"></span>
                                        </td>
                                    </tr>
                                </tbody>
                            </v-table>
                        </overlay-scrollbars>
                    </v-col>
                </v-row>
                <v-row>
                    <v-col class="text-center pt-5">
                        <v-btn variant="text" :disabled="!complete" color="primary" @click="close">
                            {{ $t('Buttons.Close') }}
                        </v-btn>
                    </v-col>
                </v-row>
            </v-card-text>
        </v-card>
    </v-dialog>
</template>

<script lang="ts">
import { Component, Watch, Ref, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { ServerUpdateManagerStateMessages } from '@/store/server/updateManager/types'
import { mdiUpdate } from '@mdi/js'
import OverlayScrollbars from '@/components/ui/OverlayScrollbars.vue'
import { textToHtml } from '@/plugins/sanitizeHtml'

@Component
class TheUpdateDialog extends mixins(BaseMixin) {
    @Ref() readonly updaterLogScroll!: InstanceType<typeof OverlayScrollbars>

    mdiUpdate = mdiUpdate

    get application() {
        return this.$store.state.server.updateManager.updateResponse.application ?? ''
    }

    get messages(): ServerUpdateManagerStateMessages[] {
        return this.$store.state.server.updateManager.updateResponse.messages ?? []
    }

    get complete() {
        return this.$store.state.server.updateManager.updateResponse.complete ?? true
    }

    // the order the Vuetify 2 table showed: oldest line first, so the newest is at the bottom where the log scrolls to
    get sortedMessages(): ServerUpdateManagerStateMessages[] {
        return [...this.messages].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    }

    // update-manager messages are plain text (command and git output): escape them, keep line breaks, link URLs
    messageHtml(message: string): string {
        return textToHtml(message)
    }

    formatLogTime(date: Date) {
        const hours = date.getHours() < 10 ? '0' + date.getHours().toString() : date.getHours()
        const minutes = date.getMinutes() < 10 ? '0' + date.getMinutes().toString() : date.getMinutes()
        const seconds = date.getSeconds() < 10 ? '0' + date.getSeconds().toString() : date.getSeconds()

        return hours + ':' + minutes + ':' + seconds
    }

    close() {
        if (
            this.application !== null &&
            this.complete &&
            ['client', 'mainsail', 'full'].includes(this.application.toLowerCase())
        ) {
            window.location.reload()
            return
        }

        this.$store.commit('server/updateManager/resetUpdateResponse')
        this.$socket.emit(
            'machine.update.status',
            { refresh: false },
            { action: 'server/updateManager/onUpdateStatus' }
        )
    }

    // the store pushes to the array, which a shallow Vue 3 watcher does not see: the length changes on every line
    @Watch('messages.length')
    messagesChanged() {
        setTimeout(() => {
            this.updaterLogScroll?.scrollTo({ y: '100%' })
        }, 50)
    }
}
export default toNative(TheUpdateDialog)
</script>

<style scoped>
.updaterLogScroll {
    height: 350px;
    max-height: 350px;
    overflow-x: hidden;
}

.updaterLog .title-cell {
    white-space: nowrap;
    vertical-align: top;
}

.updaterLog > .v-table__wrapper > table > tbody > tr > td {
    height: auto;
}
</style>
