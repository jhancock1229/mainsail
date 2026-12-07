<template>
    <v-row>
        <v-col cols="4" class="d-flex align-center pr-0">
            <v-list v-if="fileNeedsTool" class="max-width-100">
                <v-list-item class="pr-0">
                    <div class="text-overline">{{ $t('Panels.MmuPanel.TtgMapDialog.SlicerExpects') }}</div>
                    <v-divider />
                    <div class="mb-2 mt-2">
                        <span class="tool-swatch mr-1" :style="'background-color: ' + fileFilamentColor" />
                        {{ toolName }}
                    </div>
                    <v-list-item-title class="wrap-tool-name">{{ fileFilamentName }}</v-list-item-title>
                    <v-list-item-subtitle>{{ fileFilamentDetails }}</v-list-item-subtitle>
                    <v-alert
                        v-if="selectedGateWarnings.length > 0"
                        color="warning"
                        density="compact"
                        variant="tonal"
                        class="mt-2 max-width-100">
                        <p class="mb-2">{{ $t('Panels.MmuPanel.TtgMapDialog.Mismatch') }}</p>
                        <ul class="mb-0">
                            <li v-for="(warning, index) in selectedGateWarnings" :key="index">{{ warning }}</li>
                        </ul>
                    </v-alert>
                </v-list-item>
            </v-list>
            <div v-else class="text-body-2 text-medium-emphasis">{{ toolRowText }}</div>
        </v-col>
        <v-col cols="1" class="d-flex justify-center align-center">
            <span class="triangle" />
        </v-col>
        <v-col cols="7" class="pa-0 minwidth-0">
            <v-data-table
                :headers="gateTableHeaders"
                :items="gateItems"
                item-value="index"
                :sort-by="[{ key: 'index', order: 'asc' }]"
                class="drop-down-table"
                :items-per-page="-1"
                hide-default-footer>
                <template #no-data>
                    <div class="text-center">
                        {{ $t('Panels.MmuPanel.TtgMapDialog.NoGateData') }}
                    </div>
                </template>

                <template #item="{ item }">
                    <mmu-edit-ttg-map-dialog-details-row
                        :key="item.index"
                        :ref="`ttg-map-row-${item.index}`"
                        :gate="item.index"
                        :selected-gate="selectedGate"
                        @select-gate="selectGate(item.index)"
                        @select-endless-spool-group="selectEndlessSpoolGroup(item.index)" />
                </template>
            </v-data-table>
        </v-col>
    </v-row>
</template>

