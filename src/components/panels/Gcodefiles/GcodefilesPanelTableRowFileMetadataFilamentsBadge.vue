<template>
    <v-tooltip location="top">
        <template #activator="{ props }">
            <div class="d-flex flex-column align-center mx-1" v-bind="props">
                <v-chip :color="filament.color" size="x-small" :style="chipStyle" class="chip">{{ weight }}</v-chip>
                <small class="type mt-1">{{ filament.type }}</small>
            </div>
        </template>
        <span>{{ filament.name }}</span>
    </v-tooltip>
</template>
<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { FileStateGcodefileFilament } from '@/store/files/types'
import { filamentTextColor, filamentWeightFormat } from '@/plugins/helpers'

@Component
class GcodefilesPanelTableRowFileMetadataFilaments extends mixins(BaseMixin) {
    @Prop({ type: Object, required: true }) readonly filament!: FileStateGcodefileFilament

    get weight() {
        return filamentWeightFormat(this.filament.weight ?? 0)
    }

    get fontColor() {
        return filamentTextColor(this.filament.color)
    }

    get chipStyle() {
        return {
            color: this.fontColor,
        }
    }
}
export default toNative(GcodefilesPanelTableRowFileMetadataFilaments)
</script>

<style scoped>
.chip {
    font-size: 0.7rem;
    cursor: pointer;
}

.type {
    line-height: 1;
}
</style>
