<template>
    <v-treeview
        activatable
        density="compact"
        :activated="activated"
        :opened="opened"
        item-value="line"
        item-title="name"
        :items="items"
        class="w-100"
        @update:activated="activeChanges"
        @update:opened="openedChanged">
        <template #title="{ item }">
            <div
                class="cursor-pointer _structure-sidebar-item"
                :class="item.type == 'item' ? '_structure-sidebar-key' : '_structure-sidebar-section'"
                @click="itemClicked">
                {{ item.name }}
            </div>
        </template>
        <template v-if="docsLinks" #append="{ item }">
            <v-btn
                v-if="item.type == 'section'"
                icon
                size="small"
                variant="plain"
                color="grey-darken-2"
                :href="klipperConfigReference + '#' + item.name.split(' ')[0]"
                target="_blank">
                <v-icon size="small" class="mr-1">{{ mdiHelpCircle }}</v-icon>
            </v-btn>
        </template>
    </v-treeview>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { mdiHelpCircle } from '@mdi/js'
import { ConfigFileSection } from '@/store/files/types'

/**
 * The file structure sidebar of the editor. It is a component of its own so that the editor re-rendering on every
 * keystroke does not re-render the tree: it updates only when its props change.
 */
@Component({ emits: ['select-line', 'update:opened'] })
class EditorFileStructure extends mixins(BaseMixin) {
    mdiHelpCircle = mdiHelpCircle

    // set by a click on an item: an activation without a click (from the cursor position) must not move the cursor
    itemClick = false

    @Prop({ type: Array, required: true }) declare readonly items: ConfigFileSection[]
    @Prop({ type: Array, required: true }) declare readonly activated: number[]
    @Prop({ type: Array, required: true }) declare readonly opened: number[]
    @Prop({ type: Boolean, default: false }) declare readonly docsLinks: boolean

    // Relies on event bubbling to flip the flag before treeview active change is handled
    itemClicked() {
        this.itemClick = true
    }

    activeChanges(activated: unknown) {
        if (!this.itemClick) return

        this.itemClick = false

        const activeItems = (activated ?? []) as number[]
        if (!activeItems.length) return

        this.$emit('select-line', activeItems[0])
    }

    openedChanged(opened: unknown) {
        this.$emit('update:opened', (opened ?? []) as number[])
    }
}
export default toNative(EditorFileStructure)
</script>

<style scoped>
._structure-sidebar-item {
    text-overflow: ellipsis;
    overflow: hidden;
    white-space: nowrap;
}

._structure-sidebar-section {
    color: #4ec9b0;
}

._structure-sidebar-key {
    color: #569cd6;
}

html.theme--light ._structure-sidebar-section {
    color: #267f99;
}

html.theme--light ._structure-sidebar-key {
    color: #0000ff;
}
</style>