<script lang="ts">
import { Component, Prop, Watch, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import MmuMixin, { GATE_UNKNOWN, TOOL_GATE_BYPASS } from '@/components/mixins/mmu'
import { FileStateGcodefile } from '@/store/files/types'
import type { ComponentPublicInstance as Vue } from 'vue'
import { colorsMatch, convertStringToArray, getFileFilamentColors } from '@/plugins/helpers'

@Component
class MmuEditTtgMapDialogDetails extends mixins(BaseMixin, MmuMixin) {
    @Prop({ required: true }) readonly tool!: number
    @Prop({ default: null }) readonly file!: FileStateGcodefile | null

    get toolName() {
        if (this.tool === TOOL_GATE_BYPASS) return this.$t('Panels.MmuPanel.TtgMapDialog.Bypass')

        return `T${this.tool}`
    }

    get toolRowText() {
        if (this.file && this.fileFilamentWeight === 0)
            return this.$t('Panels.MmuPanel.TtgMapDialog.ToolNotUsed', { tool: this.toolName })

        return this.$t('Panels.MmuPanel.TtgMapDialog.NoSlicerInfo', { tool: this.toolName })
    }

    get fileNeedsTool() {
        return this.file && this.fileFilamentWeight > 0
    }

    get fileFilamentColor() {
        if (!this.file) return ''
        const colors = getFileFilamentColors(this.file)

        return this.formColorString(colors[this.tool] ?? '')
    }

    get fileFilamentName() {
        const names = convertStringToArray(this.file?.filament_name ?? '')

        return names[this.tool]?.trim() ?? 'Unknown'
    }

    get fileFilamentTemp() {
        const temps = this.file?.filament_temps ?? []

        return temps[this.tool] ?? 0
    }

    get fileFilamentType() {
        const types = convertStringToArray(this.file?.filament_type ?? '')

        return types[this.tool]?.trim() ?? 'Unknown'
    }

    get fileFilamentWeight() {
        const weights = this.file?.filament_weights ?? []

        return weights[this.tool] ?? 0
    }

    get fileFilamentDetails() {
        const details = [this.fileFilamentType]
        if (this.fileFilamentTemp) {
            details.push(this.fileFilamentTemp + '°C')
        }

        return details.join(' | ')
    }

    get gateItems() {
        const gates = []
        for (let i = 0; i < (this.mmu?.num_gates ?? 0); i++) {
            gates.push({ index: i })
        }

        return gates
    }

    get gateTableHeaders() {
        if (this.tool < 0) return []

        return [
            {
                title: this.$t('Panels.MmuPanel.TtgMapDialog.Gate'),
                align: 'center' as const,
                key: 'index',
                sortable: false,
            },
            {
                title: '',
                align: 'center' as const,
                key: 'spool',
                sortable: false,
            },
            {
                title: this.$t('Panels.MmuPanel.TtgMapDialog.FilamentInfo'),
                align: 'start' as const,
                key: 'info',
                sortable: false,
            },
            {
                title: this.$t('Panels.MmuPanel.TtgMapDialog.EndlessSpool'),
                align: 'end' as const,
                key: 'endless',
                sortable: false,
            },
        ]
    }

    get selectedGate() {
        return this.ttgMap[this.tool] ?? null
    }

    get selectedGateMaterial() {
        return this.mmu?.gate_material?.[this.selectedGate] ?? null
    }

    get selectedGateTemperature() {
        return this.mmu?.gate_temperature?.[this.selectedGate] ?? null
    }

    get selectedGateColor() {
        return this.mmu?.gate_color?.[this.selectedGate] ?? null
    }

    get selectedGateWarnings() {
        const warnings = []

        if (this.selectedGateMaterial !== this.fileFilamentType) {
            warnings.push(this.$t('Panels.MmuPanel.TtgMapDialog.Material'))
        }

        if (this.selectedGateTemperature !== this.fileFilamentTemp) {
            warnings.push(this.$t('Panels.MmuPanel.TtgMapDialog.Temperature'))
        }

        const selectedGateColorString = this.formColorString(this.selectedGateColor)
        if (this.selectedGateColor === null || !colorsMatch(selectedGateColorString, this.fileFilamentColor, 10)) {
            warnings.push(this.$t('Panels.MmuPanel.TtgMapDialog.Color'))
        }

        return warnings
    }

    selectGate(gate: number) {
        this.doSend(`MMU_REMAP_TTG TOOL=${this.tool} GATE=${gate} QUIET=1`)
    }

    selectEndlessSpoolGroup(gate: number) {
        if (gate === GATE_UNKNOWN) return

        // copy the array to change one value
        const groups = [...this.endlessSpoolGroups]
        // get the current group of the selected gate
        const selectedGroup = groups[this.selectedGate]
        // toggle the group of the clicked gate
        groups[gate] = groups[gate] === selectedGroup ? gate : selectedGroup

        this.doSend(`MMU_ENDLESS_SPOOL GROUPS="${groups.join(',')}" QUIET=1`)
    }

    mounted() {
        this.scrollToSelectedGate()
    }

    @Watch('tool')
    onToolChanged() {
        this.scrollToSelectedGate()
    }

    scrollToSelectedGate() {
        this.$nextTick(() => {
            const element = (this.$refs[`ttg-map-row-${this.selectedGate}`] as Vue)?.$el as HTMLTableRowElement
            element?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
        })
    }
}
export default toNative(MmuEditTtgMapDialogDetails)
</script>

<style scoped>
.max-width-100 {
    max-width: 100%;
}

.tool-swatch {
    display: inline-block;
    width: 15px;
    height: 15px;
    border-radius: 50%;
    border: 1px solid lightgray;
    vertical-align: middle;
}

.triangle {
    width: 0;
    height: 0;
    border-style: solid;
    border-width: 40px 0 40px 15px;
    border-color: transparent transparent transparent #595959;
}

.drop-down-table :deep(.v-table__wrapper) {
    height: 300px;
    overflow-y: auto;
}

.drop-down-table :deep(.v-table__wrapper table) {
    table-layout: fixed;
    width: 100%;
}

.drop-down-table :deep(table th:nth-child(1)),
.drop-down-table :deep(table th:nth-child(4)) {
    width: 64px;
}

.drop-down-table :deep(table th:nth-child(2)) {
    width: 36px;
}
</style>
