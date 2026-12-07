<template>
    <div>
        <template v-if="!boolFormEdit">
            <v-card-text>
                <h3 class="text-h5 mb-3">{{ $t('Settings.MacrosTab.Macrogroups') }}</h3>
                <template v-if="groups.length">
                    <div v-for="(group, index) in groups" :key="index">
                        <v-divider v-if="index" class="my-2" />
                        <settings-row
                            :title="group.name !== '' ? group.name : '<' + $t('Settings.MacrosTab.UnknownGroup') + '>'"
                            :sub-title="
                                $t(
                                    'Settings.MacrosTab.CountMacros',
                                    { count: 'macros' in group ? group.macros.length : 0 },
                                    'macros' in group ? group.macros.length : 0
                                )
                            "
                            :dynamic-slot-width="true">
                            <v-btn size="small" variant="outlined" class="ml-3" @click="editMacrogroup(group)">
                                <v-icon start size="small">{{ mdiPencil }}</v-icon>
                                {{ $t('Settings.Edit') }}
                            </v-btn>
                            <v-btn
                                size="small"
                                variant="outlined"
                                class="ml-3 minwidth-0 px-2"
                                color="error"
                                @click="deleteMacrogroup(group.id)">
                                <v-icon size="small">{{ mdiDelete }}</v-icon>
                            </v-btn>
                        </settings-row>
                    </div>
                </template>
                <template v-else>
                    <v-row>
                        <v-col>
                            <p class="mb-0 text-center font-italic">{{ $t('Settings.MacrosTab.NoGroups') }}</p>
                        </v-col>
                    </v-row>
                </template>
            </v-card-text>
            <v-card-actions class="d-flex justify-end">
                <v-btn variant="text" color="primary" @click="addGroup">{{ $t('Settings.MacrosTab.AddGroup') }}</v-btn>
            </v-card-actions>
        </template>
        <template v-else-if="boolFormEdit && editGroup">
            <v-card-text>
                <h3 class="text-h5 mb-3">{{ $t('Settings.MacrosTab.EditGroup') }}</h3>
                <settings-row :title="$t('Settings.MacrosTab.Name')">
                    <v-text-field
                        v-model="editGroup.name"
                        hide-details="auto"
                        :rules="[rules.required, rules.groupUnique]"
                        density="compact"
                        variant="outlined"
                        @update:model-value="updateGroupOptionName" />
                </settings-row>
                <v-divider class="my-2" />
                <settings-row :title="$t('Settings.MacrosTab.Color')">
                    <v-select
                        v-model="editGroup.color"
                        :items="groupColors"
                        item-title="text"
                        variant="outlined"
                        density="compact"
                        hide-details
                        :menu-props="{ attach: true }"
                        @update:model-value="updateGroupOptionColor" />
                </settings-row>
                <template v-if="editGroup?.color === 'custom'">
                    <v-divider class="my-2" />
                    <settings-row :title="$t('Settings.MacrosTab.CustomColor')">
                        <v-menu location="bottom left" :close-on-content-click="false">
                            <template #activator="{ props }">
                                <v-btn
                                    v-bind="props"
                                    :color="editGroup.colorCustom"
                                    class="minwidth-0 px-5"
                                    size="small" />
                            </template>
                            <settings-color-picker
                                :color="editGroup.colorCustom"
                                @change="updateGroupOptionColorCustom" />
                        </v-menu>
                    </settings-row>
                </template>
                <v-divider class="my-2" />
                <settings-row :title="$t('Settings.MacrosTab.Status')">
                    <v-tooltip location="top">
                        <template #activator="{ props }">
                            <v-btn
                                size="small"
                                variant="outlined"
                                v-bind="props"
                                class="ml-3 minwidth-0 px-2"
                                :color="editGroup?.showInStandby ? '' : 'secondary'"
                                @click="updateGroupOptionShowInStandby(!editGroup?.showInStandby)">
                                <v-icon size="small">{{ mdiSleep }}</v-icon>
                            </v-btn>
                        </template>
                        <span>{{ $t('Settings.MacrosTab.ShowInStateStandby') }}</span>
                    </v-tooltip>
                    <v-tooltip location="top">
                        <template #activator="{ props }">
                            <v-btn
                                size="small"
                                variant="outlined"
                                v-bind="props"
                                class="ml-3 minwidth-0 px-2"
                                :color="editGroup?.showInPause ? '' : 'secondary'"
                                @click="updateGroupOptionShowInPause(!editGroup?.showInPause)">
                                <v-icon size="small">{{ mdiPause }}</v-icon>
                            </v-btn>
                        </template>
                        <span>{{ $t('Settings.MacrosTab.ShowInStatePaused') }}</span>
                    </v-tooltip>
                    <v-tooltip location="top">
                        <template #activator="{ props }">
                            <v-btn
                                size="small"
                                variant="outlined"
                                v-bind="props"
                                class="ml-3 minwidth-0 px-2"
                                :color="editGroup?.showInPrinting ? '' : 'secondary'"
                                @click="updateGroupOptionShowInPrinting(!editGroup?.showInPrinting)">
                                <v-icon size="small">{{ mdiPrinter3dNozzle }}</v-icon>
                            </v-btn>
                        </template>
                        <span>{{ $t('Settings.MacrosTab.ShowInStatePrinting') }}</span>
                    </v-tooltip>
                </settings-row>
                <v-divider class="my-2" />
                <h3 class="text-h5 mt-6 mb-3">{{ $t('Settings.MacrosTab.GroupMacros') }}</h3>
                <template v-if="editGroup?.macros && editGroup?.macros?.length">
                    <draggable
                        v-model="editGroupMacros"
                        item-key="name"
                        handle=".handle"
                        ghost-class="ghost"
                        group="macros"
                        :force-fallback="true"
                        @change="updateMacroOrder">
                        <template #item="{ element: macro, index }">
                            <v-row class="my-2 mx-0" :style="draggableBgStyle">
                                <v-col cols="auto" class="pr-0 d-flex py-2">
                                    <v-icon class="handle">{{ mdiDragVertical }}</v-icon>
                                </v-col>
                                <v-col class="py-2">
                                    <settings-row
                                        :key="'groupMacro_macro_' + index"
                                        :title="macro.name"
                                        :sub-title="getMacroDescription(macro.name)"
                                        :dynamic-slot-width="true">
                                        <template v-if="existsMacro(macro.name)">
                                            <v-tooltip location="top">
                                                <template #activator="{ props }">
                                                    <v-btn
                                                        size="small"
                                                        variant="outlined"
                                                        v-bind="props"
                                                        class="ml-3 minwidth-0 px-2"
                                                        :color="macro.color"
                                                        @click="changeColorMacroFromGroup(macro)">
                                                        <v-icon size="small" start>{{ mdiPalette }}</v-icon>
                                                        {{ macro.color }}
                                                    </v-btn>
                                                </template>
                                                <span>{{ $t('Settings.MacrosTab.ChangeMacroColor') }}</span>
                                            </v-tooltip>
                                            <v-tooltip location="top">
                                                <template #activator="{ props }">
                                                    <v-btn
                                                        size="small"
                                                        variant="outlined"
                                                        v-bind="props"
                                                        class="ml-3 minwidth-0 px-2"
                                                        :color="macro.showInStandby ? '' : 'secondary'"
                                                        @click="
                                                            updateMacroFromGroup(
                                                                macro,
                                                                'showInStandby',
                                                                !macro.showInStandby
                                                            )
                                                        ">
                                                        <v-icon size="small">{{ mdiSleep }}</v-icon>
                                                    </v-btn>
                                                </template>
                                                <span>{{ $t('Settings.MacrosTab.ShowInStateStandby') }}</span>
                                            </v-tooltip>
                                            <v-tooltip location="top">
                                                <template #activator="{ props }">
                                                    <v-btn
                                                        size="small"
                                                        variant="outlined"
                                                        v-bind="props"
                                                        class="ml-3 minwidth-0 px-2"
                                                        :color="macro.showInPause ? '' : 'secondary'"
                                                        @click="
                                                            updateMacroFromGroup(
                                                                macro,
                                                                'showInPause',
                                                                !macro.showInPause
                                                            )
                                                        ">
                                                        <v-icon size="small">{{ mdiPause }}</v-icon>
                                                    </v-btn>
                                                </template>
                                                <span>{{ $t('Settings.MacrosTab.ShowInStatePaused') }}</span>
                                            </v-tooltip>
                                            <v-tooltip location="top">
                                                <template #activator="{ props }">
                                                    <v-btn
                                                        size="small"
                                                        variant="outlined"
                                                        v-bind="props"
                                                        class="ml-3 minwidth-0 px-2"
                                                        :color="macro.showInPrinting ? '' : 'secondary'"
                                                        @click="
                                                            updateMacroFromGroup(
                                                                macro,
                                                                'showInPrinting',
                                                                !macro.showInPrinting
                                                            )
                                                        ">
                                                        <v-icon size="small">{{ mdiPrinter3dNozzle }}</v-icon>
                                                    </v-btn>
                                                </template>
                                                <span>{{ $t('Settings.MacrosTab.ShowInStatePrinting') }}</span>
                                            </v-tooltip>
                                        </template>
                                        <v-tooltip location="top">
                                            <template #activator="{ props }">
                                                <v-btn
                                                    size="small"
                                                    variant="outlined"
                                                    v-bind="props"
                                                    class="ml-3 minwidth-0 px-2"
                                                    color="error"
                                                    @click="removeMacroFromGroup(macro)">
                                                    <v-icon size="small">{{ mdiDelete }}</v-icon>
                                                </v-btn>
                                            </template>
                                            <span>{{ $t('Settings.MacrosTab.DeleteMacroFromGroup') }}</span>
                                        </v-tooltip>
                                    </settings-row>
                                </v-col>
                            </v-row>
                        </template>
                    </draggable>
                </template>
                <template v-else>
                    <v-row>
                        <v-col>
                            <p class="mb-0 text-center font-italic">{{ $t('Settings.MacrosTab.NoMacrosInGroup') }}</p>
                        </v-col>
                    </v-row>
                </template>
                <v-row class="mt-6 mb-3 flex-column flex-md-row">
                    <v-col class="py-0 align-content-center mb-3 mb-md-0">
                        <h3 class="text-h5">{{ $t('Settings.MacrosTab.AvailableMacros') }}</h3>
                    </v-col>
                    <v-col class="py-0">
                        <v-text-field
                            v-model="searchMacros"
                            :append-inner-icon="mdiMagnify"
                            :label="$t('Settings.MacrosTab.Search')"
                            single-line
                            variant="outlined"
                            clearable
                            hide-details
                            density="compact" />
                    </v-col>
                </v-row>
                <template v-if="availableMacros.length">
                    <template v-for="(macro, index) in availableMacros" :key="'availableMacro_macro_' + index">
                        <v-divider v-if="index" :key="'availableMacro_deliver_' + index" class="my-2"></v-divider>
                        <settings-row :title="macro.name" :sub-title="macro.description" :dynamic-slot-width="true">
                            <v-btn size="small" variant="outlined" class="ml-3" @click="addMacroToGroup(macro)">
                                <v-icon start size="small">{{ mdiPlus }}</v-icon>
                                {{ $t('Settings.MacrosTab.Add') }}
                            </v-btn>
                        </settings-row>
                    </template>
                </template>
                <template v-else>
                    <v-row>
                        <v-col>
                            <p class="mb-0 text-center font-italic">{{ $t('Settings.MacrosTab.NoAvailableMacros') }}</p>
                        </v-col>
                    </v-row>
                </template>
            </v-card-text>
            <v-card-actions class="d-flex justify-end">
                <v-btn variant="text" @click="cancelEditMacrogroup">{{ $t('Buttons.Close') }}</v-btn>
            </v-card-actions>
        </template>
    </div>
