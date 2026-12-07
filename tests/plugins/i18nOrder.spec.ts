// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n, { setAndLoadLocale } from '@/plugins/i18n'

// German loads slowly and succeeds, French loads slowly and fails; each is released by the test.
const gates = vi.hoisted(() => {
    const gate = () => {
        let open: () => void = () => undefined
        const opened = new Promise<void>((resolve) => (open = resolve))
        return { opened, open: () => open() }
    }
    return { de: gate(), fr: gate() }
})

vi.mock('@/locales/de.json', async () => {
    await gates.de.opened
    return { default: { App: { Titles: { Error: 'FEHLER' } } } }
})

vi.mock('@/locales/fr.json', async () => {
    await gates.fr.opened
    throw new Error('Failed to fetch dynamically imported module')
})

describe('i18n locale requests that complete out of order', () => {
    afterEach(() => vi.restoreAllMocks())

    it('keeps the newer locale when an earlier, slower load succeeds afterwards', async () => {
        const slow = setAndLoadLocale('de')
        expect(await setAndLoadLocale('it')).toBe('it')

        gates.de.open()
        await slow

        expect(i18n.global.locale.value).toBe('it')
    })

    it('keeps the newer locale when an earlier, slower load fails afterwards', async () => {
        vi.spyOn(window.console, 'error').mockImplementation(() => undefined)

        const slow = setAndLoadLocale('fr')
        expect(await setAndLoadLocale('it')).toBe('it')

        gates.fr.open()
        await slow

        expect(i18n.global.locale.value).toBe('it')
    })
})
