<template>
    <v-container fluid>
        <v-row>
            <v-col cols="12" md="6">
                <spike-decorated v-model="dialogOpen" :label="'Decorated ' + bumps" :count="bumps" @bumped="onBumped" />
                <div data-test="parent">parent bumps={{ bumps }} dialogOpen={{ dialogOpen }}</div>
            </v-col>
            <v-col cols="12" md="6">
                <panel
                    :title="$t('Panels.ToolheadControlPanel.Headline')"
                    card-class="spike-real"
                    :icon="mdiPrinter3dNozzle">
                    <v-card-text>
                        <div data-test="store">
                            connected={{ socketIsConnected }} klippy={{ klipperState }} hostname={{
                                hostname
                            }}
                            extruders={{ toolchangeMacros.length }}
                        </div>
                        <div data-test="plural">
                            {{ $t('Settings.MacrosTab.CountMacros', 2, { named: { count: 2 } }) }} | {{ pluralTest }}
                        </div>
                        <extruder-control-panel-tools v-if="toolchangeMacros.length" />
                    </v-card-text>
                </panel>
            </v-col>
        </v-row>
        <v-row>
            <v-col cols="12" md="6">
                <panel title="OverlayScrollbars" card-class="spike-os" :icon="mdiArrowUpDown">
                    <overlay-scrollbars
                        ref="scroller"
                        data-test="os"
                        style="height: 160px"
                        :options="{ overflowBehavior: { x: 'hidden' } }">
                        <v-list density="compact">
                            <v-list-subheader>Vuetify 2 shim: v-subheader</v-list-subheader>
                            <v-list-item v-for="n in 40" :key="n">
                                <v-list-item-content>
                                    <v-list-item-title>Row {{ n }}</v-list-item-title>
                                </v-list-item-content>
                            </v-list-item>
                        </v-list>
                    </overlay-scrollbars>
                    <v-card-actions>
                        <v-btn data-test="scroll-bottom" variant="text" @click="scrollBottom">scroll to bottom</v-btn>
                        <span data-test="scroll-top">top={{ scrollTop }}</span>
                    </v-card-actions>
                </panel>
            </v-col>
            <v-col cols="12" md="6">
                <panel title="Vuetify widgets" card-class="spike-widgets" :icon="mdiPalette">
                    <v-card-text>
                        <v-menu>
                            <template #activator="{ props }">
                                <v-btn data-test="menu" v-bind="props">menu</v-btn>
                            </template>
                            <v-list>
                                <v-list-item @click="menuPicked = 'A'">
                                    <v-list-item-title>A</v-list-item-title>
                                </v-list-item>
                            </v-list>
                        </v-menu>
                        <v-tooltip location="top">
                            <template #activator="{ props }">
                                <v-btn data-test="tooltip" class="ml-2" v-bind="props">tooltip</v-btn>
                            </template>
                            <span>tip</span>
                        </v-tooltip>
                        <v-btn data-test="theme" class="ml-2" @click="toggleTheme">theme</v-btn>
                        <v-btn data-test="primary" class="ml-2" color="primary" @click="setPrimary">primary</v-btn>
                        <v-btn data-test="toast" class="ml-2" @click="showToasts">toast</v-btn>
                        <v-select
                            v-model="selected"
                            class="mt-4"
                            :items="['one', 'two']"
                            label="select"
                            variant="outlined"
                            density="compact"
                            hide-details />
                        <div data-test="theme-state">
                            dark={{ isDark }} picked={{ menuPicked }} primaryVar={{ primaryVar }}
                        </div>
                        <v-tabs v-model="tab">
                            <v-tab>t1</v-tab>
                            <v-tab>t2</v-tab>
                        </v-tabs>
                        <v-tabs-window v-model="tab">
                            <v-tabs-window-item>tab item 1 (shim)</v-tabs-window-item>
                            <v-tabs-window-item>tab item 2 (shim)</v-tabs-window-item>
                        </v-tabs-window>
                    </v-card-text>
                    <v-data-table data-test="table" :headers="headers" :items="tableItems" density="compact" />
                </panel>
            </v-col>
        </v-row>
    </v-container>
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import { mdiArrowUpDown, mdiPalette, mdiPrinter3dNozzle } from '@mdi/js'
import BaseMixin from '@/components/mixins/base'
import ControlMixin from '@/components/mixins/control'
import { toast } from '@/plugins/toast'
import Panel from '@/components/ui/Panel.vue'
import SpikeDecorated from '@/spike/SpikeDecorated.vue'
import ExtruderControlPanelTools from '@/components/panels/Extruder/ExtruderControlPanelTools.vue'

@Component({ components: { Panel, SpikeDecorated, ExtruderControlPanelTools } })
class SpikePage extends mixins(BaseMixin, ControlMixin) {
    mdiArrowUpDown = mdiArrowUpDown
    mdiPalette = mdiPalette
    mdiPrinter3dNozzle = mdiPrinter3dNozzle

    bumps = 0
    dialogOpen = false
    menuPicked = ''
    selected = 'one'
    tab = 0
    scrollTop = 0
    primaryVar = ''
    headers = [
        { title: 'Name', key: 'name' },
        { title: 'Size', key: 'size' },
    ]
    tableItems = [
        { name: 'benchy.gcode', size: 1024 },
        { name: 'cube.gcode', size: 2048 },
    ]

    get hostname(): string {
        return this.$store.state.printer?.hostname ?? ''
    }

    get isDark(): boolean {
        return this.$vuetify.theme.global.current.dark
    }

    get pluralTest(): string {
        // $tc(key, n) is used 3 times in src; vue-i18n 9+ composition mode uses $t(key, n)
        return (
            this.$t('Panels.StatusPanel.JobqueueMoreFiles', 0, { named: { count: 0 } }) +
            ' / ' +
            this.$t('Machine.UpdatePanel.CommitsAvailable', { count: 5 }, 5)
        )
    }

    onBumped(value: number): void {
        this.bumps = value
    }

    scrollBottom(): void {
        const scroller = this.$refs.scroller as unknown as {
            scrollTo: (t: { y: string }) => void
            viewport: () => HTMLElement | null
        }
        scroller.scrollTo({ y: '100%' })
        this.scrollTop = Math.round(scroller.viewport()?.scrollTop ?? -1)
    }

    toggleTheme(): void {
        this.$vuetify.theme.change(this.isDark ? 'light' : 'dark')
    }

    showToasts(): void {
        this.$toast.info('from this.$toast')
        toast.success('from the toast seam')
    }

    setPrimary(): void {
        // App.vue writes theme colours like this today (plan B0 question 5)
        this.$vuetify.theme.themes.dark.colors.primary = '#ff00ff'
        this.$nextTick(() => {
            this.primaryVar = getComputedStyle(document.documentElement).getPropertyValue('--v-theme-primary').trim()
        })
    }
}
export default toNative(SpikePage)
</script>
