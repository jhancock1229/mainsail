import { beforeEach, describe, expect, it, vi } from 'vitest'
import Vue from 'vue'
import Vuex, { Store } from 'vuex'
import { actions } from '@/store/gui/actions'
import { mutations } from '@/store/gui/mutations'
import { getDefaultState } from '@/store/gui'
import { HomeArrangement, defaultHomeArrangement, resolveHomeLayouts } from '@/plugins/shellHomeLayout'
import { resolveNamedLayouts } from '@/plugins/dashboardNamedLayouts'
import { layoutNotice } from '@/plugins/layoutRefusals'
import { editRefusal } from '@/store/gui/dashboardLayoutActions'
import type { GuiState, GuiStateLayoutoption } from '@/store/gui/types'

Vue.use(Vuex)

type GuiStore = Store<{ gui: GuiState }>

const panel = (name: string, visible = true): GuiStateLayoutoption => ({ name, visible })
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))

let database: Record<string, unknown>
let emit: ReturnType<typeof vi.fn>

const read = (key: string): unknown => {
    return key
        .split('.')
        .reduce<unknown>((value, part) => (value as Record<string, unknown> | undefined)?.[part], database)
}

const write = (key: string, value: unknown): void => {
    const parts = key.split('.')
    let target = database
    parts.slice(0, -1).forEach((part) => {
        target[part] ??= {}
        target = target[part] as Record<string, unknown>
    })
    if (value === undefined) delete target[parts[parts.length - 1]]
    else target[parts[parts.length - 1]] = clone(value)
}

const connect = (): void => {
    emit = vi.fn((method: string, params: { key: string; value?: unknown }) => {
        if (method === 'server.database.post_item') write(params.key, params.value)
        if (method === 'server.database.delete_item') write(params.key, undefined)
    })
    const emitAndWait = vi.fn(async (_method: string, params: { key: string }) => {
        const value = read(params.key)
        if (value === undefined) throw { code: 404, message: 'not found' }

        return { namespace: 'mainsail', key: params.key, value: clone(value) }
    })
    ;(Vue as unknown as { $socket: unknown }).$socket = { emit, emitAndWait, isConnected: () => true }
}

const createStore = (prepare: (state: GuiState) => void = () => {}): GuiStore => {
    const state = getDefaultState()
    prepare(state)

    return new Vuex.Store({
        modules: { gui: { namespaced: true, state, actions, mutations } },
    }) as unknown as GuiStore
}

// A read that fails for a reason other than "nothing stored yet" (404), such as a dropped connection.
const failingReads = (): void => {
    const emitAndWait = vi.fn(async () => {
        throw { code: 500, message: 'connection lost' }
    })
    ;(Vue as unknown as { $socket: unknown }).$socket = { emit, emitAndWait, isConnected: () => true }
}

const writes = (): string[] =>
    emit.mock.calls.filter(([method]) => method !== 'server.database.get_item').map(([, params]) => params.key)

beforeEach(() => {
    database = {}
    connect()
})

