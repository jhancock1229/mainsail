import { createI18n } from 'vue-i18n'

const locale = (import.meta.env.VUE_APP_I18N_LOCALE as string) || 'en'

// Composition mode with global injection: `$t` stays available in every component (vue-i18n 11
// deprecates the Legacy API and removes `$tc`).
const i18n = createI18n({
    legacy: false,
    globalInjection: true,
    locale,
    fallbackLocale: (import.meta.env.VUE_APP_I18N_FALLBACK_LOCALE as string) || 'en',
    messages: {},
    warnHtmlMessage: false,
})

export default i18n

export async function setAndLoadLocale(lang: string) {
    const locales = await import(`../locales/${lang}.json`)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    i18n.global.setLocaleMessage(lang, locales.default as any)
    i18n.global.locale.value = lang
    return locales
}
