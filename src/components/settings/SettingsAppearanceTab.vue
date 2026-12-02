<template>
    <div class="appearance-tab" :class="{ 'appearance-tab--shell': isShell }">
        <v-card flat>
            <v-card-text>
                <div class="d-flex align-center mb-1">
                    <span class="text-subtitle-1 font-weight-medium">
                        {{ $t('Settings.AppearanceTab.PresetsTitle') }}
                    </span>
                    <v-spacer />
                    <v-chip size="small" variant="outlined" class="appearance-current-theme">
                        {{ currentThemeName }}
                    </v-chip>
                </div>
                <p class="text-body-2 text-medium-emphasis mb-3">
                    {{ $t('Settings.AppearanceTab.PresetsDescription') }}
                </p>
                <div class="appearance-presets">
                    <theme-preset-card
                        v-for="preset in presetCards"
                        :key="preset.id"
                        :preset-id="preset.id"
                        :name="preset.name"
                        :description="preset.description"
                        :accent="preset.accent"
                        :font-family="preset.fontFamily"
                        :active="preset.id === activePreset"
                        @select="applyPreset">
                        <theme-shell-preview v-if="isShell" :preset="preset.preset" />
                        <theme-classic-preview v-else :preset="preset.preset" :accent="preset.accent" />
                    </theme-preset-card>
                </div>

                <div class="text-subtitle-1 font-weight-medium mt-5">
                    {{ $t('Settings.AppearanceTab.CustomizeTitle') }}
                </div>
                <p class="text-body-2 text-medium-emphasis mb-1">
                    {{ $t('Settings.AppearanceTab.CustomizeDescription') }}
                </p>

                <div class="appearance-tokens">
                    <div class="appearance-token">
                        <settings-row
                            :title="$t('Settings.AppearanceTab.Accent')"
                            :sub-title="$t('Settings.AppearanceTab.AccentDescription')"
                            :dynamic-slot-width="true">
                            <v-btn
                                v-if="!isDefault('accent')"
                                size="small"
                                variant="text"
                                class="minwidth-0 appearance-reset"
                                data-token="accent"
                                :aria-label="$t('Settings.AppearanceTab.ResetToken')"
                                @click="resetToken('accent')">
                                <v-icon size="small">{{ mdiRestart }}</v-icon>
                            </v-btn>
                            <v-menu location="bottom left" :close-on-content-click="false">
                                <template #activator="{ props }">
                                    <v-btn
                                        v-bind="props"
                                        :color="accentColor"
                                        class="minwidth-0 px-5 appearance-accent"
                                        :aria-label="$t('Settings.AppearanceTab.Accent')"
                                        size="small" />
                                </template>
                                <settings-color-picker
                                    :color="accentColor"
                                    mode="hexa"
                                    class="appearance-accent-picker"
                                    @change="updateAccent" />
                            </v-menu>
                        </settings-row>
                        <v-alert
                            v-if="accentNotes.length"
                            density="compact"
                            variant="tonal"
                            :type="isShell ? 'info' : 'warning'"
                            class="mt-1 mb-2 text-body-2 appearance-contrast-warning">
                            <div v-for="note in accentNotes" :key="note">{{ note }}</div>
                        </v-alert>
                    </div>
                    <div class="appearance-token">
                        <settings-row
                            :title="$t('Settings.AppearanceTab.Radius')"
                            :sub-title="$t('Settings.AppearanceTab.RadiusDescription')">
                            <v-btn
                                v-if="!isDefault('radius')"
                                size="small"
                                variant="text"
                                class="minwidth-0 appearance-reset"
                                data-token="radius"
                                :aria-label="$t('Settings.AppearanceTab.ResetToken')"
                                @click="resetToken('radius')">
                                <v-icon size="small">{{ mdiRestart }}</v-icon>
                            </v-btn>
                            <v-slider
                                :model-value="tokens.radius"
                                hide-details
                                class="appearance-radius"
                                :min="minRadius"
                                :max="maxRadius"
                                :step="1"
                                :label="tokens.radius + 'px'"
                                @update:model-value="
                                    (value: number) => {
                                        previewRadius(value)
                                        radiusCommit.update(value)
                                    }
                                "
                                @start="radiusCommit.start"
                                @end="radiusCommit.end" />
                        </settings-row>
                    </div>
                    <div class="appearance-token">
                        <settings-row
                            :title="$t('Settings.AppearanceTab.Density')"
                            :sub-title="$t('Settings.AppearanceTab.DensityDescription')"
                            :mobile-second-row="true">
                            <v-btn
                                v-if="!isDefault('density')"
                                size="small"
                                variant="text"
                                class="minwidth-0 appearance-reset"
                                data-token="density"
                                :aria-label="$t('Settings.AppearanceTab.ResetToken')"
                                @click="resetToken('density')">
                                <v-icon size="small">{{ mdiRestart }}</v-icon>
                            </v-btn>
                            <v-btn-toggle
                                :model-value="tokens.density"
                                mandatory
                                density="compact"
                                class="appearance-density"
                                @update:model-value="setToken('density', $event)">
                                <v-btn
                                    v-for="option in densityOptions"
                                    :key="option.value"
                                    size="small"
                                    :value="option.value">
                                    {{ option.text }}
                                </v-btn>
                            </v-btn-toggle>
                        </settings-row>
                    </div>
                    <div v-if="isShell" class="appearance-token">
                        <settings-row
                            :title="$t('Settings.AppearanceTab.Tone')"
                            :sub-title="$t('Settings.AppearanceTab.ToneDescription')">
                            <v-btn
                                v-if="!isDefault('tone')"
                                size="small"
                                variant="text"
                                class="minwidth-0 appearance-reset"
                                data-token="tone"
                                :aria-label="$t('Settings.AppearanceTab.ResetToken')"
                                @click="resetToken('tone')">
                                <v-icon size="small">{{ mdiRestart }}</v-icon>
                            </v-btn>
                            <v-select
                                :model-value="tokens.tone"
                                :items="toneOptions"
                                class="mt-0 appearance-tone"
                                hide-details
                                variant="outlined"
                                density="compact"
                                @update:model-value="setToken('tone', $event)">
                                <template #item="{ item, props }">
                                    <v-list-item v-bind="props">
                                        <template #append>
                                            <span class="appearance-swatches appearance-swatches--tone ml-3">
                                                <span :style="{ background: item.raw.color }" />
                                            </span>
                                        </template>
                                    </v-list-item>
                                </template>
                            </v-select>
                        </settings-row>
                    </div>
                    <template v-else>
                        <div class="appearance-token">
                            <settings-row
                                :title="$t('Settings.AppearanceTab.Surface')"
                                :sub-title="$t('Settings.AppearanceTab.SurfaceDescription')">
                                <v-btn
                                    v-if="!isDefault('surface')"
                                    size="small"
                                    variant="text"
                                    class="minwidth-0 appearance-reset"
                                    data-token="surface"
                                    :aria-label="$t('Settings.AppearanceTab.ResetToken')"
                                    @click="resetToken('surface')">
                                    <v-icon size="small">{{ mdiRestart }}</v-icon>
                                </v-btn>
                                <v-select
                                    :model-value="tokens.surface"
                                    :items="surfaceOptions"
                                    class="mt-0 appearance-surface"
                                    hide-details
                                    variant="outlined"
                                    density="compact"
                                    @update:model-value="setToken('surface', $event)" />
                            </settings-row>
                        </div>
                        <div class="appearance-token">
                            <settings-row
                                :title="$t('Settings.AppearanceTab.Tint')"
                                :sub-title="$t('Settings.AppearanceTab.TintDescription')"
                                :mobile-second-row="true">
                                <v-btn
                                    v-if="!isDefault('tint')"
                                    size="small"
                                    variant="text"
                                    class="minwidth-0 appearance-reset"
                                    data-token="tint"
                                    :aria-label="$t('Settings.AppearanceTab.ResetToken')"
                                    @click="resetToken('tint')">
                                    <v-icon size="small">{{ mdiRestart }}</v-icon>
                                </v-btn>
                                <v-btn-toggle
                                    :model-value="tokens.tint"
                                    mandatory
                                    density="compact"
                                    class="appearance-tint"
                                    @update:model-value="setToken('tint', $event)">
                                    <v-btn
                                        v-for="option in tintOptions"
                                        :key="option.value"
                                        size="small"
                                        :value="option.value">
                                        {{ option.text }}
                                    </v-btn>
                                </v-btn-toggle>
                            </settings-row>
                        </div>
                    </template>
                    <div class="appearance-token">
                        <settings-row
                            :title="$t('Settings.AppearanceTab.Font')"
                            :sub-title="$t('Settings.AppearanceTab.FontDescription')">
                            <v-btn
                                v-if="!isDefault('font')"
                                size="small"
                                variant="text"
                                class="minwidth-0 appearance-reset"
                                data-token="font"
                                :aria-label="$t('Settings.AppearanceTab.ResetToken')"
                                @click="resetToken('font')">
                                <v-icon size="small">{{ mdiRestart }}</v-icon>
                            </v-btn>
                            <v-select
                                :model-value="tokens.font"
                                :items="fontOptions"
                                class="mt-0 appearance-font"
                                hide-details
                                variant="outlined"
                                density="compact"
                                @update:model-value="setToken('font', $event)">
                                <template #item="{ item, props }">
                                    <v-list-item v-bind="props">
                                        <template #title>
                                            <span :style="{ fontFamily: item.raw.family }">{{ item.title }}</span>
                                        </template>
                                    </v-list-item>
                                </template>
                            </v-select>
                        </settings-row>
                    </div>
                    <div class="appearance-token">
                        <settings-row
                            :title="$t('Settings.AppearanceTab.ChartPalette')"
                            :sub-title="$t('Settings.AppearanceTab.ChartPaletteDescription')">
                            <v-btn
                                v-if="!isDefault('chartPalette')"
                                size="small"
                                variant="text"
                                class="minwidth-0 appearance-reset"
                                data-token="chartPalette"
                                :aria-label="$t('Settings.AppearanceTab.ResetToken')"
                                @click="resetToken('chartPalette')">
                                <v-icon size="small">{{ mdiRestart }}</v-icon>
                            </v-btn>
                            <div class="appearance-chart">
                                <v-select
                                    :model-value="tokens.chartPalette"
                                    :items="chartPaletteOptions"
                                    class="mt-0 appearance-chart-palette"
                                    hide-details
                                    variant="outlined"
                                    density="compact"
                                    @update:model-value="setToken('chartPalette', $event)">
                                    <template #item="{ item, props }">
                                        <v-list-item v-bind="props">
                                            <template #append>
                                                <span class="appearance-swatches ml-3">
                                                    <span
                                                        v-for="color in item.raw.colors"
                                                        :key="color"
                                                        :style="{ background: color }" />
                                                </span>
                                            </template>
                                        </v-list-item>
                                    </template>
                                </v-select>
                                <div class="appearance-swatches appearance-swatches--current mt-1">
                                    <span
                                        v-for="color in currentChartColors"
                                        :key="color"
                                        :style="{ background: color }" />
                                </div>
                            </div>
                        </settings-row>
                    </div>
                    <div class="appearance-token">
                        <settings-row
                            :title="$t('Settings.AppearanceTab.Share')"
                            :sub-title="$t('Settings.AppearanceTab.ShareDescription')"
                            :mobile-second-row="true">
                            <input
                                ref="importInput"
                                type="file"
                                accept=".json,application/json"
                                class="d-none appearance-import-input"
                                @change="importSelectedFile" />
                            <v-btn size="small" variant="outlined" class="mr-2 appearance-export" @click="exportTheme">
                                <v-icon size="small" start>{{ mdiDownload }}</v-icon>
                                {{ $t('Settings.AppearanceTab.Export') }}
                            </v-btn>
                            <v-btn size="small" variant="outlined" class="appearance-import" @click="openImportDialog">
                                <v-icon size="small" start>{{ mdiUpload }}</v-icon>
                                {{ $t('Settings.AppearanceTab.Import') }}
                            </v-btn>
                        </settings-row>
                        <v-alert
                            v-if="importMessage"
                            density="compact"
                            variant="tonal"
                            closable
                            :type="importFailed ? 'error' : 'success'"
                            class="mt-1 mb-2 text-body-2 appearance-import-message"
                            @update:model-value="importMessage = ''">
                            {{ importMessage }}
                        </v-alert>
                    </div>
                    <div class="appearance-token">
                        <settings-row
                            :title="$t('Settings.AppearanceTab.ResetTheme')"
                            :sub-title="resetDescription"
                            :dynamic-slot-width="true">
                            <v-btn
                                size="small"
                                variant="outlined"
                                color="primary"
                                class="appearance-reset-all"
                                :disabled="activePreset === defaultPresetId"
                                @click="applyPreset(defaultPresetId)">
                                <v-icon size="small" start>{{ mdiRestart }}</v-icon>
                                {{ $t('Settings.AppearanceTab.ResetThemeButton') }}
                            </v-btn>
                        </settings-row>
                    </div>
                </div>
            </v-card-text>
        </v-card>
    </div>
