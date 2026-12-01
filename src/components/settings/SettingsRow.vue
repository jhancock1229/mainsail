<template>
    <v-row :dense="dense">
        <v-col v-bind="firstColSizes" :class="firstColClasses">
            <v-row class="d-flex flex-row">
                <v-col v-if="loading" cols="auto" class="d-flex justify-center align-center pr-0">
                    <v-progress-circular indeterminate color="primary" :size="24" />
                </v-col>
                <v-col v-else-if="icon" cols="auto" class="d-flex justify-center align-center pr-0">
                    <v-icon>{{ icon }}</v-icon>
                </v-col>
                <v-col class="d-flex justify-center flex-column">
                    <span class="settings-row-title">{{ title }}</span>
                    <span v-if="subTitle" class="settings-row-subtitle">{{ subTitle }}</span>
                </v-col>
            </v-row>
        </v-col>
        <v-col v-bind="secondColSizes" :class="secondColClasses">
            <slot />
        </v-col>
    </v-row>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '../mixins/base'
import { TranslateResult } from 'vue-i18n'

interface ColSizes {
    cols?: number | 'auto'
    md?: number
}

@Component
class SettingsRow extends mixins(BaseMixin) {
    @Prop({ required: false, default: false }) readonly loading!: boolean
    @Prop({ required: false, default: '' }) readonly icon!: string
    @Prop({ required: true }) readonly title!: string | TranslateResult
    @Prop({ required: false }) readonly subTitle!: string | TranslateResult
    @Prop({ required: false, default: false }) readonly dynamicSlotWidth!: boolean
    @Prop({ required: false, default: false }) readonly mobileSecondRow!: boolean
    @Prop({ default: false }) readonly dense!: boolean

    // Vuetify 3 renders the grid classes itself (v-col-6, v-col-md-6), so the column widths are props
    get firstColSizes(): ColSizes {
        if (this.dynamicSlotWidth) return {}
        if (this.mobileSecondRow) return { cols: 12, md: 6 }

        return { cols: 6 }
    }

    get secondColSizes(): ColSizes {
        if (this.dynamicSlotWidth) return { cols: 'auto' }
        if (this.mobileSecondRow) return { cols: 12, md: 6 }

        return { cols: 6 }
    }

    get firstColClasses() {
        const dense = this.dense ? ' py-1' : ''

        return 'd-flex justify-center' + dense
    }

    get secondColClasses() {
        const dense = this.dense ? ' py-1' : ' settings-row-slot'
        const mobileSecondRow = !this.dynamicSlotWidth && this.mobileSecondRow ? ' pt-0 pt-md-3' : ''

        return 'd-flex justify-end align-center' + mobileSecondRow + dense
    }
}
export default toNative(SettingsRow)
</script>

<style scoped>
.settings-row-title {
    display: block;
    width: 100%;
    font-weight: bold;
}

.settings-row-subtitle {
    display: block;
    font-size: 0.8em;
    line-height: 1.3;
    margin-top: 3px;
}

.settings-row-slot {
    min-height: 64px;
}
</style>
