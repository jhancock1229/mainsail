import { createI18n } from 'vue-i18n'

const locale = (import.meta.env.VUE_APP_I18N_LOCALE as string) || 'en'
export const fallbackLocale = (import.meta.env.VUE_APP_I18N_FALLBACK_LOCALE as string) || 'en'

// Composition mode: vue-i18n 11 deprecates the Legacy API.
const i18n = createI18n({
    legacy: false,
    globalInjection: true,
    locale,
    fallbackLocale,
    messages: {},
    warnHtmlMessage: false,
})

export default i18n

// one lazily loaded chunk per locale file
const localeLoaders = import.meta.glob<{ default: Record<string, unknown> }>('../locales/*.json')

const loadedLocales = new Set<string>()

async function loadLocaleMessages(lang: string): Promise<void> {
    if (loadedLocales.has(lang)) return

    const loader = localeLoaders[`../locales/${lang}.json`]
    if (!loader) throw new Error(`Unknown locale '${lang}'`)

    const messages = await loader()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    i18n.global.setLocaleMessage(lang, messages.default as any)
    loadedLocales.add(lang)
}

/**
 * Loads a locale and selects it, or the fallback locale when it fails to load. The fallback is always loaded for
 * missing keys. Only the latest call selects a locale. Returns the selected locale.
 */
let latestRequest = 0

export async function setAndLoadLocale(lang: string): Promise<string> {
    const request = ++latestRequest
    try {
        await loadLocaleMessages(fallbackLocale)
    } catch (e) {
        window.console.error(`Failed to load the fallback locale '${fallbackLocale}'`, e)
    }

    let selected = lang
    try {
        await loadLocaleMessages(lang)
    } catch (e) {
        window.console.error(`Failed to load locale '${lang}', using '${fallbackLocale}'`, e)
        selected = fallbackLocale
    }

    // a newer call was made meanwhile: its result stands
    if (request !== latestRequest) return i18n.global.locale.value

    i18n.global.locale.value = selected
    return selected
}

// tests only
export function resetLoadedLocales(): void {
    loadedLocales.forEach((lang) => i18n.global.setLocaleMessage(lang, {}))
    loadedLocales.clear()
}
