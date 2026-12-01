<template>
    <v-bottom-sheet
        :model-value="modelValue"
        max-width="560"
        content-class="kiosk-more-sheet"
        eager
        @update:model-value="$emit('update:modelValue', $event)">
        <v-sheet class="kiosk-more-sheet__content">
            <overlay-scrollbars class="kiosk-more-sheet__scroll">
                <v-list class="py-2">
                    <v-list-item
                        v-for="page in kioskMorePages"
                        :key="page.name"
                        :to="page.path"
                        class="kiosk-more-sheet__item"
                        :data-page="page.name"
                        @click="close">
                        <template #prepend>
                            <v-icon>{{ page.icon }}</v-icon>
                        </template>
                        <v-list-item-title>{{ page.title }}</v-list-item-title>
                    </v-list-item>
                    <v-divider v-if="kioskMorePages.length" class="my-2" />
                    <v-list-item class="kiosk-more-sheet__item kiosk-more-sheet__theme" @click="toggleTheme">
                        <template #prepend>
                            <v-icon>
                                {{ $vuetify.theme.global.current.dark ? mdiWeatherSunny : mdiWeatherNight }}
                            </v-icon>
                        </template>
                        <v-list-item-title>{{ themeLabel }}</v-list-item-title>
                    </v-list-item>
                    <v-list-item
                        v-if="settingsRule !== 'block'"
                        class="kiosk-more-sheet__item kiosk-more-sheet__settings"
                        @click="openSettings">
                        <template #prepend>
                            <v-icon>{{ mdiCogs }}</v-icon>
                        </template>
                        <v-list-item-title>{{ $t('Settings.InterfaceSettings') }}</v-list-item-title>
                        <template v-if="settingsRule === 'pin'" #append>
                            <v-icon size="small">{{ mdiLockOutline }}</v-icon>
                        </template>
                    </v-list-item>
                    <v-list-item class="kiosk-more-sheet__item kiosk-more-sheet__exit" @click="exit">
                        <template #prepend>
                            <v-icon>{{ mdiExitToApp }}</v-icon>
                        </template>

                        <v-list-item-title>{{ $t('Kiosk.Exit') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ $t('Kiosk.ExitDescription') }}</v-list-item-subtitle>

                        <template v-if="kioskHasPin" #append>
                            <v-icon size="small">{{ mdiLockOutline }}</v-icon>
                        </template>
                    </v-list-item>
                </v-list>
            </overlay-scrollbars>
        </v-sheet>
    </v-bottom-sheet>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import { mdiCogs, mdiExitToApp, mdiLockOutline, mdiWeatherNight, mdiWeatherSunny } from '@mdi/js'
import KioskNavigationMixin from '@/components/mixins/kioskNavigation'
import { effectiveActionRule, KioskActionRule } from '@/plugins/kiosk'
import { systemPrefersDarkQuery, toggledThemeMode } from '@/plugins/themeMode'
import { EventBus } from '@/plugins/eventBus'
import { OPEN_SETTINGS_TAB } from '@/plugins/commandPaletteBus'

@Component({ emits: ['update:modelValue'] })
class KioskMoreSheet extends mixins(KioskNavigationMixin) {
    @Prop({ type: Boolean, required: true, default: false }) readonly modelValue!: boolean

    mdiCogs = mdiCogs
    mdiExitToApp = mdiExitToApp
    mdiLockOutline = mdiLockOutline
    mdiWeatherNight = mdiWeatherNight
    mdiWeatherSunny = mdiWeatherSunny

    get settingsRule(): KioskActionRule {
        return effectiveActionRule('settings', this.kioskSettings)
    }

    get themeLabel(): string {
        return this.$vuetify.theme.global.current.dark
            ? this.$t('App.TopBar.SwitchToLightMode').toString()
            : this.$t('App.TopBar.SwitchToDarkMode').toString()
    }

    close(): void {
        this.$emit('update:modelValue', false)
    }

    toggleTheme(): void {
        const systemPrefersDark = window.matchMedia?.(systemPrefersDarkQuery).matches ?? true
        const mode = toggledThemeMode(this.$store.state.gui.uiSettings.mode, systemPrefersDark)

        this.$store.dispatch('gui/saveSetting', { name: 'uiSettings.mode', value: mode })
    }

    async openSettings(): Promise<void> {
        this.close()
        if (await this.kioskAuthorize('settings')) EventBus.emit(OPEN_SETTINGS_TAB, 'kiosk')
    }

    async exit(): Promise<void> {
        this.close()
        await this.leaveKiosk()
    }
}
export default toNative(KioskMoreSheet)
</script>

<style scoped>
.kiosk-more-sheet__content {
    border-radius: 16px 16px 0 0;
    padding-bottom: env(safe-area-inset-bottom);
}

.kiosk-more-sheet__scroll {
    max-height: calc(var(--app-height) - 96px);
}

.kiosk-more-sheet__item {
    min-height: 56px;
}
</style>
