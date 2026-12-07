import { createI18n } from 'vue-i18n'

const locale = (import.meta.env.VUE_APP_I18N_LOCALE as string) || 'en'
export const fallbackLocale = (import.meta.env.VUE_APP_I18N_FALLBACK_LOCALE as string) || 'en'

// Composition mode with global injection: `$t` stays available in every component (vue-i18n 11
// deprecates the Legacy API and removes `$tc`).
const i18n = createI18n({
    legacy: false,
    globalInjection: true,
    locale,
    fallbackLocale,
    messages: {},
    warnHtmlMessage: false,
})

export default i18n

// One lazily loaded chunk per locale file.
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
 * Loads the messages of a locale and selects it. The fallback locale (English) is always loaded as well: a key that the
 * selected locale lacks is shown in English, not as the key. A locale that cannot be loaded (unknown, or its chunk failed
 * to load) is not selected: the fallback locale is used instead. Returns the locale that is now selected.
 * Only the latest call selects a locale: an earlier call that completes later (a slower chunk) changes nothing.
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

    // a newer call was made meanwhile: its result stands, success or failure of this one alike
    if (request !== latestRequest) return i18n.global.locale.value

    i18n.global.locale.value = selected
    return selected
}

// Tests only: forget which locales were loaded.
export function resetLoadedLocales(): void {
    loadedLocales.forEach((lang) => i18n.global.setLocaleMessage(lang, {}))
    loadedLocales.clear()
}