</template>

<script lang="ts">
import { Component, Ref, Inject, mixins, toNative } from 'vue-facing-decorator'
import { Debounce } from '@/plugins/debounce'
import { mdiDownload, mdiRestart, mdiUpload } from '@mdi/js'
import BaseMixin from '@/components/mixins/base'
import ThemeMixin from '@/components/mixins/theme'
import SettingsRow from '@/components/settings/SettingsRow.vue'
import SettingsColorPicker from '@/components/settings/SettingsColorPicker.vue'
import ThemePresetCard from '@/components/settings/Appearance/ThemePresetCard.vue'
import ThemeClassicPreview from '@/components/settings/Appearance/ThemeClassicPreview.vue'
import ThemeShellPreview from '@/components/settings/Appearance/ThemeShellPreview.vue'
import { clearColorObject } from '@/plugins/helpers'
import { SliderCommit } from '@/plugins/sliderCommit'
import { InterfaceShell } from '@/plugins/shellNavigation'
import { defaultPrimaryColor } from '@/store/variables'
import {
    exportThemeFile,
    MAX_THEME_FILE_SIZE,
    parseThemeFile,
    ThemeFileContent,
    ThemeFileError,
} from '@/plugins/themeFile'
import {
    defaultShellStoredTokens,
    isDefaultShellAccent,
    isValidShellToken,
    matchingShellPreset,
    MAX_SHELL_RADIUS,
    MIN_SHELL_RADIUS,
    resolveShellTokens,
    shellAccentColors,
    shellDefaultAccent,
    shellPalette,
    ShellStoredTokens,
    ShellThemePreset,
    shellThemePresets,
    ShellTokens,
    ShellTone,
    shellTones,
} from '@/plugins/shellTheme'
import {
    accentContrast,
    chartPaletteColors,
    defaultStoredThemeTokens,
    isValidThemeToken,
    matchingPreset,
    MAX_THEME_RADIUS,
    MIN_ACCENT_CONTRAST,
    MIN_THEME_RADIUS,
    onAccentContrast,
    resolveThemeTokens,
    ThemeChartPalette,
    themeChartPaletteNames,
    themeDensities,
    ThemeDensity,
    ThemeFont,
    themeFontNames,
    themeFonts,
    ThemePreset,
    themePresets,
    ThemeStoredTokens,
    ThemeSurface,
    themeSurfaces,
    ThemeTint,
    themeTints,
    ThemeTokens,
} from '@/plugins/themeTokens'