describe('dashboard layouts with a second session', () => {
    const remoteDashboard = () => ({
        desktopLayout1: [panel('webcam')],
        desktopLayout2: [panel('miniconsole')],
        namedLayouts: {
            active: 'b',
            items: {
                default: { name: '', order: 0, snapshot: { panels: { desktopLayout1: [panel('macros')] } } },
                b: { name: 'B', order: 1 },
                c: { name: 'C', order: 2, snapshot: { panels: { desktopLayout1: [panel('temperature')] } } },
            },
        },
    })
    const staleStore = () =>
        createStore((state) => {
            state.dashboard.desktopLayout1 = [panel('macros')]
            state.dashboard.namedLayouts = {
                active: 'default',
                items: { default: { name: '', order: 0 }, b: { name: 'B', order: 1 }, c: { name: 'C', order: 2 } },
            }
        })

    it('switches from what the database holds, not from a stale copy', async () => {
        database.dashboard = remoteDashboard()
        const store = staleStore()

        await store.dispatch('gui/switchDashboardLayout', 'c')

        expect(read('dashboard.namedLayouts.active')).toBe('c')
        expect(read('dashboard.desktopLayout1')).toEqual([panel('temperature')])
        expect(read('dashboard.namedLayouts.items.b.snapshot.panels.desktopLayout1')).toEqual([panel('webcam')])
        expect(read('dashboard.namedLayouts.items.default.snapshot.panels.desktopLayout1')).toEqual([panel('macros')])
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('temperature')])
    })

    it('does nothing when the other session already switched to the wanted layout', async () => {
        database.dashboard = remoteDashboard()
        const store = staleStore()

        await store.dispatch('gui/switchDashboardLayout', 'b')

        expect(writes()).toEqual([])
        expect(resolveNamedLayouts(store.state.gui.dashboard.namedLayouts).activeId).toBe('b')
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('webcam')])
    })

    it('reloads instead of writing an edit into the layout the other session made active', async () => {
        database.dashboard = remoteDashboard()
        const store = staleStore()

        const applied = await store.dispatch('gui/editDashboardLayout', {
            action: 'setDashboardPanelDensity',
            payload: { name: 'webcam', density: 'compact' },
        })

        expect(applied).toBe('stale')
        expect(writes()).toEqual([])
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('webcam')])
        expect(resolveNamedLayouts(store.state.gui.dashboard.namedLayouts).activeId).toBe('b')
    })

    it('applies an edit when the active layout is still the same', async () => {
        const store = createStore()
        await store.dispatch('gui/saveSetting', { name: 'dashboard.desktopLayout2', value: [panel('webcam')] })

        const applied = await store.dispatch('gui/editDashboardLayout', {
            action: 'setDashboardPanelDensity',
            payload: { name: 'webcam', density: 'compact' },
        })

        expect(applied).toBe('saved')
        expect(read('dashboard.panelDensity.webcam')).toBe('compact')
        expect(store.state.gui.dashboard.desktopLayout2).toEqual([panel('webcam')])
    })

    it('applies two edits that are made at the same moment', async () => {
        const store = createStore()
        const edit = (name: string, density: 'compact' | 'normal') =>
            store.dispatch('gui/editDashboardLayout', {
                action: 'setDashboardPanelDensity',
                payload: { name, density },
            })

        await Promise.all([edit('webcam', 'compact'), edit('miniconsole', 'normal')])

        expect(store.state.gui.dashboard.panelDensity?.webcam).toBe('compact')
        expect(store.state.gui.dashboard.panelDensity?.miniconsole).toBe('normal')
        expect(read('dashboard.panelDensity.webcam')).toBe('compact')
        expect(read('dashboard.panelDensity.miniconsole')).toBe('normal')
    })

    it('keeps the defaults for keys the database does not have', async () => {
        database.dashboard = { desktopLayout1: [panel('webcam')] }
        const store = createStore()

        await store.dispatch('gui/editDashboardLayout', {
            action: 'setDashboardPanelDensity',
            payload: { name: 'webcam', density: 'compact' },
        })

        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('webcam')])
        expect(store.state.gui.dashboard.stateLayouts.enabled).toBe(true)
        expect(store.state.gui.dashboard.mobileLayout).toEqual(getDefaultState().dashboard.mobileLayout)
    })

    it('refuses to write when the stored copy cannot be read', async () => {
        ;(Vue as unknown as { $socket: unknown }).$socket = { emit, isConnected: () => true }
        const store = staleStore()

        expect(
            await store.dispatch('gui/editDashboardLayout', {
                action: 'setDashboardPanelDensity',
                payload: { name: 'webcam', density: 'compact' },
            })
        ).toBe('unavailable')
        expect(writes()).toEqual([])
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('macros')])
    })

    it('refuses to switch layouts when the stored copy cannot be read', async () => {
        failingReads()
        const store = staleStore()

        expect(await store.dispatch('gui/switchDashboardLayout', 'c')).toBe('unavailable')
        expect(writes()).toEqual([])
    })

    it('refuses widths that are not valid instead of replacing them', async () => {
        const store = createStore()

        expect(
            await store.dispatch('gui/editDashboardLayout', {
                action: 'setDashboardColumnWidths',
                payload: { viewport: 'desktop', widths: [1, 23] },
            })
        ).toBe('invalid')
        expect(writes()).toEqual([])
        expect(read('dashboard.columns.desktop')).toBeUndefined()
    })

    it('does not wait on the queue from inside an edit that names a queued action', async () => {
        const store = createStore()

        expect(
            await store.dispatch('gui/editDashboardLayout', {
                action: 'switchDashboardLayout',
                payload: 'b',
            })
        ).toBe('invalid')
    })
})

