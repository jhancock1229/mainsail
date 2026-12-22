// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { componentOptions } from '../../setup/mount'
import GeneralRestore from '@/components/settings/General/GeneralRestore.vue'
import { actions } from '@/store/gui/actions'
import { mutations } from '@/store/socket/mutations'
import { toast } from '@/plugins/toast'

vi.mock('@/plugins/toast', () => ({ toast: { error: vi.fn() } }))
vi.mock('@/plugins/i18n', () => ({
    default: { global: { t: (key: string, values: object = {}) => [key, ...Object.values(values)].join(' ') } },
}))

const API = 'http://printer.test'

type Database = Record<string, Record<string, unknown>>

// in-memory stand-in for the endpoints that backup and restore use
const moonraker = (database: Database, failingPosts: string[] = []) =>
    vi.fn(async (input: string, init: { method?: string; body?: string } = {}) => {
        const url = new URL(input)
        const method = init.method ?? 'GET'
        const json = (status: number, body: unknown) =>
            ({ status, ok: status < 400, json: () => Promise.resolve(body) }) as Response

        if (url.pathname === '/server/database/list')
            return json(200, { result: { namespaces: Object.keys(database) } })
        if (url.pathname !== '/server/database/item') return json(404, { error: { code: 404 } })

        if (method === 'POST') {
            const { namespace, key, value } = JSON.parse(init.body ?? '{}')
            if (failingPosts.includes(key)) return json(500, { error: { code: 500 } })
            const [item, field] = key.split('.')
            const stored = field ? { ...(database[namespace]?.[item] as object), [field]: value } : value
            database[namespace] = { ...(database[namespace] ?? {}), [item]: stored }
            return json(200, { result: { namespace, key, value } })
        }

        const namespace = url.searchParams.get('namespace') ?? ''
        const key = url.searchParams.get('key')
        if (method === 'DELETE') {
            if (key === null || !(key in (database[namespace] ?? {}))) return json(404, { error: { code: 404 } })
            delete database[namespace][key]
            return json(200, { result: { namespace, key } })
        }

        if (!(namespace in database)) return json(404, { error: { code: 404 } })
        if (key === null) return json(200, { result: { namespace, value: database[namespace] } })
        return json(200, { result: { namespace, key, value: database[namespace][key] } })
    })

const context = { rootGetters: { 'socket/getUrl': API } }
type Action = (this: unknown, context: unknown, payload: unknown) => Promise<void>
const run = (name: 'backupMoonrakerDB' | 'restoreMoonrakerDB', payload: unknown) =>
    (actions[name] as Action).call(null, context, payload)

const maintenanceEntry = { name: 'Lubricate rods', note: '', start_time: 1, end_time: null }