const EXPORT_FILENAME = 'mainsail-theme.json'
const SWATCH_COUNT = 6

type EditorTokens = { accent: string } & Partial<ThemeStoredTokens> & Partial<ShellStoredTokens>

interface PresetCard {
    id: string
    name: string
    description: string
    accent: string
    fontFamily: string
    preset: ThemePreset | ShellThemePreset
}

@Component({
    components: { SettingsRow, SettingsColorPicker, ThemePresetCard, ThemeClassicPreview, ThemeShellPreview },
})
class SettingsAppearanceTab extends mixins(BaseMixin, ThemeMixin) {
    @Inject({ from: 'settingsInterface', default: 'classic' }) readonly settingsInterface!: InterfaceShell

    @Ref() readonly importInput!: HTMLInputElement

    mdiDownload = mdiDownload
    mdiRestart = mdiRestart
    mdiUpload = mdiUpload

    importMessage = ''
    importFailed = false
    // created() sets it: not reactive, and one per instance
    declare radiusCommit: SliderCommit

    get isShell(): boolean {
        return this.settingsInterface === 'new'
    }

    get defaultAccent(): string {
        return this.theme?.colorPrimary ?? defaultPrimaryColor
    }

    get dark(): boolean {
        return this.$vuetify.theme.global.current.dark
    }

