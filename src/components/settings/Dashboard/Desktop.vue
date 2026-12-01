<template>
    <v-card flat>
        <v-card-text>
            <v-row>
                <v-col v-for="column in columnNumbers" :key="column" :class="columnClass">
                    <settings-dashboard-sortable viewport-name="desktop" :column="column" :layout-state="layoutState" />
                </v-col>
            </v-row>
            <v-row>
                <v-col class="text-center">
                    <v-btn color="error" @click="resetLayout">{{ $t('Settings.DashboardTab.ResetLayout') }}</v-btn>
                </v-col>
            </v-row>
        </v-card-text>
    </v-card>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import DashboardLayoutsMixin from '@/components/mixins/dashboardLayouts'
import SettingsDashboardSortable from '@/components/settings/Dashboard/Sortable.vue'
import { DashboardLayoutState } from '@/plugins/dashboardLayoutState'

@Component({
    components: {
        SettingsDashboardSortable,
    },
})
class SettingsDashboardTabDesktop extends mixins(DashboardLayoutsMixin) {
    @Prop({ type: String, required: false, default: 'idle' }) declare readonly layoutState: DashboardLayoutState

    get columnNumbers(): number[] {
        return this.getSettingsColumnNumbers('desktop')
    }

    get columnClass(): string {
        return this.getSettingsColumnClass('desktop')
    }

    resetLayout() {
        this.editDashboardLayout('resetStateLayout', { layoutState: this.layoutState, viewport: 'desktop' })
    }
}
export default toNative(SettingsDashboardTabDesktop)
</script>

<style scoped></style>
