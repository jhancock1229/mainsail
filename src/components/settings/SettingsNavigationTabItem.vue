<template>
    <v-row class="my-2 mx-0" :style="draggableBgStyle">
        <v-col class="col-auto pr-0 d-flex py-2">
            <v-icon class="handle">{{ mdiDragVertical }}</v-icon>
        </v-col>
        <v-col class="py-2">
            <settings-row :title="title" :sub-title="subtitle" :dynamic-slot-width="true">
                <v-icon :color="checkboxColor" @click="changeVisibility" v-html="checkboxIcon" />
            </settings-row>
        </v-col>
    </v-row>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import NavigationMixin, { NaviPoint } from '@/components/mixins/navigation'
import ThemeMixin from '@/components/mixins/theme'
import SettingsRow from '@/components/settings/SettingsRow.vue'
import draggable from 'vuedraggable'
import { mdiDragVertical, mdiCheckboxMarked, mdiCheckboxBlankOutline } from '@mdi/js'

@Component({
    components: { SettingsRow, draggable },
})
class SettingsNavigationTab extends mixins(NavigationMixin, BaseMixin, ThemeMixin) {
    mdiDragVertical = mdiDragVertical

    @Prop({ type: Object, required: true }) naviPoint!: NaviPoint

    get title() {
        return this.naviPoint.title
    }

    get subtitle() {
        if (this.naviPoint.type === 'link') return `URL: ${this.naviPoint.href ?? 'Unknown'}`

        return undefined
    }

    get checkboxColor() {
        if (this.naviPoint.visible) return 'primary'

        return 'grey lighten-1'
    }

    get checkboxIcon() {
        if (this.naviPoint.visible) return mdiCheckboxMarked

        return mdiCheckboxBlankOutline
    }

    changeVisibility() {
        this.$store.dispatch('gui/navigation/changeVisibility', this.naviPoint)
    }
}
export default toNative(SettingsNavigationTab)
</script>