    get tokensSetting(): string {
        return this.isShell ? 'uiSettings.shellTokens' : 'uiSettings.tokens'
    }

    get presetsKey(): string {
        return this.isShell ? 'ShellPresets' : 'Presets'
    }

    get shellTokens(): ShellTokens {
        return resolveShellTokens(this.$store.state.gui.uiSettings.shellTokens)
    }

    get classicTokens(): ThemeTokens {
        const uiSettings = this.$store.state.gui.uiSettings

        return resolveThemeTokens(uiSettings.primary, uiSettings.tokens, this.defaultAccent)
    }

    get tokens(): EditorTokens {
        return this.isShell ? this.shellTokens : this.classicTokens
    }

    get defaults(): EditorTokens {
        if (this.isShell) return defaultShellStoredTokens()

        return { accent: this.defaultAccent, ...defaultStoredThemeTokens() }
    }

    get accentColor(): string {
        if (!this.isShell || !isDefaultShellAccent(this.tokens.accent)) return this.tokens.accent

        return shellDefaultAccent[this.dark ? 'dark' : 'light'].accent
    }

    get fileContent(): ThemeFileContent {
        if (this.isShell) return { interface: 'new', tokens: this.shellTokens }

        const { accent, ...tokens } = this.classicTokens

        return { interface: 'classic', accent: this.isDefault('accent') ? null : accent, tokens }
    }

