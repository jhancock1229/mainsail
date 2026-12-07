<template>
    <v-menu :close-on-content-click="false" :title="$t('Panels.AfcPanel.Settings')" location="left">
        <template #activator="{ props }">
            <v-btn icon rounded="0" v-bind="props">
                <v-icon size="small">{{ mdiCog }}</v-icon>
            </v-btn>
        </template>
        <v-list>
            <v-list-item class="minHeight36">
                <v-checkbox
                    v-model="showFilamentName"
                    class="mt-0"
                    hide-details
                    :label="$t('Panels.AfcPanel.ShowFilamentName')" />
            </v-list-item>
            <v-list-item class="minHeight36">
                <v-checkbox
                    v-model="showLaneInfinite"
                    class="mt-0"
                    hide-details
                    :label="$t('Panels.AfcPanel.ShowLaneInfinite')" />
            </v-list-item>
            <v-list-item class="minHeight36">
                <v-checkbox
                    v-model="showUnitIcons"
                    class="mt-0"
                    hide-details
                    :label="$t('Panels.AfcPanel.ShowUnitIcons')" />
            </v-list-item>
            <v-list-item class="minHeight36">
                <v-checkbox
                    v-model="showTd1Color"
                    class="mt-0"
                    hide-details
                    :label="$t('Panels.AfcPanel.ShowTd1Color')" />
            </v-list-item>
            <v-divider />
            <afc-panel-settings-extruder v-for="extruder in afcExtruders" :key="extruder" :name="extruder" />
            <afc-panel-settings-unit v-for="unit in afcUnits" :key="unit" :name="unit" />
        </v-list>
    </v-menu>
</template>
<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import AfcMixin from '@/components/mixins/afc'
import { mdiCog } from '@mdi/js'

@Component
class AfcPanelSettings extends mixins(BaseMixin, AfcMixin) {
    mdiCog = mdiCog

    get showFilamentName(): boolean {
        return this.$store.state.gui.view.afc?.showFilamentName ?? true
    }

    set showFilamentName(value: boolean) {
        this.$store.dispatch('gui/saveSetting', { name: 'view.afc.showFilamentName', value })
    }

    get showLaneInfinite(): boolean {
        return this.$store.state.gui.view.afc?.showLaneInfinite ?? true
    }

    set showLaneInfinite(value: boolean) {
        this.$store.dispatch('gui/saveSetting', { name: 'view.afc.showLaneInfinite', value })
    }

    get showUnitIcons(): boolean {
        return this.$store.state.gui.view.afc?.showUnitIcons ?? true
    }

    set showUnitIcons(value: boolean) {
        this.$store.dispatch('gui/saveSetting', { name: 'view.afc.showUnitIcons', value })
    }

    get showTd1Color(): boolean {
        return this.$store.state.gui.view.afc?.showTd1Color ?? true
    }

    set showTd1Color(value: boolean) {
        this.$store.dispatch('gui/saveSetting', { name: 'view.afc.showTd1Color', value })
    }
}
export default toNative(AfcPanelSettings)
</script>
