// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n, { setAndLoadLocale } from '@/plugins/i18n'
import en from '@/locales/en.json'

// The German chunk fails to load (a network error while fetching it, for example).
vi.mock('@/locales/de.json', () => {
    throw new Error('Failed to fetch dynamically imported module')
})

describe('i18n locale that fails to load', () => {
    afterEach(() => vi.restoreAllMocks())

    it('keeps the messages in English instead of showing the keys', async () => {
        vi.spyOn(window.console, 'error').mockImplementation(() => undefined)

        expect(await setAndLoadLocale('de')).toBe('en')

        expect(i18n.global.locale.value).toBe('en')
        expect(i18n.global.t('App.Titles.Error')).toBe(en.App.Titles.Error)
        expect(window.console.error).toHaveBeenCalled()
    })
})
