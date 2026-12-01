<template>
    <div>
        <v-card flat>
            <v-card-text>
                <settings-row :title="$t('Settings.GCodeViewerTab.ShowAxes')">
                    <v-switch v-model="showAxes" class="mt-0" hide-details></v-switch>
                </settings-row>
                <v-divider class="my-2"></v-divider>
                <settings-row :title="$t('Settings.GCodeViewerTab.BackgroundColor')">
                    <v-menu :close-on-content-click="false" location="bottom left">
                        <template #activator="{ props }">
                            <v-btn :color="backgroundColor" class="minwidth-0 px-5" size="small" v-bind="props"></v-btn>
                        </template>
                        <settings-color-picker
                            :color="backgroundColor"
                            @change="updateColorValue('backgroundColor', $event)" />
                    </v-menu>
                </settings-row>
                <v-divider class="my-2"></v-divider>
                <settings-row :title="$t('Settings.GCodeViewerTab.GridColor')">
                    <v-menu :close-on-content-click="false" location="bottom left">
                        <template #activator="{ props }">
                            <v-btn :color="gridColor" class="minwidth-0 px-5" size="small" v-bind="props"></v-btn>
                        </template>
                        <settings-color-picker :color="gridColor" @change="updateColorValue('gridColor', $event)" />
                    </v-menu>
                </settings-row>
                <v-divider class="my-2"></v-divider>
                <settings-row :title="$t('Settings.GCodeViewerTab.ProgressColor')">
                    <v-menu :close-on-content-click="false" location="bottom left">
                        <template #activator="{ props }">
                            <v-btn :color="progressColor" class="minwidth-0 px-5" size="small" v-bind="props"></v-btn>
                        </template>
                        <settings-color-picker
                            :color="progressColor"
                            @change="updateColorValue('progressColor', $event)" />
                    </v-menu>
                </settings-row>
                <v-divider class="my-2"></v-divider>
                <settings-row :title="$t('Settings.GCodeViewerTab.ExtruderColor')">
                    <v-row no-gutters>
                        <v-menu
                            v-for="(extruderColor, index) in extruderColors"
                            :key="index"
                            :close-on-content-click="false"
                            location="bottom left">
                            <template #activator="{ props }">
                                <v-col align="right" class="mt-1" cols="12">
                                    <span class="mr-2">{{ index }}</span>
                                    <v-btn
                                        :color="extruderColors[index]"
                                        class="minwidth-0 px-5"
                                        size="small"
                                        v-bind="props"></v-btn>
                                </v-col>
                            </template>
                            <settings-color-picker
                                :color="extruderColors[index]"
                                @change="colorsUpdated($event, index)" />
                        </v-menu>
                    </v-row>
                </settings-row>
                <v-divider class="my-2"></v-divider>
                <settings-row :title="$t('Settings.GCodeViewerTab.MinFeed')">
                    <v-menu :close-on-content-click="false" location="bottom left">
                        <template #activator="{ props }">
                            <v-btn
                                :color="minFeedColor"
                                class="minwidth-0 px-5 mr-3"
                                size="small"
                                v-bind="props"></v-btn>
                        </template>
                        <settings-color-picker
                            :color="minFeedColor"
                            @change="updateColorValue('minFeedColor', $event)" />
                    </v-menu>
                    <v-text-field
                        v-model="minFeed"
                        :rules="[(v) => v > 0 || 'Minimum speed is 1']"
                        density="compact"
                        hide-details="auto"
                        variant="outlined"
                        suffix="mm/s"
                        type="number"
                        hide-spin-buttons
                        @blur="feedBlur"></v-text-field>
                </settings-row>
                <v-divider class="my-2"></v-divider>
                <settings-row :title="$t('Settings.GCodeViewerTab.MaxFeed')">
                    <v-menu :close-on-content-click="false" location="bottom left">
                        <template #activator="{ props }">
                            <v-btn
                                :color="maxFeedColor"
                                class="minwidth-0 px-5 mr-3"
                                size="small"
                                v-bind="props"></v-btn>
                        </template>
                        <settings-color-picker
                            :color="maxFeedColor"
                            @change="updateColorValue('maxFeedColor', $event)" />
                    </v-menu>
                    <v-text-field
                        v-model="maxFeed"
                        :rules="[(v) => v > 0 || 'Minimum speed is 1']"
                        density="compact"
                        hide-details="auto"
                        variant="outlined"
                        suffix="mm/s"
                        type="number"
                        hide-spin-buttons
                        @blur="feedBlur"></v-text-field>
                </settings-row>
            </v-card-text>
        </v-card>
    </div>
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import SettingsRow from '@/components/settings/SettingsRow.vue'
import SettingsColorPicker from '@/components/settings/SettingsColorPicker.vue'
import { Debounce } from '@/plugins/debounce'
import { set } from '@/plugins/reactivity'
import { clearColorObject } from '@/plugins/helpers'

