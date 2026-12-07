// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n, { resetLoadedLocales, setAndLoadLocale } from '@/plugins/i18n'
import en from '@/locales/en.json'
import de from '@/locales/de.json'

// A key that English has and German lacks: it must be shown in English, not as the key.
const MISSING_IN_DE = 'App.PrinterEvents.Events.filamentRunout.Title'

describe('i18n locale loading', () => {
    beforeEach(() => {
        resetLoadedLocales()
        vi.spyOn(window.console, 'error').mockImplementation(() => undefined)
    })

    afterEach(() => vi.restoreAllMocks())

    it('loads English as well when another locale is selected first', async () => {
        expect(i18n.global.te(MISSING_IN_DE, 'de')).toBe(false)
        expect(i18n.global.te(MISSING_IN_DE, 'en')).toBe(false)

        expect(await setAndLoadLocale('de')).toBe('de')

        expect(i18n.global.locale.value).toBe('de')
        expect(i18n.global.te(MISSING_IN_DE, 'de')).toBe(false)
        expect(i18n.global.t(MISSING_IN_DE)).toBe(en.App.PrinterEvents.Events.filamentRunout.Title)
        // a key the locale has is still shown in that locale
        expect(i18n.global.t('App.Titles.Error')).toBe(de.App.Titles.Error)
    })

    it('selects English when the locale is unknown', async () => {
        await setAndLoadLocale('de')

        expect(await setAndLoadLocale('xx')).toBe('en')

        expect(i18n.global.locale.value).toBe('en')
        expect(i18n.global.t('App.Titles.Error')).toBe(en.App.Titles.Error)
        expect(window.console.error).toHaveBeenCalled()
    })

    it('selects English when the first locale is unknown', async () => {
        expect(await setAndLoadLocale('xx')).toBe('en')
        expect(i18n.global.t(MISSING_IN_DE)).toBe(en.App.PrinterEvents.Events.filamentRunout.Title)
    })
})
