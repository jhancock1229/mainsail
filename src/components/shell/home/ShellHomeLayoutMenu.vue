<template>
    <v-menu location="bottom end" :max-height="420">
        <template #activator="{ props }">
            <button type="button" class="shell-home-menu" v-bind="props">
                <span class="text-truncate">{{ label }}</span>
                <v-icon size="small">{{ mdiChevronDown }}</v-icon>
            </button>
        </template>
        <v-list density="compact" class="shell-home-menu__list">
            <v-list-subheader>{{ $t('Shell.Home.Layouts') }}</v-list-subheader>
            <v-list-item
                v-for="layout in homeLayouts"
                :key="layout.id"
                class="shell-home-menu__layout"
                :aria-current="layout.active ? 'true' : 'false'"
                @click="switchHomeLayout(layout.id)">
                <template #prepend>
                    <span class="shell-home-menu__check">
                        <v-icon v-if="layout.active" size="small">{{ mdiCheck }}</v-icon>
                    </span>
                </template>
                <v-list-item-title>{{ layout.name }}</v-list-item-title>
            </v-list-item>
            <v-divider class="my-1" />
            <v-list-item class="shell-home-menu__edit" @click="editHome">
                <template #prepend>
                    <span class="shell-home-menu__check" />
                </template>
                <v-list-item-title>{{ $t('Shell.Home.Edit') }}</v-list-item-title>
            </v-list-item>
            <v-list-item class="shell-home-menu__manage" @click="goTo('settings', 'home')">
                <template #prepend>
                    <span class="shell-home-menu__check" />
                </template>
                <v-list-item-title>{{ $t('Shell.Home.Manage') }}</v-list-item-title>
            </v-list-item>
        </v-list>
    </v-menu>
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import { mdiCheck, mdiChevronDown } from '@mdi/js'
import ShellHomeLayoutsMixin from '@/components/mixins/shellHomeLayouts'

@Component
class ShellHomeLayoutMenu extends mixins(ShellHomeLayoutsMixin) {
    mdiCheck = mdiCheck
    mdiChevronDown = mdiChevronDown

    get label(): string {
        return this.homeLayouts.length > 1 ? this.activeHomeLayoutName : this.$t('Shell.Home.Customize').toString()
    }
}
export default toNative(ShellHomeLayoutMenu)
</script>

<style scoped>
.shell-home-menu {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 220px;
    min-width: 0;
    padding: 6px 0;
    border: 0;
    background: none;
    color: var(--shell-muted);
    font: 500 14px var(--shell-font);
    cursor: pointer;
}

@supports not (inset: 0) {
    .shell-home-menu > * + * {
        margin-left: 4px;
    }
}

.shell-home-menu:hover,
.shell-home-menu[aria-expanded='true'] {
    color: var(--shell-text);
}

.shell-home-menu:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
}

.shell-home-menu .v-icon {
    color: inherit;
}

/* keeps the layout names, Edit and Manage aligned whether or not a row shows the check mark */
.shell-home-menu__check {
    display: inline-flex;
    width: 20px;
    margin-right: 8px;
}
</style>