describe('Home layouts with a second session', () => {
    const custom: HomeArrangement = [
        { mode: 'split', blocks: ['ready'] },
        { mode: 'tabs', blocks: ['start', 'macros'] },
        { mode: 'split', blocks: ['camera', 'heat'] },
    ]
    const remotePrinting: HomeArrangement = [
        { mode: 'split', blocks: ['job'] },
        { mode: 'split', blocks: ['camera'] },
        { mode: 'split', blocks: ['heat', 'events'] },
    ]
    const twoLayouts = (active: string, layoutOfA: unknown = undefined) => ({
        active,
        showMenu: true,
        items: { a: { name: 'A', order: 0, layout: layoutOfA }, b: { name: 'B', order: 1 } },
    })

    it('reloads instead of saving an arrangement when the other session switched the layout', async () => {
        database.shellHome = twoLayouts('b')
        const store = createStore((state) => (state.shellHome = twoLayouts('a')))

        const result = await store.dispatch('gui/saveHomeArrangement', { state: 'idle', columns: custom })

        expect(result).toBe('stale')
        expect(writes()).toEqual([])
        expect(resolveHomeLayouts(store.state.gui.shellHome).activeId).toBe('b')
    })

    it('keeps what the other session changed in the same layout', async () => {
        database.shellHome = twoLayouts('a', { states: { printing: remotePrinting } })
        const store = createStore((state) => (state.shellHome = twoLayouts('a')))

        const result = await store.dispatch('gui/saveHomeArrangement', { state: 'idle', columns: custom })

        expect(result).toBe('saved')
        expect(read('shellHome.items.a.layout.states.idle')).toEqual(custom)
        expect(read('shellHome.items.a.layout.states.printing')).toEqual(remotePrinting)
    })

    it('refuses an arrangement when the stored copy cannot be read, and writes nothing', async () => {
        failingReads()
        const store = createStore((state) => (state.shellHome = twoLayouts('a')))

        expect(await store.dispatch('gui/saveHomeArrangement', { state: 'idle', columns: custom })).toBe('unavailable')
        expect(writes()).toEqual([])
    })

    it('saves when nothing is stored yet', async () => {
        const store = createStore()

        expect(await store.dispatch('gui/saveHomeArrangement', { state: 'idle', columns: custom })).toBe('saved')
        expect(read('shellHome.items.default.layout.states.idle')).toEqual(custom)
    })

    it('reports an arrangement that cannot be saved', async () => {
        const store = createStore()

        expect(
            await store.dispatch('gui/saveHomeArrangement', {
                state: 'printing',
                columns: defaultHomeArrangement('idle'),
            })
        ).toBe('invalid')
    })

    it('switches and deletes from the list the database holds', async () => {
        database.shellHome = {
            active: 'a',
            items: { a: { name: 'A', order: 0 }, b: { name: 'B', order: 1 }, c: { name: 'C', order: 2 } },
        }
        const store = createStore((state) => (state.shellHome = twoLayouts('a')))

        await store.dispatch('gui/switchHomeLayout', 'c')
        expect(read('shellHome.active')).toBe('c')

        await store.dispatch('gui/deleteHomeLayout', 'c')
        expect(read('shellHome.items.c')).toBeUndefined()
        expect(resolveHomeLayouts(store.state.gui.shellHome).layouts.map((entry) => entry.id)).toEqual(['a', 'b'])
    })

    // idle has a column that is too wide for its tabs, so it is repaired on read; the stored copy must not change.
    const repairedOnRead = () => ({
        states: {
            idle: [
                { mode: 'split', blocks: ['ready'] },
                { mode: 'split', blocks: [] },
                { mode: 'tabs', blocks: ['camera', 'spool', 'last'] },
            ],
            printing: 'broken',
        },
        actions: ['macros', 'speed', 'console', 'limits'],
    })

    it('renames a layout and writes only its name, with the stored arrangement byte-for-byte the same', async () => {
        database.shellHome = { active: 'a', items: { a: { name: 'A', order: 0, layout: repairedOnRead() } } }
        const store = createStore()
        const before = JSON.stringify(read('shellHome.items.a.layout'))

        await store.dispatch('gui/renameHomeLayout', { id: 'a', name: 'Everyday' })

        expect(JSON.stringify(read('shellHome.items.a.layout'))).toBe(before)
        expect(writes()).toEqual(['shellHome.items.a.name'])
        expect(read('shellHome.items.a.name')).toBe('Everyday')
    })

    it('renames the default layout that has never been stored without storing its arrangement', async () => {
        const store = createStore()

        await store.dispatch('gui/renameHomeLayout', { id: 'default', name: 'Everyday' })

        expect(read('shellHome.items.default')).toEqual({ name: 'Everyday', order: 0 })
        expect(writes()).toEqual(['shellHome.items.default'])
    })

    it('saves one state and leaves the other stored states and the repaired ones alone', async () => {
        database.shellHome = { active: 'a', items: { a: { name: 'A', order: 0, layout: repairedOnRead() } } }
        const store = createStore((state) => (state.shellHome = { active: 'a', items: { a: { name: 'A', order: 0 } } }))
        const before = JSON.stringify(read('shellHome.items.a.layout'))

        expect(
            await store.dispatch('gui/saveHomeArrangement', {
                state: 'finished',
                columns: defaultHomeArrangement('finished'),
            })
        ).toBe('saved')

        expect(writes()).toEqual(['shellHome.items.a.layout.states.finished'])
        expect(read('shellHome.items.a.layout.states.idle')).toEqual(JSON.parse(before).states.idle)
        expect(read('shellHome.items.a.layout.states.printing')).toBe('broken')
    })

    it('reading the layouts and switching to the one already active writes nothing', async () => {
        database.shellHome = { active: 'a', items: { a: { name: 'A', order: 0, layout: repairedOnRead() } } }
        const store = createStore()
        const before = JSON.stringify(read('shellHome'))

        expect(await store.dispatch('gui/switchHomeLayout', 'a')).toBe('saved')
        expect(resolveHomeLayouts(store.state.gui.shellHome).layouts).toHaveLength(1)
        expect(writes()).toEqual([])
        expect(JSON.stringify(read('shellHome'))).toBe(before)
    })

    it('refuses an edit that names a queued Home action, without waiting on the queue', async () => {
        const store = createStore()
        const timeout = (ms: number) =>
            new Promise<never>((_, reject) => setTimeout(() => reject(new Error('the queue hung')), ms))
        const edits = [
            { action: 'saveHomeArrangement', payload: { state: 'idle', columns: defaultHomeArrangement('idle') } },
            { action: 'saveHomeActions', payload: ['macros', 'speed', 'console', 'limits'] },
            { action: 'resetHomeArrangement', payload: 'idle' },
            { action: 'createHomeLayout', payload: { name: 'Calibration' } },
            { action: 'switchHomeLayout', payload: 'default' },
            { action: 'renameHomeLayout', payload: { id: 'default', name: 'Everyday' } },
            { action: 'deleteHomeLayout', payload: 'default' },
            { action: 'switchDashboardLayout', payload: 'default' },
        ]

        for (const edit of edits) {
            const result = await Promise.race([store.dispatch('gui/editDashboardLayout', edit), timeout(1000)])
            expect(result, edit.action).toBe('invalid')
        }
        expect(writes()).toEqual([])
    })
})

