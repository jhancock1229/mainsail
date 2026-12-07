<template>
    <v-col class="pl-6">
        <template v-if="selectAll">
            <v-checkbox
                v-model="selectAllModel"
                :label="$t('Settings.GeneralTab.Everything')"
                hide-details
                class="mt-0"
                :indeterminate="selectAllIndeterminate"
                @update:model-value="$emit('update:selectedCheckboxes', selectedCheckboxes)"></v-checkbox>
            <v-divider class="my-2" />
        </template>
        <template v-for="option in options" :key="option.value">
            <v-checkbox
                v-model="selectedCheckboxes"
                :label="option.label"
                hide-details
                class="mt-0"
                :value="option.value"
                @update:model-value="$emit('update:selectedCheckboxes', selectedCheckboxes)"></v-checkbox>
        </template>
    </v-col>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '../mixins/base'
import { TranslateResult } from 'vue-i18n'

@Component({ emits: ['update:selectedCheckboxes'] })
class CheckboxList extends mixins(BaseMixin) {
    @Prop({ required: true })
    declare readonly options: { label: string | TranslateResult; value: string }[]

    @Prop({ type: Boolean, required: false, default: false })
    declare readonly selectAll: boolean

    selectedCheckboxes: (string | TranslateResult)[] = []
    selectAllIndeterminate: boolean = false
    get selectAllModel(): boolean {
        return this.getSelectAll()
    }

    set selectAllModel(value: boolean) {
        this.setSelectAll(value)
    }

    getSelectAll(): boolean {
        this.selectAllIndeterminate = false
        if (0 < this.selectedCheckboxes.length && this.selectedCheckboxes.length < this.options.length) {
            this.selectAllIndeterminate = true
            return false
        }

        return this.selectedCheckboxes.length == this.options.length
    }

    setSelectAll(state: boolean) {
        if (state) {
            this.selectedCheckboxes = this.options.map((o) => o.value)
            return
        }

        this.selectedCheckboxes = []
    }
}
export default toNative(CheckboxList)
</script>
