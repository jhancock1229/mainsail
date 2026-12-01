<template>
    <v-dialog v-model="showDialog" width="500" persistent :fullscreen="isMobile">
        <panel
            id="devices-dialog"
            :title="$t('DevicesDialog.Headline')"
            :icon="mdiUsb"
            card-class="devices-dialog"
            :margin-bottom="false"
            style="overflow: hidden"
            :height="isMobile ? 0 : 548">
            <template #buttons>
                <v-menu :location="true ? 'left' : undefined" :close-on-content-click="false" attach="#devices-dialog">
                    <template #activator="{ props }">
                        <v-btn icon rounded="0" v-bind="props">
                            <v-icon size="small">{{ mdiCog }}</v-icon>
                        </v-btn>
                    </template>
                    <v-list>
                        <v-list-item class="minHeight36">
                            <v-checkbox
                                v-model="hideSystemEntries"
                                class="mt-0"
                                hide-details
                                :label="$t('DevicesDialog.HideSystemEntries')" />
                        </v-list-item>
                    </v-list>
                </v-menu>
                <v-btn icon rounded="0" @click="closePrompt">
                    <v-icon>{{ mdiCloseThick }}</v-icon>
                </v-btn>
            </template>
            <v-tabs v-model="tab" fixed-tabs>
                <v-tab v-for="tab in tabs" :key="tab.tab">{{ tab.title }}</v-tab>
            </v-tabs>
            <overlay-scrollbars style="max-height: 400px; overflow-x: hidden">
                <v-tabs-window v-model="tab">
                    <v-tabs-window-item v-for="canInterface in canInterfaces" :key="canInterface">
                        <devices-dialog-can :hide-system-entries="hideSystemEntries" :name="canInterface" />
                    </v-tabs-window-item>
                    <v-tabs-window-item key="serial">
                        <devices-dialog-serial :hide-system-entries="hideSystemEntries" />
                    </v-tabs-window-item>
                    <v-tabs-window-item key="usb">
                        <devices-dialog-usb :hide-system-entries="hideSystemEntries" />
                    </v-tabs-window-item>
                    <v-tabs-window-item key="video">
                        <devices-dialog-video :hide-system-entries="hideSystemEntries" />
                    </v-tabs-window-item>
                </v-tabs-window>
            </overlay-scrollbars>
        </panel>
    </v-dialog>
</template>

<script lang="ts">
import { Component, VModel, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'

import { mdiCog, mdiCloseThick, mdiUsb } from '@mdi/js'

@Component({
    components: { Panel },
})
class DevicesDialog extends mixins(BaseMixin) {
    mdiCog = mdiCog
    mdiUsb = mdiUsb
    mdiCloseThick = mdiCloseThick

    tab = 'serial'
    hideSystemEntries = true

    @VModel({ type: Boolean }) showDialog!: boolean

    get tabs() {
        const output: { tab: string; title: string }[] = [
            {
                tab: 'serial',
                title: 'Serial',
            },
            {
                tab: 'usb',
                title: 'USB',
            },
            {
                tab: 'video',
                title: 'Video',
            },
        ]

        this.canInterfaces.forEach((name) => {
            output.push({
                tab: name,
                title: name.toUpperCase(),
            })
        })

        return output.sort((a, b) => a.title.localeCompare(b.title))
    }

    get canInterfaces() {
        return Object.keys(this.$store.state.server.system_info?.canbus ?? {})
    }

    closePrompt() {
        this.showDialog = false
    }
}
export default toNative(DevicesDialog)
</script>

<style scoped></style>