@Component({
    components: { SettingsRow, SettingsColorPicker },
})
class SettingsGCodeViewerTab extends mixins(BaseMixin) {
    get showAxes(): boolean {
        return this.$store.state.gui.gcodeViewer.showAxes
    }

    set showAxes(newVal: boolean) {
        this.$store.dispatch('gui/saveSetting', { name: 'gcodeViewer.showAxes', value: newVal })
    }

    get extruderColors(): Array<string> {
        return this.$store.state.gui.gcodeViewer.extruderColors
    }

    @Debounce(500)
    colorsUpdated(value: string, index: number): void {
        const colors = [...this.extruderColors]
        colors[index] = clearColorObject(value)
        this.$store.dispatch('gui/saveSetting', { name: 'gcodeViewer.extruderColors', value: colors })
    }

    get backgroundColor(): string {
        return this.$store.state.gui.gcodeViewer.backgroundColor
    }

    set backgroundColor(newVal: string) {
        this.$store.dispatch('gui/saveSetting', { name: 'gcodeViewer.backgroundColor', value: newVal })
    }

    get gridColor(): string {
        return this.$store.state.gui.gcodeViewer.gridColor
    }

    set gridColor(newVal: string) {
        this.$store.dispatch('gui/saveSetting', { name: 'gcodeViewer.gridColor', value: newVal })
    }

    get progressColor(): string {
        return this.$store.state.gui.gcodeViewer.progressColor
    }

    set progressColor(newVal: string) {
        this.$store.dispatch('gui/saveSetting', { name: 'gcodeViewer.progressColor', value: newVal })
    }

    @Debounce(500)
    updateColorValue(colorElement: string, newVal: string): void {
        set(this, colorElement, clearColorObject(newVal))
    }

    get minFeed(): number {
        return this.$store.state.gui.gcodeViewer.minFeed
    }

    set minFeed(newVal: number) {
        this.$store.dispatch('gui/saveSetting', { name: 'gcodeViewer.minFeed', value: newVal })
    }

    get maxFeed(): number {
        return this.$store.state.gui.gcodeViewer.maxFeed
    }

    set maxFeed(newVal: number) {
        this.$store.dispatch('gui/saveSetting', { name: 'gcodeViewer.maxFeed', value: newVal })
    }

    get minFeedColor(): string {
        return this.$store.state.gui.gcodeViewer.minFeedColor
    }

    set minFeedColor(newVal: string) {
        this.$store.dispatch('gui/saveSetting', { name: 'gcodeViewer.minFeedColor', value: newVal })
    }

    get maxFeedColor(): string {
        return this.$store.state.gui.gcodeViewer.maxFeedColor
    }

    set maxFeedColor(newVal: string) {
        this.$store.dispatch('gui/saveSetting', { name: 'gcodeViewer.maxFeedColor', value: newVal })
    }

    feedBlur(): void {
        if (this.minFeed < 1) this.minFeed = 1
        if (this.maxFeed < this.minFeed) this.maxFeed = this.minFeed + 1
    }
}
export default toNative(SettingsGCodeViewerTab)
</script>