</template>

<script lang="ts">
import { Component, Watch, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '../mixins/base'
import ThemeMixin from '@/components/mixins/theme'
import draggable from 'vuedraggable'
import SettingsRow from '@/components/settings/SettingsRow.vue'
import SettingsColorPicker from '@/components/settings/SettingsColorPicker.vue'
import { Debounce } from '@/plugins/debounce'
import { PrinterStateMacro } from '@/store/printer/types'
import { GuiMacrosStateMacrogroup, GuiMacrosStateMacrogroupMacro } from '@/store/gui/macros/types'
import {
    mdiDelete,
    mdiSleep,
    mdiPause,
    mdiPrinter3dNozzle,
    mdiPlus,
    mdiDragVertical,
    mdiPalette,
    mdiPencil,
    mdiMagnify,
} from '@mdi/js'
import { clearColorObject } from '@/plugins/helpers'
import { MAX_NAMED_LAYOUTS } from '@/plugins/dashboardNamedLayouts'
import type { LayoutSaveResult } from '@/store/gui/layoutSync'
import { DraggableChangeEvent } from '@/types/vuedraggable'

@Component({
    emits: ['update:showGeneral', 'scrollToTop'],
    components: { SettingsRow, SettingsColorPicker, draggable },
})
class SettingsMacrosTabExpert extends mixins(BaseMixin, ThemeMixin) {
    /**
     * Icons
     */
    mdiPencil = mdiPencil
    mdiDelete = mdiDelete
    mdiSleep = mdiSleep
    mdiPause = mdiPause
    mdiPrinter3dNozzle = mdiPrinter3dNozzle
    mdiPlus = mdiPlus
    mdiDragVertical = mdiDragVertical
    mdiPalette = mdiPalette
    mdiMagnify = mdiMagnify

    get rules() {
        return {
            required: (value: string) => value !== '' || 'required',
            groupUnique: (value: string) => !this.existsGroupName(value) || 'Name already exists',
        }
    }

    boolFormEdit = false
    private editGroupId: string | null = ''
    searchMacros: string | null = null

    get groupColors() {
        return [
            {
                text: this.$t('Settings.MacrosTab.Primary'),
                value: 'primary',
            },
            {
                text: this.$t('Settings.MacrosTab.Secondary'),
                value: 'secondary',
            },
            {
                text: this.$t('Settings.MacrosTab.Success'),
                value: 'success',
            },
            {
                text: this.$t('Settings.MacrosTab.Warning'),
                value: 'warning',
            },
            {
                text: this.$t('Settings.MacrosTab.Error'),
                value: 'error',
            },
            {
                text: this.$t('Settings.MacrosTab.Custom'),
                value: 'custom',
            },
        ]
    }

    get macroColors() {
        const colors = [...this.groupColors]
        const indexCustom = colors.findIndex((color) => color.value === 'custom')
        if (indexCustom !== -1) colors.splice(indexCustom, 1)

        colors.push({
            text: this.$t('Settings.MacrosTab.Group'),
            value: 'group',
        })

        return colors
    }

    get allMacros() {
        const search = (this.searchMacros ?? '').toLowerCase()
        const macros = this.$store.getters['printer/getMacros'] ?? []

        return macros.filter((macro: PrinterStateMacro) => {
            return macro.name.toLowerCase().includes(search) || macro.description?.toLowerCase().includes(search)
        })
    }

    get availableMacros() {
        return this.allMacros.filter((m: GuiMacrosStateMacrogroupMacro) => !this.editGroupUsedMacros.includes(m.name))
    }

    get groups() {
        return this.$store.getters['gui/macros/getAllMacrogroups'] ?? []
    }

    get editGroupUsedMacros() {
        return this.editGroup?.macros?.map((m: GuiMacrosStateMacrogroupMacro) => m.name) ?? []
    }

    get editGroup(): GuiMacrosStateMacrogroup | null {
        return this.$store.getters['gui/macros/getMacrogroup'](this.editGroupId)
    }

    get editGroupMacros() {
        const macros = this.editGroup?.macros ?? []
        macros.sort((a: GuiMacrosStateMacrogroupMacro, b: GuiMacrosStateMacrogroupMacro) => a.pos - b.pos)

        return macros
    }

    set editGroupMacros(newVal) {}

    existsGroupName(name: string) {
        return (
            this.groups.findIndex(
                (group: GuiMacrosStateMacrogroup) => group.name === name && group.id != this.editGroupId
            ) >= 0
        )
    }

    updateShowGeneral(newVal: boolean) {
        this.$emit('update:showGeneral', newVal)
    }

    async addGroup() {
        const values = {
            name: '',
            color: 'primary',
            colorCustom: '#fff',
            showInStandby: true,
            showInPause: true,
            showInPrinting: true,
        }
        this.editGroupId = await this.$store.dispatch('gui/macros/groupStore', { values })

        this.boolFormEdit = true
    }

    editMacrogroup(group: GuiMacrosStateMacrogroup) {
        this.boolFormEdit = true
        this.editGroupId = group.id
    }

    async deleteMacrogroup(id: string) {
        const result: LayoutSaveResult = await this.$store.dispatch('gui/macros/groupDelete', id)
        this.notifyLayoutResult(result, MAX_NAMED_LAYOUTS)
    }

    addMacroToGroup(macro: PrinterStateMacro) {
        this.$store.dispatch('gui/macros/addMacroToMacrogroup', {
            id: this.editGroupId,
            macro: macro.name,
        })
    }

    updateMacroFromGroup(
        macro: GuiMacrosStateMacrogroupMacro,
        option: string,
        value: boolean | string | number,
        skipUpload: boolean = false
    ) {
        this.$store.dispatch('gui/macros/updateMacroFromMacrogroup', {
            id: this.editGroupId,
            macro: macro.name,
            option: option,
            value: value,
            skipUpload,
        })
    }

    updateMacroOrder(output: DraggableChangeEvent<GuiMacrosStateMacrogroupMacro>) {
        if (!output.moved) return

        const oldIndex = output.moved.oldIndex
        const newIndex = output.moved.newIndex

        const sortedMacros = [...this.editGroupMacros]
        const positions = sortedMacros.map((macro) => macro.pos)

        const [movedMacro] = sortedMacros.splice(oldIndex, 1)
        sortedMacros.splice(newIndex, 0, movedMacro)

        sortedMacros.forEach((macro, index) => {
            if (macro.pos === positions[index]) return

            this.updateMacroFromGroup(macro, 'pos', positions[index], true)
        })

        this.$store.dispatch('gui/macros/groupUpload', this.editGroupId)
    }

    changeColorMacroFromGroup(macro: GuiMacrosStateMacrogroupMacro) {
        let index = this.macroColors.findIndex((color) => color.value === macro.color) + 1
        const maxIndex = this.macroColors.length - 1

        if (index > maxIndex) index = 0
        const newColor = this.macroColors[index].value

        this.updateMacroFromGroup(macro, 'color', newColor)
    }

    removeMacroFromGroup(macro: GuiMacrosStateMacrogroupMacro) {
        this.$store.dispatch('gui/macros/removeMacroFromMacrogroup', {
            id: this.editGroupId,
            macro: macro.name,
        })
    }

    existsMacro(macroname: string) {
        return (
            this.allMacros.findIndex((m: PrinterStateMacro) => m.name.toLowerCase() === macroname.toLowerCase()) !== -1
        )
    }

    getMacroDescription(macroname: string) {
        const macro = this.allMacros.find((m: PrinterStateMacro) => m.name.toLowerCase() === macroname.toLowerCase())
        if (!macro) return this.$t('Settings.MacrosTab.DeletedMacro')

        return macro?.description ?? null
    }

    updateMacrogroupOption(option: string, newVal: boolean | string) {
        const values: Record<string, boolean | string> = {}
        values[option] = newVal

        this.$store.dispatch('gui/macros/groupUpdate', {
            id: this.editGroupId,
            values,
        })
    }

    @Debounce(250)
    updateGroupOptionName(newVal: string) {
        this.updateMacrogroupOption('name', newVal)
    }

    updateGroupOptionColor(newVal: string) {
        this.updateMacrogroupOption('color', newVal)
    }

    @Debounce(250)
    updateGroupOptionColorCustom(newVal: string) {
        this.updateMacrogroupOption('colorCustom', clearColorObject(newVal))
    }

    updateGroupOptionShowInStandby(newVal: boolean) {
        this.updateMacrogroupOption('showInStandby', newVal)
    }

    updateGroupOptionShowInPause(newVal: boolean) {
        this.updateMacrogroupOption('showInPause', newVal)
    }

    updateGroupOptionShowInPrinting(newVal: boolean) {
        this.updateMacrogroupOption('showInPrinting', newVal)
    }

    @Watch('boolFormEdit')
    updatedBoolFormEdit(newVal: boolean) {
        this.updateShowGeneral(!newVal)
    }

    cancelEditMacrogroup() {
        this.boolFormEdit = false
        this.$emit('scrollToTop')
    }
}
export default toNative(SettingsMacrosTabExpert)
</script>