describe('layout refusals when the stored copy cannot be read', () => {
    it('refuses to create, rename or delete a dashboard layout', async () => {
        database.dashboard = {
            namedLayouts: { active: 'default', items: { default: { name: '', order: 0 }, b: { name: 'B', order: 1 } } },
        }
        const store = createStore()
        failingReads()

        expect(await store.dispatch('gui/createDashboardLayout', { name: 'Calibration' })).toEqual({
            refused: 'unavailable',
        })
        expect(await store.dispatch('gui/renameDashboardLayout', { id: 'b', name: 'Other' })).toBe('unavailable')
        expect(await store.dispatch('gui/deleteDashboardLayout', 'b')).toBe('unavailable')
        expect(writes()).toEqual([])
    })

    it('refuses to create, switch, rename or delete a Home layout', async () => {
        database.shellHome = { active: 'a', items: { a: { name: 'A', order: 0 }, b: { name: 'B', order: 1 } } }
        const store = createStore()
        failingReads()

        expect(await store.dispatch('gui/createHomeLayout', { name: 'Calibration' })).toEqual({
            refused: 'unavailable',
        })
        expect(await store.dispatch('gui/switchHomeLayout', 'b')).toBe('unavailable')
        expect(await store.dispatch('gui/renameHomeLayout', { id: 'b', name: 'Other' })).toBe('unavailable')
        expect(await store.dispatch('gui/deleteHomeLayout', 'b')).toBe('unavailable')
        expect(writes()).toEqual([])
    })

    // Reads: 1 is the sync of the create, 2 the probe before anything is written, 3 the read of the switch.
    it('takes a new dashboard layout back out when the read that switches to it fails', async () => {
        let reads = 0
        const emitAndWait = vi.fn(async (_method: string, params: { key: string }) => {
            reads += 1
            if (reads > 2) throw { code: 500, message: 'connection lost' }

            const value = read(params.key)
            if (value === undefined) throw { code: 404, message: 'not found' }

            return { namespace: 'mainsail', key: params.key, value: clone(value) }
        })
        ;(Vue as unknown as { $socket: unknown }).$socket = { emit, emitAndWait, isConnected: () => true }
        const store = createStore()

        expect(await store.dispatch('gui/createDashboardLayout', { name: 'Calibration' })).toEqual({
            refused: 'unavailable',
        })
        expect(Object.keys(read('dashboard.namedLayouts.items') as object)).toEqual(['default'])
        expect(read('dashboard.namedLayouts.active')).toBe('default')
    })

    it('does not write a create at all when the read after the sync fails', async () => {
        let reads = 0
        // The first read finds nothing stored; the second, the probe, fails.
        const emitAndWait = vi.fn(async () => {
            reads += 1
            if (reads > 1) throw { code: 500, message: 'connection lost' }

            throw { code: 404, message: 'not found' }
        })
        ;(Vue as unknown as { $socket: unknown }).$socket = { emit, emitAndWait, isConnected: () => true }
        const store = createStore()

        expect(await store.dispatch('gui/createDashboardLayout', { name: 'Calibration' })).toEqual({
            refused: 'unavailable',
        })
        expect(writes()).toEqual([])
    })

    it('renames a dashboard layout and writes only its name, leaving its snapshot as stored', async () => {
        const snapshot = { panels: { desktopLayout1: [panel('macros')] } }
        database.dashboard = {
            namedLayouts: {
                active: 'default',
                items: { default: { name: '', order: 0 }, b: { name: 'B', order: 1, snapshot } },
            },
        }
        const store = createStore()

        expect(await store.dispatch('gui/renameDashboardLayout', { id: 'b', name: 'Everyday' })).toBe('saved')

        expect(writes()).toEqual(['dashboard.namedLayouts.items.b.name'])
        expect(read('dashboard.namedLayouts.items.b.snapshot')).toEqual(snapshot)
    })

    it('refuses saveSetting through editDashboardLayout and writes nothing', async () => {
        const store = createStore()

        expect(
            await store.dispatch('gui/editDashboardLayout', {
                action: 'saveSetting',
                payload: { name: 'dashboard.desktopLayout1', value: [panel('webcam')] },
            })
        ).toBe('invalid')
        expect(writes()).toEqual([])
    })

    it('classifies the names an edit cannot take: queued ones as queued, unlisted ones as unknown', () => {
        const queued = [
            'editDashboardLayout',
            'createDashboardLayout',
            'switchDashboardLayout',
            'renameDashboardLayout',
            'deleteDashboardLayout',
            'createHomeLayout',
            'switchHomeLayout',
            'renameHomeLayout',
            'deleteHomeLayout',
            'saveHomeArrangement',
            'saveHomeActions',
            'resetHomeArrangement',
        ]

        queued.forEach((action) => expect(editRefusal(action), action).toBe('queued'))
        expect(editRefusal('saveSetting')).toBe('unknown')
        expect(editRefusal('noSuchAction')).toBe('unknown')
        expect(editRefusal('setDashboardPanelDensity')).toBeNull()
    })
})