    get presets(): (ThemePreset | ShellThemePreset)[] {
        return this.isShell ? shellThemePresets : themePresets
    }

    get defaultPresetId(): string {
        return this.presets[0].id
    }

    get presetCards(): PresetCard[] {
        return this.presets.map((preset) => ({
            id: preset.id,
            name: this.presetName(preset.id),
            description: this.$t(`Settings.AppearanceTab.${this.presetsKey}.${preset.id}.Description`).toString(),
            accent: this.presetAccent(preset),
            fontFamily: themeFonts[preset.tokens.font],
            preset,
        }))
    }

    get activePreset(): string | null {
        if (this.isShell) return matchingShellPreset(this.shellTokens)

        return matchingPreset(this.classicTokens, this.defaultAccent)
    }

    get currentThemeName(): string {
        if (this.activePreset === null) return this.$t('Settings.AppearanceTab.CustomTheme').toString()

        return this.presetName(this.activePreset)
    }

    get resetDescription(): string {
        return this.$t('Settings.AppearanceTab.ResetThemeDescription', {
            name: this.presetName(this.defaultPresetId),
        }).toString()
    }

    get minRadius(): number {
        return this.isShell ? MIN_SHELL_RADIUS : MIN_THEME_RADIUS
    }

    get maxRadius(): number {
        return this.isShell ? MAX_SHELL_RADIUS : MAX_THEME_RADIUS
    }

    get densityOptions(): { text: string; value: ThemeDensity }[] {
        return themeDensities.map((value) => ({ text: this.optionText('Densities', value), value }))
    }

    // the items of a v-select: Vuetify 3 reads the label from `title`
    get surfaceOptions(): { title: string; value: ThemeSurface }[] {
        return themeSurfaces.map((value) => ({ title: this.optionText('Surfaces', value), value }))
    }

    get tintOptions(): { text: string; value: ThemeTint }[] {
        return themeTints.map((value) => ({ text: this.optionText('Tints', value), value }))
    }

