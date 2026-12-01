<template>
    <v-menu location="bottom end" :close-on-content-click="false" content-class="print-hero-settings" eager>
        <!-- eager keeps the menu content in the DOM once it was closed, as Vuetify 2 did -->
        <template #activator="{ props }">
            <v-btn
                icon
                theme="dark"
                variant="text"
                class="print-hero-settings__button"
                :aria-label="$t('Panels.PrintHeroPanel.Settings')"
                v-bind="props">
                <v-icon size="small">{{ mdiCog }}</v-icon>
            </v-btn>
        </template>
        <v-list density="compact">
            <v-list-subheader class="print-hero-settings__subheader">
                {{ $t('Panels.PrintHeroPanel.Backdrop') }}
            </v-list-subheader>
            <v-list-item class="minHeight36">
                <v-btn-toggle v-model="backdrop" mandatory density="compact" class="print-hero-settings__backdrop">
                    <v-btn v-for="option in backdropOptions" :key="option.value" size="small" :value="option.value">
                        {{ option.text }}
                    </v-btn>
                </v-btn-toggle>
            </v-list-item>
            <v-list-subheader class="print-hero-settings__subheader mt-2">
                {{ $t('Panels.PrintHeroPanel.Numbers') }}
            </v-list-subheader>
            <v-list-item v-for="metric in metricOptions" :key="metric.value" class="minHeight36">
                <v-checkbox
                    class="mt-0"
                    hide-details
                    :model-value="metric.visible"
                    :label="metric.text"
                    @update:model-value="setMetric(metric.value, $event)" />
            </v-list-item>
            <v-divider class="my-2" />
            <v-list-item class="minHeight36">
                <v-checkbox
                    v-model="showTimeline"
                    class="mt-0"
                    hide-details
                    :label="$t('Panels.PrintHeroPanel.ShowTimeline')" />
            </v-list-item>
            <v-list-item class="minHeight36">
                <v-checkbox
                    v-model="simplifyStatusPanel"
                    class="mt-0"
                    hide-details
                    :label="$t('Panels.PrintHeroPanel.SimplifyStatusPanel')" />
            </v-list-item>
        </v-list>
    </v-menu>
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { mdiCog } from '@mdi/js'
import { capitalize } from '@/plugins/helpers'
import {
    printHeroBackdrops,
    printHeroMetrics,
    resolvePrintHeroSettings,
    togglePrintHeroMetric,
    type PrintHeroBackdrop,
    type PrintHeroMetric,
    type PrintHeroSettings as Settings,
} from '@/plugins/printHero'

@Component
class PrintHeroSettings extends mixins(BaseMixin) {
    mdiCog = mdiCog

    get settings(): Settings {
        return resolvePrintHeroSettings(this.$store.state.gui.view.printHero)
    }

    get backdrop(): PrintHeroBackdrop {
        return this.settings.backdrop
    }

    set backdrop(newVal: PrintHeroBackdrop) {
        this.$store.dispatch('gui/saveSetting', { name: 'view.printHero.backdrop', value: newVal })
    }

    get showTimeline(): boolean {
        return this.settings.showTimeline
    }

    set showTimeline(newVal: boolean) {
        this.$store.dispatch('gui/saveSetting', { name: 'view.printHero.showTimeline', value: newVal })
    }

    get simplifyStatusPanel(): boolean {
        return this.settings.simplifyStatusPanel
    }

    set simplifyStatusPanel(newVal: boolean) {
        this.$store.dispatch('gui/saveSetting', { name: 'view.printHero.simplifyStatusPanel', value: newVal })
    }

    get backdropOptions(): { value: PrintHeroBackdrop; text: string }[] {
        return printHeroBackdrops.map((value) => ({
            value,
            text: this.$t(`Panels.PrintHeroPanel.Backdrop${capitalize(value)}`).toString(),
        }))
    }

    get metricOptions(): { value: PrintHeroMetric; text: string; visible: boolean }[] {
        return printHeroMetrics.map((value) => ({
            value,
            text: this.$t(`Panels.PrintHeroPanel.Metrics.${capitalize(value)}`).toString(),
            visible: this.settings.metrics.includes(value),
        }))
    }

    setMetric(metric: PrintHeroMetric, visible: boolean | null): void {
        this.$store.dispatch('gui/saveSetting', {
            name: 'view.printHero.metrics',
            value: togglePrintHeroMetric(this.settings.metrics, metric, visible === true),
        })
    }
}
export default toNative(PrintHeroSettings)
</script>

<style scoped>
.print-hero-settings__button {
    background: rgba(0, 0, 0, 0.35);
    backdrop-filter: blur(6px);
}

.print-hero-settings__subheader {
    height: 28px;
}
</style>
