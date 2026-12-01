<template>
    <named-layout-list
        :layouts="dashboardLayouts"
        :can-add="canAddDashboardLayout"
        :title="$t('Dashboard.Layouts.Layouts')"
        :description="$t('Dashboard.Layouts.Description')"
        @switch="switchDashboardLayout"
        @rename="renameDashboardLayout"
        @create="createDashboardLayout"
        @delete="deleteDashboardLayout"
        @export="exportLayout"
        @import="importDashboardLayout" />
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import DashboardLayoutsMixin from '@/components/mixins/dashboardLayouts'
import NamedLayoutList from '@/components/layouts/NamedLayoutList.vue'

@Component({
    components: { NamedLayoutList },
})
class SettingsDashboardLayouts extends mixins(DashboardLayoutsMixin) {
    exportLayout(id: string): void {
        const layout = this.dashboardLayouts.find((entry) => entry.id === id)
        if (layout) this.exportDashboardLayout(layout)
    }
}
export default toNative(SettingsDashboardLayouts)
</script>
