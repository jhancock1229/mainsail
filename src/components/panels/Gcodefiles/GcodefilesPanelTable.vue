<template>
    <v-data-table-server
        v-model="selectedFiles"
        v-model:page="page"
        :items="pageFiles"
        :items-length="sortedFiles.length"
        class="files-table"
        :headers="tableHeaders"
        :sort-by="tableSortBy"
        :items-per-page="countPerPage"
        :items-per-page-text="$t('Files.Files')"
        :items-per-page-options="itemsPerPageOptions"
        item-value="filename"
        return-object
        :value-comparator="sameFile"
        show-select
        @update:sort-by="updateSortBy"
        @update:items-per-page="countPerPage = $event">
        <!-- a server table: the panel filters, sorts (directories first) and pages the files itself, see sortedFiles -->
        <template #no-data>
            <div class="text-center">{{ $t('Files.Empty') }}</div>
        </template>

        <template v-if="currentPath !== ''" #body.prepend>
            <gcodefiles-panel-table-row-back />
        </template>

        <template #item="{ index, item, internalItem, isSelected, toggleSelect }">
            <gcodefiles-panel-table-row-file
                v-if="!item.isDirectory"
                :key="`${index} ${item.filename}`"
                :item="item"
                :is-selected="isSelected(internalItem)"
                :toggle-select="(event: MouseEvent) => toggleSelect(internalItem, index, event)" />
            <gcodefiles-panel-table-row-directory
                v-else
                :key="`${index} ${item.filename}`"
                :item="item"
                :is-selected="isSelected(internalItem)"
                :toggle-select="(event: MouseEvent) => toggleSelect(internalItem, index, event)" />
        </template>
    </v-data-table-server>
</template>
<script lang="ts">
import { Component, Watch, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { sortFiles } from '@/plugins/helpers'
import { FileStateGcodefile } from '@/store/files/types'
import GcodefilesMixin from '@/components/mixins/gcodefiles'
import GcodefilesPanelTableRowBack from '@/components/panels/Gcodefiles/GcodefilesPanelTableRowBack.vue'
import GcodefilesPanelTableRowDirectory from '@/components/panels/Gcodefiles/GcodefilesPanelTableRowDirectory.vue'
import GcodefilesPanelTableRowFile from '@/components/panels/Gcodefiles/GcodefilesPanelTableRowFile.vue'

type SortItem = { key: string; order?: boolean | 'asc' | 'desc' }

@Component({
    components: {
        GcodefilesPanelTableRowBack,
        GcodefilesPanelTableRowDirectory,
        GcodefilesPanelTableRowFile,
    },
})
class GcodefilesPanelTable extends mixins(BaseMixin, GcodefilesMixin) {
    page = 1

    get sortBy() {
        return this.$store.state.gui.view.gcodefiles.sortBy ?? 'modified'
    }

    set sortBy(newVal) {
        if (newVal === undefined) newVal = 'modified'

        this.$store.dispatch('gui/saveSetting', { name: 'view.gcodefiles.sortBy', value: newVal })
    }

    get sortDesc() {
        return this.$store.state.gui.view.gcodefiles.sortDesc ?? true
    }

    set sortDesc(newVal) {
        if (newVal === undefined) newVal = false

        this.$store.dispatch('gui/saveSetting', { name: 'view.gcodefiles.sortDesc', value: newVal })
    }

    get countPerPage() {
        return this.$store.state.gui.view.gcodefiles.countPerPage ?? 10
    }

    set countPerPage(newVal) {
        this.$store.dispatch('gui/saveSetting', { name: 'view.gcodefiles.countPerPage', value: newVal })
    }

    get itemsPerPageOptions() {
        return [
            ...[10, 25, 50, 100].map((value) => ({ value, title: value.toString() })),
            { value: -1, title: this.$t('Files.AllFiles') },
        ]
    }

    get tableHeaders() {
        return this.filteredHeaders.map((header) => ({
            // the thumbnail column has no value; a data table column needs a key
            key: header.value || 'thumbnail',
            title: header.text,
            sortable: header.sortable ?? true,
            headerProps: { class: header.class },
        }))
    }

    get tableSortBy() {
        if (!this.sortBy) return []

        return [{ key: this.sortBy, order: this.sortDesc ? ('desc' as const) : ('asc' as const) }]
    }

    // the search matches a file when one of the visible text columns contains every word (Vuetify 2 custom-filter)
    get filteredFiles(): FileStateGcodefile[] {
        const search = this.search?.trim()
        if (!search) return this.files

        const keys = this.filteredHeaders.map((header) => header.value).filter((key) => key !== '')

        return this.files.filter((file: FileStateGcodefile) =>
            keys.some((key) => this.advancedSearch(file[key], search))
        )
    }

    get sortedFiles(): FileStateGcodefile[] {
        return sortFiles([...this.filteredFiles], [this.sortBy], [this.sortDesc]) as FileStateGcodefile[]
    }

    get pageCount() {
        if (this.countPerPage <= 0) return 1

        return Math.max(1, Math.ceil(this.sortedFiles.length / this.countPerPage))
    }

    get pageFiles(): FileStateGcodefile[] {
        if (this.countPerPage <= 0) return this.sortedFiles

        const start = (this.page - 1) * this.countPerPage

        return this.sortedFiles.slice(start, start + this.countPerPage)
    }

    @Watch('search')
    searchChanged() {
        this.page = 1
    }

    @Watch('currentPath')
    currentPathChanged() {
        this.page = 1
    }

    @Watch('pageCount')
    pageCountChanged(newVal: number) {
        if (this.page > newVal) this.page = newVal
    }

    @Watch('pageFiles', { immediate: true })
    pageFilesChanged(newVal: FileStateGcodefile[]) {
        this.refreshMetadata(newVal)
    }

    updateSortBy(sortBy: SortItem[]) {
        this.sortBy = sortBy[0]?.key
        this.sortDesc = sortBy[0]?.order === 'desc'
    }

    sameFile(a: FileStateGcodefile | null, b: FileStateGcodefile | null) {
        return a?.filename === b?.filename
    }

    advancedSearch(value: unknown, search: string) {
        if (typeof value !== 'string') return false

        const haystack = value.toLowerCase()
        const searchSplits = search.toLowerCase().split(' ')

        return searchSplits.every((searchWord) => haystack.includes(searchWord))
    }

    refreshMetadata(data: FileStateGcodefile[]) {
        const items = data.filter((file) => !file.isDirectory && !file.metadataRequested && !file.metadataPulled)
        if (!items.length) return

        this.$store.dispatch(
            'files/requestMetadata',
            items.map((file: FileStateGcodefile) => ({
                filename: 'gcodes' + this.currentPath + '/' + file.filename,
            }))
        )
    }
}
export default toNative(GcodefilesPanelTable)
</script>

<style scoped>
.files-table :deep(.v-data-table-header__sort-icon) {
    margin-left: 7px;
}

.files-table :deep(.file-list-cursor:hover) {
    cursor: pointer;
}

.files-table :deep(thead th:first-child) {
    padding-right: 0;
}
</style>
