<template>
    <div class="flex-grow-1 afc-unit-lane d-flex flex-column" :class="laneStatusClass">
        <afc-panel-unit-lane-header :name="name" />
        <template v-if="laneReady">
            <afc-panel-unit-lane-body :name="name" />
            <afc-panel-unit-lane-actions :name="name" />
        </template>
        <afc-panel-unit-lane-empty v-else :name="name" />
    </div>
</template>
<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import AfcMixin from '@/components/mixins/afc'

@Component
class AfcPanelUnitLane extends mixins(BaseMixin, AfcMixin) {
    @Prop({ type: String, required: true }) readonly name!: string

    get lane() {
        return this.getAfcLaneObject(this.name)
    }

    get laneActive() {
        const activeLaneName = this.afcCurrentLane?.name ?? ''

        return this.name === activeLaneName
    }

    get laneStatusClass() {
        return {
            'bg-grey-darken-3': this.$vuetify.theme.global.current.dark,
            'bg-grey-lighten-2': !this.$vuetify.theme.global.current.dark,
            'border-error': this.laneActive && this.afcErrorState,
            'border-success': this.laneActive && !this.afcErrorState,
        }
    }

    get laneReady() {
        return this.lane.load && this.lane.prep
    }
}
export default toNative(AfcPanelUnitLane)
</script>

<style scoped>
.afc-unit-lane {
    border-radius: 8px;
    box-sizing: border-box !important;
    border-width: 1px;
    border-style: solid;
    flex-basis: 0;
}

.v-application .border-error {
    border-color: rgb(var(--v-theme-error)) !important;
}

.v-application .border-success {
    border-color: rgb(var(--v-theme-primary)) !important;
}
</style>