describe('gui database backup and restore', () => {
    let database: Database
    let downloads: string[]

    beforeEach(() => {
        database = {
            mainsail: { initVersion: '2.19.0', general: { printername: 'Voron' } },
            maintenance: { 'entry-1': maintenanceEntry },
            webcams: { 'cam-1': { name: 'Cam' } },
        }
        downloads = []
        vi.stubGlobal('fetch', moonraker(database))
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
            downloads.push(decodeURIComponent(this.href.replace('data:text/plain;charset=utf-8,', '')))
        })
        vi.stubGlobal('location', { ...window.location, reload: vi.fn() })
    })

    afterEach(() => {
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    it('backs up the maintenance entries that the backup dialog offers', async () => {
        await run('backupMoonrakerDB', ['general', 'maintenance', 'webcams'])

        expect(downloads).toHaveLength(1)
        expect(JSON.parse(downloads[0])).toEqual({
            general: { printername: 'Voron' },
            maintenance: { 'entry-1': maintenanceEntry },
            webcams: { 'cam-1': { name: 'Cam' } },
        })
    })

    it('restores the maintenance entries into the maintenance namespace', async () => {
        await run('restoreMoonrakerDB', {
            dbCheckboxes: ['maintenance'],
            restoreObjects: { maintenance: { 'entry-2': { ...maintenanceEntry, name: 'Belts' } } },
        })

        expect(database.maintenance).toEqual({ 'entry-2': { ...maintenanceEntry, name: 'Belts' } })
        expect(database.mainsail).not.toHaveProperty('maintenance')
    })

    it('restores what it backed up', async () => {
        await run('backupMoonrakerDB', ['general', 'maintenance'])
        const backup = JSON.parse(downloads[0])
        const before = JSON.parse(JSON.stringify(database))

        database.maintenance = {}
        database.mainsail.general = {}
        await run('restoreMoonrakerDB', { dbCheckboxes: ['general', 'maintenance'], restoreObjects: backup })

        expect(database).toEqual(before)
    })

    describe('restore dialog', () => {
        const backup = {
            general: { printername: 'Restored' },
            maintenance: { 'entry-2': maintenanceEntry },
            webcams: { 'cam-1': { name: 'Restored' }, 'cam-2': { name: 'New' } },
        }

        /** runs the restore button of the dialog, returns the loadings during and after the restore */
        async function restore(restoreObjects: object) {
            const state = { loadings: [] as string[] }
            const loadings: string[][] = []
            const dispatch = async (name: string, payload: unknown) => {
                if (name === 'socket/addLoading') mutations.addLoading(state as never, payload)
                if (name === 'socket/removeLoading') mutations.removeLoading(state as never, payload)
                loadings.push([...state.loadings])
                if (name === 'gui/restoreMoonrakerDB') await run('restoreMoonrakerDB', payload)
            }
            await componentOptions<Record<string, () => Promise<void>>>(GeneralRestore).methods.restoreDbAction.call({
                $store: { dispatch },
                restoreCheckboxes: Object.keys(backup),
                restoreObjects,
            } as never)
            return loadings.slice(1)
        }

        beforeEach(() => {
            vi.mocked(toast.error).mockClear()
            vi.spyOn(window.console, 'error').mockImplementation(() => undefined)
        })

        it.each([
            ['general', ['general'], {}],
            ['maintenance', ['entry-2'], { general: backup.general }],
            [
                'webcams',
                ['cam-2'],
                {
                    general: backup.general,
                    maintenance: backup.maintenance,
                    webcams: { 'cam-0': { name: 'Old' }, 'cam-1': { name: 'Restored' } },
                },
            ],
        ])('stops without losing an entry when a write to %s fails', async (_section, failingPosts, written) => {
            database.webcams['cam-0'] = { name: 'Old' }
            const { general, ...namespaces } = { general: database.mainsail.general, ...written }
            const expected = structuredClone({
                ...database,
                ...namespaces,
                mainsail: { ...database.mainsail, general },
            })
            vi.stubGlobal('fetch', moonraker(database, failingPosts))

            expect(await restore(backup)).toEqual([['restoreMainsail'], []])
            expect(database).toEqual(expected)
            expect(toast.error).toHaveBeenCalledWith('Settings.GeneralTab.RestoreFailed')
            expect(window.location.reload).not.toHaveBeenCalled()
        })

        it.each([[null], [['Belts']], ['Belts'], [undefined]])(
            'touches nothing when a selected section is %j',
            async (value) => {
                const before = structuredClone(database)

                expect(await restore({ ...backup, maintenance: value })).toEqual([['restoreMainsail'], []])
                expect(database).toEqual(before)
                expect(toast.error).toHaveBeenCalledWith('Settings.GeneralTab.RestoreInvalid maintenance')
                expect(window.location.reload).not.toHaveBeenCalled()
            }
        )

        it('keeps the item a dotted key is written into', async () => {
            database.webcams.a = { name: 'Old' }
            await restore({ ...backup, webcams: { 'a.name': 'New' } })

            expect(database.webcams).toEqual({ a: { name: 'New' } })
        })

        it('replaces the selected sections, ignores a malformed other one and reloads', async () => {
            await restore({ ...backup, timelapse: null })

            const { general, ...namespaces } = backup
            expect(database).toEqual({ mainsail: { initVersion: '2.19.0', general }, ...namespaces })
            expect(toast.error).not.toHaveBeenCalled()
            expect(window.location.reload).toHaveBeenCalledTimes(1)
        })
    })
})