describe('review round 3: Home layouts', () => {
    const storedLayout = (layout: unknown) => ({ active: 'a', items: { a: { name: 'A', order: 0, layout } } })
    const strip: HomeArrangement = [
        { mode: 'split', blocks: ['last'] },
        { mode: 'tabs', blocks: ['start', 'ready'] },
        { mode: 'split', blocks: ['camera'] },
    ]

    it('reads a stored start and ready tab strip as a column that can be saved, and saves an edit to another column', async () => {
        database.shellHome = storedLayout({ states: { idle: strip } })
        const store = createStore()

        expect(await store.dispatch('gui/switchHomeLayout', 'a')).toBe('saved')

        const read = resolveHomeLayouts(store.state.gui.shellHome).layouts[0].layout.states.idle
        expect(read).toEqual([
            { mode: 'split', blocks: ['last'] },
            { mode: 'split', blocks: ['start'] },
            { mode: 'split', blocks: ['camera'] },
        ])
        expect(writes()).toEqual([])
        expect(
            await store.dispatch('gui/saveHomeArrangement', {
                state: 'idle',
                columns: [read[0], read[1], { mode: 'split', blocks: ['camera', 'spool'] }],
            })
        ).toBe('saved')
    })

    it('refuses to save that tab strip, with the refusal message', async () => {
        database.shellHome = storedLayout({ states: { idle: strip } })
        const store = createStore()
        await store.dispatch('gui/switchHomeLayout', 'a')

        const result = await store.dispatch('gui/saveHomeArrangement', { state: 'idle', columns: strip })

        expect(result).toBe('invalid')
        expect(layoutNotice(result)).toEqual({ level: 'error', key: 'Dashboard.Layouts.Refused' })
        expect(writes()).toEqual([])
    })

    it('writes an edit over a stored layout that is not an object, as the layout reads with the edit', async () => {
        database.shellHome = storedLayout('broken')
        const store = createStore()
        await store.dispatch('gui/switchHomeLayout', 'a')
        const idle = defaultHomeArrangement('idle')

        expect(await store.dispatch('gui/saveHomeArrangement', { state: 'idle', columns: idle })).toBe('saved')
        expect(await store.dispatch('gui/saveHomeActions', ['macros', 'speed', 'console', 'limits'])).toBe('saved')

        expect(read('shellHome.items.a.layout.states.idle')).toEqual(idle)
        expect(read('shellHome.items.a.layout.actions')).toEqual(['macros', 'speed', 'console', 'limits'])
        expect(read('shellHome.items.a.layout.states.printing')).toEqual(defaultHomeArrangement('printing'))
    })

    it('writes an edit over stored states that are not an object, as the layout reads with the edit', async () => {
        database.shellHome = storedLayout({ states: 'broken' })
        const store = createStore()
        await store.dispatch('gui/switchHomeLayout', 'a')

        expect(await store.dispatch('gui/saveHomeArrangement', { state: 'idle', columns: strip })).toBe('invalid')
        expect(
            await store.dispatch('gui/saveHomeArrangement', { state: 'idle', columns: defaultHomeArrangement('idle') })
        ).toBe('saved')
        expect(read('shellHome.items.a.layout.states.idle')).toEqual(defaultHomeArrangement('idle'))
    })

    it('returns invalid for a layout id that is not stored, for switch, rename and delete', async () => {
        database.shellHome = {
            active: 'a',
            items: { a: { name: 'A', order: 0 }, b: { name: 'B', order: 1 } },
        }
        const store = createStore()

        expect(await store.dispatch('gui/switchHomeLayout', 'nope')).toBe('invalid')
        expect(await store.dispatch('gui/renameHomeLayout', { id: 'nope', name: 'Other' })).toBe('invalid')
        expect(await store.dispatch('gui/deleteHomeLayout', 'nope')).toBe('invalid')
        expect(await store.dispatch('gui/switchHomeLayout', 'a')).toBe('saved')
        expect(writes()).toEqual([])
    })

    it('duplicates a Home layout by writing its stored JSON unchanged', async () => {
        // Reading this layout repairs it (the printing state is broken and the idle columns do not fit), so a copy made
        // from the normalized layout would not be the same bytes as the stored one.
        const stored = {
            states: {
                idle: [
                    { mode: 'split', blocks: ['ready'] },
                    { mode: 'split', blocks: [] },
                    { mode: 'tabs', blocks: ['camera', 'spool', 'last'] },
                ],
                printing: 'broken',
            },
            actions: ['macros', 'speed', 'console', 'limits'],
        }
        database.shellHome = storedLayout(stored)
        const store = createStore()

        await store.dispatch('gui/createHomeLayout', { name: 'Copy', sourceId: 'a' })

        const copyId = Object.keys(read('shellHome.items') as object).find((id) => id !== 'a')
        expect(copyId).toBeDefined()
        expect(JSON.stringify(read(`shellHome.items.${copyId}.layout`))).toBe(JSON.stringify(stored))
    })
})