    get toneOptions(): { title: string; value: ShellTone; color: string }[] {
        return shellTones.map((value) => ({
            title: this.optionText('Tones', value),
            value,
            color: shellPalette(value, this.dark).bg,
        }))
    }

    get fontOptions(): { title: string; value: ThemeFont; family: string }[] {
        return themeFontNames.map((value) => ({
            title: this.optionText('Fonts', value),
            value,
            family: themeFonts[value],
        }))
    }

    get chartPaletteOptions(): { title: string; value: ThemeChartPalette; colors: string[] }[] {
        return themeChartPaletteNames.map((value) => ({
            title: this.optionText('ChartPalettes', value),
            value,
            colors: this.swatches(value),
        }))
    }

    get currentChartColors(): string[] {
        return this.swatches(this.tokens.chartPalette ?? 'classic')
    }

    get accentNotes(): string[] {
        return this.isShell ? this.shellAccentNotes : this.classicAccentWarnings
    }

    get shellAccentNotes(): string[] {
        const accent = this.tokens.accent
        if (isDefaultShellAccent(accent)) return []

        const shown = shellAccentColors(accent, this.shellTokens.tone, this.dark).accent
        if (shown === accent.toLowerCase()) return []

        const key = this.dark ? 'AccentAdjustedDark' : 'AccentAdjustedLight'

        return [this.$t(`Settings.AppearanceTab.${key}`).toString()]
    }

    get classicAccentWarnings(): string[] {
        const warnings: string[] = []
        const theme = {
            accent: this.tokens.accent,
            surface: this.tokens.surface ?? 'standard',
            tint: this.tokens.tint ?? 'neutral',
        }
        const modes = [
            { dark: true, key: 'ContrastDark' },
            { dark: false, key: 'ContrastLight' },
        ]

        modes.forEach((mode) => {
            const contrast = accentContrast(theme, mode.dark)
            if (contrast.readable) return

            warnings.push(
                this.$t(`Settings.AppearanceTab.${mode.key}`, { ratio: contrast.ratio.toFixed(1) }).toString()
            )
        })

        const textContrast = onAccentContrast(this.tokens.accent)
        if (textContrast < MIN_ACCENT_CONTRAST)
            warnings.push(
                this.$t('Settings.AppearanceTab.ContrastOnAccent', { ratio: textContrast.toFixed(1) }).toString()
            )

        return warnings
    }

    created() {
        this.radiusCommit = new SliderCommit((value) => this.saveRadius(value))
    }

    beforeUnmount() {
        this.radiusCommit.cancel()
    }

    presetAccent(preset: ThemePreset | ShellThemePreset): string {
        if ('accent' in preset) return preset.accent ?? this.defaultAccent

        return shellAccentColors(preset.tokens.accent, preset.tokens.tone, this.dark).accent
    }

    presetName(id: string): string {
        return this.$t(`Settings.AppearanceTab.${this.presetsKey}.${id}.Name`).toString()
    }

    optionText(group: string, value: string): string {
        return this.$t(`Settings.AppearanceTab.${group}.${value}`).toString()
    }

    swatches(palette: ThemeChartPalette): string[] {
        const colors = chartPaletteColors(palette, this.dark)

        return [...new Set([colors.series[0], colors.bed, colors.chamber, ...colors.series.slice(1)])].slice(
            0,
            SWATCH_COUNT
        )
    }

    isDefault(name: keyof EditorTokens): boolean {
        return String(this.tokens[name]).toLowerCase() === String(this.defaults[name]).toLowerCase()
    }

    isValidToken(name: string, value: unknown): boolean {
        if (this.isShell) return isValidShellToken(name as keyof ShellStoredTokens, value)

        return isValidThemeToken(name as keyof ThemeStoredTokens, value)
    }

    settingName(name: string): string {
        return name === 'accent' && !this.isShell ? 'uiSettings.primary' : `${this.tokensSetting}.${name}`
    }

    setToken(name: keyof EditorTokens, value: unknown): void {
        if (!this.isValidToken(name, value)) return

        this.$store.dispatch('gui/saveSetting', { name: this.settingName(name), value })
    }

    resetToken(name: keyof EditorTokens): void {
        this.setToken(name, this.defaults[name])
    }

