<template>
    <v-card class="mx-auto fill-height" max-width="300" rounded="0">
        <v-list class="fill-height" density="compact">
            <v-list-item v-if="column < 2">
                <v-row>
                    <v-col class="col-auto pr-0 pl-8">
                        <v-icon>{{ mdiInformation }}</v-icon>
                    </v-col>
                    <v-col class="pr-0 text-truncate">
                        {{ $t('Panels.StatusPanel.Headline') }}
                    </v-col>
                    <v-col class="col-auto pl-0">
                        <v-icon color="grey lighten-1">{{ mdiLock }}</v-icon>
                    </v-col>
                </v-row>
            </v-list-item>
            <draggable
                v-model="layout"
                handle=".handle"
                class="v-list-item-group fill-height"
                ghost-class="ghost"
                :group="groupname"
                :force-fallback="true">
                <transition-group>
                    <settings-dashboard-sortable-item
                        v-for="element in layout"
                        :key="`item-${element.name}`"
                        :name="element.name"
                        :visible="element.visible"
                        @change-visible="changeVisible" />
                </transition-group>
            </draggable>
        </v-list>
    </v-card>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import draggable from 'vuedraggable'
import { mdiInformation, mdiLock } from '@mdi/js'
import DashboardLayoutsMixin from '@/components/mixins/dashboardLayouts'
import SettingsDashboardSortableItem from '@/components/settings/Dashboard/SortableItem.vue'
import { GuiStateLayoutoption } from '@/store/gui/types'
import { DashboardLayoutState } from '@/plugins/dashboardLayoutState'

@Component({
    components: { SettingsDashboardSortableItem, draggable },
})
class SettingsDashboardSortable extends mixins(DashboardLayoutsMixin) {
    /**
     * Icons
     */
    mdiInformation = mdiInformation
    mdiLock = mdiLock

    @Prop({ type: String, required: true }) declare readonly viewportName: string
    @Prop({ type: Number, required: false, default: 1 }) declare readonly column: number
    @Prop({ type: String, required: false, default: 'idle' }) declare readonly layoutState: DashboardLayoutState

    get groupname() {
        return `${this.viewportName}Viewport`
    }

    get layout(): GuiStateLayoutoption[] {
        return this.$store.getters['gui/getPanels'](
            this.viewportName,
            this.column,
            false,
            this.layoutState
        ) as GuiStateLayoutoption[]
    }

    set layout(newVal: Array<GuiStateLayoutoption | undefined>) {
        this.saveLayout(newVal.filter((element) => element !== undefined))
    }

    saveLayout(value: GuiStateLayoutoption[]): void {
        this.editDashboardLayout('saveStateLayout', {
            layoutState: this.layoutState,
            viewport: this.viewportName,
            column: this.column,
            value,
        })
    }

    changeVisible(name: string, newVal: boolean) {
        const index = this.layout.findIndex((element) => element.name === name)
        if (index === -1) return

        const newLayout = [...this.layout]
        newLayout[index] = { ...newLayout[index], visible: newVal }
        this.saveLayout(newLayout)
    }
}
export default toNative(SettingsDashboardSortable)
</script>

<style scoped>
/deep/ .ghost {
    opacity: 0.5;
    background: #c8ebfb;
}

.v-list-item-group > span {
    display: block;
    height: 100%;
}
</style>
