// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { actions } from '@/store/gui/actions'

const API = 'http://printer.test'

type Database = Record<string, Record<string, unknown>>

// Moonraker's database endpoints, as far as backup and restore use them, on an in-memory database.
const moonraker = (database: Database) =>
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
            database[namespace] = { ...(database[namespace] ?? {}), [key]: value }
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
})