    applyTheme(content: ThemeFileContent): void {
        this.$store.dispatch('gui/saveSetting', { name: this.tokensSetting, value: { ...content.tokens } })
        if (content.interface === 'new') return

        this.$store.dispatch('gui/saveSetting', {
            name: 'uiSettings.primary',
            value: content.accent ?? this.defaultAccent,
        })
    }

    applyPreset(id: string): void {
        const preset = this.presets.find((candidate) => candidate.id === id)
        if (!preset) return

        this.importMessage = ''
        if ('accent' in preset) this.applyTheme({ interface: 'classic', accent: preset.accent, tokens: preset.tokens })
        else this.applyTheme({ interface: 'new', tokens: preset.tokens })
    }

    previewRadius(value: number): void {
        if (!this.isValidToken('radius', value)) return

        this.$store.commit('gui/saveSetting', { name: this.settingName('radius'), value })
    }

    saveRadius(value: number): void {
        this.setToken('radius', value)
    }

    updateAccent(value: string): void {
        const accent = clearColorObject(value).toLowerCase()
        if (!this.isValidToken('accent', accent) || accent === this.tokens.accent.toLowerCase()) return

        this.$store.commit('gui/saveSetting', { name: this.settingName('accent'), value: accent })
        this.saveAccent(accent)
    }

    @Debounce(500)
    saveAccent(accent: string): void {
        if (this.tokens.accent.toLowerCase() !== accent) return

        this.setToken('accent', accent)
    }

    exportTheme(): void {
        const name = this.activePreset === null ? undefined : this.currentThemeName
        const text = exportThemeFile(this.fileContent, name)
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
        const link = document.createElement('a')
        link.href = url
        link.download = EXPORT_FILENAME
        document.body.appendChild(link)
        link.click()
        link.remove()
        URL.revokeObjectURL(url)
    }

    openImportDialog(): void {
        this.importInput.click()
    }

    async importSelectedFile(): Promise<void> {
        const file = this.importInput.files?.[0]
        this.importInput.value = ''
        if (!file) return

        if (file.size > MAX_THEME_FILE_SIZE) {
            this.showImportError({ code: 'tooLarge' })
            return
        }

        const result = parseThemeFile(await file.text(), this.settingsInterface)
        if (!result.ok) {
            this.showImportError(result.error)
            return
        }

        this.applyTheme(result)
        this.importFailed = false
        this.importMessage = this.$t('Settings.AppearanceTab.ImportSuccess', {
            name: result.name ?? file.name,
        }).toString()
    }

    showImportError(error: ThemeFileError): void {
        this.importFailed = true
        this.importMessage = this.$t(`Settings.AppearanceTab.ImportErrors.${error.code}`, {
            key: error.key ?? '',
            value: error.value ?? '',
            max: Math.round(MAX_THEME_FILE_SIZE / 1024),
        }).toString()
    }
}
export default toNative(SettingsAppearanceTab)
</script>

<style scoped>
.appearance-presets {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
}

.appearance-tab--shell .appearance-presets {
    grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
}

@media (max-width: 600px) {
    .appearance-presets {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

.appearance-token {
    padding: 4px 0;
    border-bottom: 1px solid rgba(128, 128, 128, 0.24);
}

.appearance-token:last-child {
    border-bottom: 0;
}

@media (min-width: 1280px) {
    .appearance-tab--shell .appearance-tokens {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        column-gap: 32px;
    }

    .appearance-tab--shell .appearance-token:nth-last-child(2) {
        border-bottom: 0;
    }
}

.appearance-chart {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    width: 100%;
}

.appearance-swatches {
    display: inline-flex;
    gap: 4px;
}

@supports not (inset: 0) {
    .appearance-swatches > * + * {
        margin-left: 4px;
    }
}

.appearance-swatches > span {
    width: 14px;
    height: 14px;
    border-radius: 50%;
}

.appearance-swatches--tone > span {
    width: 28px;
    border-radius: 4px;
    border: 1px solid rgba(128, 128, 128, 0.5);
}

.appearance-radius {
    min-width: 160px;
}
</style>
