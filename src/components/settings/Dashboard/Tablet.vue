<template>
    <v-card flat>
        <v-card-text>
            <v-row>
                <v-col v-for="column in columnNumbers" :key="column" :class="columnClass">
                    <settings-dashboard-sortable viewport-name="tablet" :column="column" :layout-state="layoutState" />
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
class SettingsDashboardTabTablet extends mixins(DashboardLayoutsMixin) {
    @Prop({ type: String, required: false, default: 'idle' }) declare readonly layoutState: DashboardLayoutState

    get columnNumbers(): number[] {
        return this.getSettingsColumnNumbers('tablet')
    }

    get columnClass(): string {
        return this.getSettingsColumnClass('tablet')
    }

    resetLayout() {
        this.editDashboardLayout('resetStateLayout', { layoutState: this.layoutState, viewport: 'tablet' })
    }
}
export default toNative(SettingsDashboardTabTablet)
</script>

<style scoped></style>
