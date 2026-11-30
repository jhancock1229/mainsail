import { beforeEach, describe, expect, it, vi } from 'vitest'
import Vue from 'vue'
import { setSocket } from '@/plugins/socket'
import type { WebSocketClient } from '@/plugins/webSocketClient'
import Vuex, { Store } from 'vuex'
import { actions } from '@/store/gui/actions'
import { mutations } from '@/store/gui/mutations'
import { getters } from '@/store/gui/getters'
import { getDefaultState } from '@/store/gui'
import { resolveNamedLayouts } from '@/plugins/dashboardNamedLayouts'
import type { GuiState, GuiStateLayoutoption } from '@/store/gui/types'
import { layoutSocket, type LayoutSocket } from './layoutSocket'

Vue.use(Vuex)

type AnyFn = (...args: unknown[]) => unknown

const panel = (name: string, visible = true): GuiStateLayoutoption => ({ name, visible })

let emit: ReturnType<typeof vi.fn>
let socket: LayoutSocket
// The store the test is using: reads from the socket answer with what it holds, as the server would.
let mounted: Store<{ gui: GuiState }> | null = null

const createStore = (prepare: (state: GuiState) => void = () => {}) => {
    const state = getDefaultState()
    prepare(state)

    const store = new Vuex.Store({
        modules: { gui: { namespaced: true, state, actions, mutations } },
    }) as unknown as Store<{ gui: GuiState }>
    mounted = store

    return store
}

const stored = (path: string): unknown => {
    const db: Record<string, unknown> = {}
    emit.mock.calls.forEach(([method, params]) => {
        const keys = String(params.key).split('.')
        let target = db
        keys.slice(0, -1).forEach((key) => {
            target[key] ??= {}
            target = target[key] as Record<string, unknown>
        })
        if (method === 'server.database.post_item') target[keys[keys.length - 1]] = params.value
        if (method === 'server.database.delete_item') delete target[keys[keys.length - 1]]
    })

    return path
        .split('.')
        .reduce<unknown>(
            (value, key) => (value as Record<string, unknown> | undefined)?.[key],
            JSON.parse(JSON.stringify(db))
        )
}

const idOf = (result: unknown): string => (result as { id: string }).id
const layoutNames = (store: Store<{ gui: GuiState }>) =>
    resolveNamedLayouts(store.state.gui.dashboard.namedLayouts).layouts.map((layout) => layout.name)
const activeId = (store: Store<{ gui: GuiState }>) =>
    resolveNamedLayouts(store.state.gui.dashboard.namedLayouts).activeId

beforeEach(() => {
    socket = layoutSocket((key) => (mounted?.state.gui as unknown as Record<string, unknown> | undefined)?.[key])
    emit = socket.sent
    setSocket(socket as unknown as WebSocketClient)
})

describe('named dashboard layouts', () => {
    it('starts with the stored arrangement as the only layout, without writing anything', () => {
        const store = createStore((state) => (state.dashboard.desktopLayout1 = [panel('macros')]))

        expect(resolveNamedLayouts(store.state.gui.dashboard.namedLayouts)).toEqual({
            activeId: 'default',
            layouts: [{ id: 'default', name: '', order: 0 }],
        })
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('macros')])
        expect(emit).not.toHaveBeenCalled()
    })

    it('saves the current arrangement as a new layout and makes it active', async () => {
        const store = createStore((state) => (state.dashboard.desktopLayout1 = [panel('macros')]))
        const id = idOf(await store.dispatch('gui/createDashboardLayout', { name: ' Calibration ' }))

        expect(layoutNames(store)).toEqual(['', 'Calibration'])
        expect(activeId(store)).toBe(id)
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('macros')])
    })

    it('keeps the arrangement of each layout when switching back and forth', async () => {
        const store = createStore((state) => (state.dashboard.desktopLayout1 = [panel('macros')]))
        const id = idOf(await store.dispatch('gui/createDashboardLayout', { name: 'Calibration' }))

        await store.dispatch('gui/saveSetting', { name: 'dashboard.desktopLayout1', value: [panel('webcam')] })
        await store.dispatch('gui/saveSetting', {
            name: 'dashboard.stateLayouts.printing.desktopLayout1',
            value: [panel('temperature')],
        })
        await store.dispatch('gui/setDashboardPanelDensity', { name: 'macros', density: 'compact' })
        await store.dispatch('gui/setDashboardColumnWidths', { viewport: 'desktop', widths: [8, 16] })

        await store.dispatch('gui/switchDashboardLayout', 'default')
        expect(activeId(store)).toBe('default')
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('macros')])
        expect(store.state.gui.dashboard.stateLayouts.printing).toEqual({})
        expect(store.state.gui.dashboard.panelDensity).toEqual({})
        expect(store.state.gui.dashboard.columns?.desktop).toEqual({ count: 2, widths: [10, 14] })

        await store.dispatch('gui/switchDashboardLayout', id)
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('webcam')])
        expect(store.state.gui.dashboard.stateLayouts.printing).toEqual({ desktopLayout1: [panel('temperature')] })
        expect(store.state.gui.dashboard.panelDensity).toEqual({ macros: 'compact' })
        expect(store.state.gui.dashboard.columns?.desktop).toEqual({ count: 2, widths: [8, 16] })
    })

    it('writes the same data to the database as to the store', async () => {
        const store = createStore()
        const id = idOf(await store.dispatch('gui/createDashboardLayout', { name: 'Calibration' }))
        await store.dispatch('gui/saveSetting', {
            name: 'dashboard.stateLayouts.printing.desktopLayout1',
            value: [panel('temperature')],
        })
        await store.dispatch('gui/switchDashboardLayout', 'default')
        await store.dispatch('gui/renameDashboardLayout', { id, name: 'Farm glance' })

        const live = JSON.parse(JSON.stringify(store.state.gui.dashboard))

        expect(stored('dashboard.namedLayouts')).toEqual(live.namedLayouts)
        expect(stored('dashboard.stateLayouts.printing')).toEqual({})
        expect(stored('dashboard.desktopLayout1')).toEqual(live.desktopLayout1)
        expect(stored(`dashboard.namedLayouts.items.${id}.snapshot.stateLayouts.printing`)).toEqual({
            desktopLayout1: [panel('temperature')],
        })
    })

    it('ignores a switch to the active or to an unknown layout', async () => {
        const store = createStore()
        await store.dispatch('gui/switchDashboardLayout', 'default')
        await store.dispatch('gui/switchDashboardLayout', 'gone')

        expect(emit).not.toHaveBeenCalled()
    })

    it('falls back to the default arrangement when the stored layout is corrupt', async () => {
        const store = createStore((state) => {
            state.dashboard.desktopLayout1 = [panel('macros')]
            state.dashboard.namedLayouts = {
                active: 'a',
                items: {
                    a: { name: 'A', order: 0 },
                    b: { name: 'B', order: 1, snapshot: { panels: { desktopLayout1: 'broken' }, columns: 7 } },
                    c: { name: 'C', order: 2 },
                },
            }
        })
        const defaults = getDefaultState().dashboard

        await store.dispatch('gui/switchDashboardLayout', 'b')
        expect(store.state.gui.dashboard.desktopLayout1).toEqual(defaults.desktopLayout1)
        expect(store.state.gui.dashboard.desktopLayout2).toEqual(defaults.desktopLayout2)

        await store.dispatch('gui/switchDashboardLayout', 'c')
        expect(store.state.gui.dashboard.mobileLayout).toEqual(defaults.mobileLayout)

        await store.dispatch('gui/switchDashboardLayout', 'a')
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('macros')])
    })

    it('numbers a name that is already used and refuses an empty one', async () => {
        const store = createStore()
        await store.dispatch('gui/createDashboardLayout', { name: 'Calibration' })
        await store.dispatch('gui/createDashboardLayout', { name: 'calibration' })
        expect(await store.dispatch('gui/createDashboardLayout', { name: '   ' })).toEqual({ refused: 'name' })
        expect(layoutNames(store)).toEqual(['', 'Calibration', 'calibration 2'])
    })

    it('duplicates a layout that is not active from its stored arrangement, without switching', async () => {
        const store = createStore((state) => (state.dashboard.desktopLayout1 = [panel('macros')]))
        const second = idOf(await store.dispatch('gui/createDashboardLayout', { name: 'Second' }))
        await store.dispatch('gui/saveSetting', { name: 'dashboard.desktopLayout1', value: [panel('webcam')] })

        const copy = idOf(
            await store.dispatch('gui/createDashboardLayout', {
                name: 'Copy',
                sourceId: 'default',
                activate: false,
            })
        )
        expect(activeId(store)).toBe(second)

        await store.dispatch('gui/switchDashboardLayout', copy)
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('macros')])
    })

    it('renames a layout, also the first one that was never stored', async () => {
        const store = createStore()
        await store.dispatch('gui/renameDashboardLayout', { id: 'default', name: 'Everyday' })
        await store.dispatch('gui/renameDashboardLayout', { id: 'default', name: '  ' })
        await store.dispatch('gui/renameDashboardLayout', { id: 'gone', name: 'Nope' })

        expect(layoutNames(store)).toEqual(['Everyday'])
        expect(activeId(store)).toBe('default')
    })

    it('refuses an empty name for a rename and keeps the name, as the Home layouts do', async () => {
        const store = createStore()

        expect(await store.dispatch('gui/renameDashboardLayout', { id: 'default', name: '   ' })).toBe('invalid')
        expect(layoutNames(store)).toEqual([''])
    })

    it('removes the new entry with an acknowledged delete when the switch that follows it is not acknowledged', async () => {
        vi.useFakeTimers()
        const store = createStore((state) => (state.dashboard.desktopLayout1 = [panel('macros')]))
        let dropped = false
        // The switch's pointer write (to the new layout, not the default one the create materializes) is dropped once.
        socket.dropWhere = (method, params) => {
            if (dropped || method !== 'server.database.post_item' || params.key !== 'dashboard.namedLayouts.active') {
                return false
            }
            if (params.value === 'default') return false
            dropped = true

            return true
        }

        const result = store.dispatch('gui/createDashboardLayout', { name: 'Calibration' })
        await vi.runAllTimersAsync()

        expect(await result).toEqual({ refused: 'unavailable' })
        expect(layoutNames(store)).toEqual([''])
        expect(activeId(store)).toBe('default')
        // The materialized entry of the default layout is put back too, so it is deleted as well: the new entry is one of them.
        const deleted = socket.emitAndWait.mock.calls
            .filter(([method]) => method === 'server.database.delete_item')
            .map(([, params]) => String(params.key))
        expect(deleted.filter((key) => key !== 'dashboard.namedLayouts.items.default')).toHaveLength(1)
        expect(deleted).toContainEqual(expect.stringMatching(/^dashboard\.namedLayouts\.items\.(?!default$)/))
        vi.useRealTimers()
    })

    it('puts the active pointer back to the previous layout, not the default, before removing a new one whose pointer write is not acknowledged', async () => {
        vi.useFakeTimers()
        const store = createStore((state) => (state.dashboard.desktopLayout1 = [panel('macros')]))
        // The previous active layout is a second one, so the default layout cannot stand in for the restore.
        const everyday = idOf(await store.dispatch('gui/createDashboardLayout', { name: 'Everyday' }))
        expect(activeId(store)).toBe(everyday)

        let dropped = false
        // The server never answers the pointer write to the new layout. It is dropped once.
        socket.dropWhere = (method, params) => {
            if (dropped || method !== 'server.database.post_item' || params.key !== 'dashboard.namedLayouts.active') {
                return false
            }
            if (params.value === everyday) return false
            dropped = true

            return true
        }
        const mark = emit.mock.calls.length

        const result = store.dispatch('gui/createDashboardLayout', { name: 'Calibration' })
        await vi.runAllTimersAsync()

        expect(await result).toEqual({ refused: 'unavailable' })
        expect(activeId(store)).toBe(everyday)
        expect(layoutNames(store)).toEqual(['', 'Everyday'])

        // The pointer is written back to the previous layout, and only then is the new entry removed.
        const calls = emit.mock.calls.slice(mark) as [string, { key?: string; value?: unknown }][]
        const restore = calls.findIndex(
            ([method, params]) =>
                method === 'server.database.post_item' &&
                params.key === 'dashboard.namedLayouts.active' &&
                params.value === everyday
        )
        const remove = calls.findIndex(([method]) => method === 'server.database.delete_item')
        expect(restore).toBeGreaterThan(-1)
        expect(remove).toBeGreaterThan(restore)
        vi.useRealTimers()
    })

    it('reports the layout as possibly inconsistent, not restored, when the put-back is not acknowledged either', async () => {
        vi.useFakeTimers()
        const store = createStore((state) => (state.dashboard.desktopLayout1 = [panel('macros')]))
        const everyday = idOf(await store.dispatch('gui/createDashboardLayout', { name: 'Everyday' }))
        const errors = vi.fn()
        vi.stubGlobal('window', { console: { error: errors } })
        let dropping = false
        // The first write of the switch is dropped, and so is every write after it, the put-back included.
        socket.dropWhere = (method, params) => {
            if (method === 'server.database.post_item' && params.key === 'dashboard.namedLayouts.active')
                dropping = true

            return dropping
        }

        const result = store.dispatch('gui/createDashboardLayout', { name: 'Calibration' })
        await vi.runAllTimersAsync()

        expect(await result).toEqual({ refused: 'inconsistent' })
        expect(errors).toHaveBeenCalledWith(expect.stringContaining('not restored'))
        expect(activeId(store)).toBe(everyday)
        vi.unstubAllGlobals()
        vi.useRealTimers()
    })

    it('does not report a switch saved when a write in its middle is dropped, and puts the pointer and panels back', async () => {
        vi.useFakeTimers()
        const store = createStore((state) => (state.dashboard.desktopLayout1 = [panel('macros')]))
        const other = idOf(await store.dispatch('gui/createDashboardLayout', { name: 'Other' }))
        await store.dispatch('gui/switchDashboardLayout', 'default')
        const before = JSON.parse(JSON.stringify(store.state.gui.dashboard))
        // The third write of the switch is dropped, after the outgoing layout and the pointer have been written.
        let sent = 0
        socket.dropWhere = () => {
            sent += 1

            return sent === 4
        }

        const result = store.dispatch('gui/switchDashboardLayout', other)
        await vi.runAllTimersAsync()

        expect(await result).toBe('unavailable')
        expect(store.state.gui.dashboard.namedLayouts).toEqual(before.namedLayouts)
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('macros')])
        // The result is 'unavailable', not 'inconsistent': every put-back was acknowledged, the last pointer write included.
        const pointerWrites = socket.emitAndWait.mock.calls.filter(
            ([method, params]) =>
                method === 'server.database.post_item' && params.key === 'dashboard.namedLayouts.active'
        )
        expect(pointerWrites.at(-1)?.[1].value).toBe('default')
        vi.useRealTimers()
    })

    it('removes the new entry, then lets a store bug surface as a rejection', async () => {
        let armed = false
        const store = new Vuex.Store({
            modules: {
                gui: {
                    namespaced: true,
                    state: getDefaultState(),
                    actions,
                    mutations: {
                        ...mutations,
                        // A programming error in the store, thrown from the commit rather than from the socket.
                        replaceSetting(state: GuiState, payload: { name: string; value: unknown }) {
                            if (armed && payload.name === 'dashboard.namedLayouts.active') {
                                throw new TypeError('store bug')
                            }
                            ;(mutations.replaceSetting as unknown as (s: GuiState, p: unknown) => void)(state, payload)
                        },
                    },
                },
            },
        }) as unknown as Store<{ gui: GuiState }>
        mounted = store
        await store.dispatch('gui/createDashboardLayout', { name: 'Everyday' })
        armed = true
        const mark = emit.mock.calls.length

        await expect(store.dispatch('gui/createDashboardLayout', { name: 'Calibration' })).rejects.toThrow('store bug')
        // The entry the failed create wrote is removed even though the error is a bug, so it is not left orphaned.
        const deleted = emit.mock.calls.slice(mark).filter(([method]) => method === 'server.database.delete_item')
        expect(deleted).toHaveLength(1)
        expect(String((deleted[0][1] as { key: string }).key)).toMatch(/^dashboard\.namedLayouts\.items\.(?!default$)/)
    })

    it('refuses each layout change while the socket is closed, and writes nothing', async () => {
        const store = createStore((state) => (state.dashboard.desktopLayout1 = [panel('macros')]))
        const other = idOf(await store.dispatch('gui/createDashboardLayout', { name: 'Other' }))
        await store.dispatch('gui/switchDashboardLayout', 'default')
        const mark = emit.mock.calls.length
        socket.closed = true

        expect(await store.dispatch('gui/createDashboardLayout', { name: 'Calibration' })).toEqual({
            refused: 'unavailable',
        })
        expect(await store.dispatch('gui/switchDashboardLayout', other)).toBe('unavailable')
        expect(await store.dispatch('gui/renameDashboardLayout', { id: 'default', name: 'Renamed' })).toBe(
            'unavailable'
        )
        expect(await store.dispatch('gui/deleteDashboardLayout', other)).toBe('unavailable')

        expect(emit.mock.calls.slice(mark)).toEqual([])
        expect(layoutNames(store)).toEqual(['', 'Other'])
        expect(activeId(store)).toBe('default')
    })

    it('puts back the panels of the active layout when a copy is not acknowledged part way through its switch', async () => {
        vi.useFakeTimers()
        const store = createStore((state) => (state.dashboard.desktopLayout1 = [panel('macros')]))
        const other = idOf(await store.dispatch('gui/createDashboardLayout', { name: 'Other' }))
        await store.dispatch('gui/replaceSetting', { name: 'dashboard.desktopLayout1', value: [panel('console')] })
        await store.dispatch('gui/switchDashboardLayout', 'default')
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('macros')])

        let dropped = false
        // The columns are written after the panels, and that one write is not acknowledged. Once only: the put-back is not.
        socket.dropWhere = (method, params) => {
            if (dropped || params.key !== 'dashboard.columns') return false
            dropped = true

            return true
        }

        const result = store.dispatch('gui/createDashboardLayout', { name: 'Copy', sourceId: other })
        await vi.runAllTimersAsync()

        expect(await result).toEqual({ refused: 'unavailable' })
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('macros')])
        expect(stored('dashboard.desktopLayout1')).toEqual([panel('macros')])
        expect(activeId(store)).toBe('default')
        expect(stored('dashboard.namedLayouts.active')).toBe('default')
        vi.useRealTimers()
    })

    it('numbers a new name that another layout already has', async () => {
        const store = createStore()
        const id = idOf(await store.dispatch('gui/createDashboardLayout', { name: 'Calibration', activate: false }))
        await store.dispatch('gui/renameDashboardLayout', { id: 'default', name: 'calibration' })
        await store.dispatch('gui/renameDashboardLayout', { id, name: 'Calibration' })

        expect(layoutNames(store)).toEqual(['calibration 2', 'Calibration'])
    })

    it('never deletes the last layout', async () => {
        const store = createStore()
        await store.dispatch('gui/deleteDashboardLayout', 'default')

        expect(layoutNames(store)).toEqual([''])
        expect(emit).not.toHaveBeenCalled()
    })

    it('switches to another layout when the active one is deleted', async () => {
        const store = createStore((state) => (state.dashboard.desktopLayout1 = [panel('macros')]))
        const id = idOf(await store.dispatch('gui/createDashboardLayout', { name: 'Calibration' }))
        await store.dispatch('gui/saveSetting', { name: 'dashboard.desktopLayout1', value: [panel('webcam')] })
        await store.dispatch('gui/deleteDashboardLayout', id)

        expect(layoutNames(store)).toEqual([''])
        expect(activeId(store)).toBe('default')
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('macros')])
        expect(stored(`dashboard.namedLayouts.items.${id}`)).toBeUndefined()
    })

    it('deletes a layout that is not active without touching the dashboard', async () => {
        const store = createStore()
        const id = idOf(await store.dispatch('gui/createDashboardLayout', { name: 'Calibration', activate: false }))
        const before = JSON.stringify(store.state.gui.dashboard.desktopLayout1)
        await store.dispatch('gui/deleteDashboardLayout', id)

        expect(layoutNames(store)).toEqual([''])
        expect(JSON.stringify(store.state.gui.dashboard.desktopLayout1)).toBe(before)
    })
})

describe('dashboard columns', () => {
    const names = (panels: GuiStateLayoutoption[] | undefined) => (panels ?? []).map((entry) => entry.name)

    it('moves the panels of a removed column into the last column that stays', async () => {
        const store = createStore()
        const before = getDefaultState().dashboard
        await store.dispatch('gui/setDashboardColumnCount', { viewport: 'widescreen', count: 2 })

        const dashboard = store.state.gui.dashboard
        expect(dashboard.columns?.widescreen).toEqual({ count: 2, widths: [10, 14] })
        expect(dashboard.widescreenLayout1).toEqual(before.widescreenLayout1)
        expect(names(dashboard.widescreenLayout2)).toEqual([
            ...names(before.widescreenLayout2),
            ...names(before.widescreenLayout3),
        ])
        expect(dashboard.widescreenLayout3).toEqual([])
    })

    it('adds an empty column and stores it under the next key', async () => {
        const store = createStore()
        await store.dispatch('gui/setDashboardColumnCount', { viewport: 'desktop', count: 3 })
        await store.dispatch('gui/saveSetting', { name: 'dashboard.desktopLayout3', value: [panel('miniconsole')] })

        expect(store.state.gui.dashboard.columns?.desktop).toEqual({ count: 3, widths: [8, 8, 8] })
        expect(store.state.gui.dashboard.desktopLayout3).toEqual([panel('miniconsole')])
    })

    it('ignores an unchanged count and refuses an unknown viewport or a count the viewport cannot have', async () => {
        const store = createStore()

        expect(await store.dispatch('gui/setDashboardColumnCount', { viewport: 'desktop', count: 2 })).toBe('saved')
        expect(await store.dispatch('gui/setDashboardColumnCount', { viewport: 'watch', count: 1 })).toBe('invalid')
        expect(await store.dispatch('gui/setDashboardColumnCount', { viewport: 'mobile', count: 3 })).toBe('invalid')
        expect(await store.dispatch('gui/setDashboardColumnCount', { viewport: 'desktop', count: 12 })).toBe('invalid')
        expect(await store.dispatch('gui/setDashboardColumnCount', { viewport: 'desktop', count: 1.5 })).toBe('invalid')
        expect(emit).not.toHaveBeenCalled()
    })

    it('reports a bad viewport as invalid and an edit that names an unknown action as invalid', async () => {
        const store = createStore()

        expect(
            await store.dispatch('gui/editDashboardLayout', {
                action: 'setDashboardColumnCount',
                payload: { viewport: 'watch', count: 2 },
            })
        ).toBe('invalid')
        expect(await store.dispatch('gui/editDashboardLayout', { action: 'noSuchAction', payload: {} })).toBe('invalid')
        expect(emit).not.toHaveBeenCalled()
    })

    it('rearranges the customized printer state layouts too', async () => {
        const store = createStore((state) => {
            state.dashboard.stateLayouts.printing = {
                widescreenLayout1: [panel('webcam')],
                widescreenLayout2: [panel('temperature')],
                widescreenLayout3: [panel('miniconsole'), panel('macros')],
            }
        })
        await store.dispatch('gui/setDashboardColumnCount', { viewport: 'widescreen', count: 2 })

        expect(store.state.gui.dashboard.stateLayouts.printing).toEqual({
            widescreenLayout1: [panel('webcam')],
            widescreenLayout2: [panel('temperature'), panel('miniconsole'), panel('macros')],
        })
        expect(store.state.gui.dashboard.stateLayouts.error).toEqual({})
        expect(stored('dashboard.stateLayouts.printing.widescreenLayout3')).toBeUndefined()
    })

    it('shows every panel exactly once after the column count changed', async () => {
        const store = createStore()
        await store.dispatch('gui/setDashboardColumnCount', { viewport: 'widescreen', count: 1 })

        const state = store.state.gui
        const moduleGetters: Record<string, unknown> = {
            getAllPossiblePanels: ['webcam', 'toolhead-control', 'temperature', 'miniconsole'],
            'webcams/getWebcams': [],
            'macros/getAllMacrogroups': [],
        }
        const call = (name: string) => (getters[name] as AnyFn)(state, moduleGetters, { gui: state }, {})
        moduleGetters.getDashboardLayout = call('getDashboardLayout')
        moduleGetters.getAllPanelsFromViewport = call('getAllPanelsFromViewport')
        moduleGetters.getPrintHeroShowsWebcam = call('getPrintHeroShowsWebcam')
        const getPanels = call('getPanels') as (viewport: string, column: number) => GuiStateLayoutoption[]

        expect(names(getPanels('widescreen', 1)).sort()).toEqual(
            ['webcam', 'toolhead-control', 'temperature', 'miniconsole'].sort()
        )
    })

    it('saves valid widths and ignores widths that do not fit', async () => {
        const store = createStore()
        await store.dispatch('gui/setDashboardColumnWidths', { viewport: 'desktop', widths: [12, 12] })
        expect(store.state.gui.dashboard.columns?.desktop).toEqual({ count: 2, widths: [12, 12] })

        await store.dispatch('gui/setDashboardColumnWidths', { viewport: 'desktop', widths: [10, 14] })
        expect(store.state.gui.dashboard.columns?.desktop).toEqual({ count: 2, widths: [10, 14] })
    })

    it('resets the columns of a viewport together with its idle layout', async () => {
        const store = createStore()
        await store.dispatch('gui/setDashboardColumnCount', { viewport: 'desktop', count: 3 })
        await store.dispatch('gui/saveSetting', { name: 'dashboard.desktopLayout3', value: [panel('miniconsole')] })
        await store.dispatch('gui/resetStateLayout', { layoutState: 'idle', viewport: 'desktop' })

        const defaults = getDefaultState().dashboard
        expect(store.state.gui.dashboard.columns?.desktop).toBeUndefined()
        expect(store.state.gui.dashboard.desktopLayout1).toEqual(defaults.desktopLayout1)
        expect(store.state.gui.dashboard.desktopLayout2).toEqual(defaults.desktopLayout2)
        expect(store.state.gui.dashboard.desktopLayout3).toEqual([])
    })
})

describe('deleting a macro group', () => {
    // A root store as the app has it: the gui module with its macros module nested under it, so the group's action reads
    // the root state, and the group is in the macros state.
    const groupStore = async (prepare: (state: GuiState) => void): Promise<Store<{ gui: GuiState }>> => {
        const { actions: macroActions } = await import('@/store/gui/macros/actions')
        const { mutations: macroMutations } = await import('@/store/gui/macros/mutations')
        const state = getDefaultState()
        prepare(state)

        const store = new Vuex.Store({
            modules: {
                gui: {
                    namespaced: true,
                    state,
                    actions,
                    mutations,
                    modules: {
                        macros: {
                            namespaced: true,
                            state: { mode: 'simple', hiddenMacros: [], macrogroups: { g1: {} } },
                            actions: macroActions,
                            mutations: macroMutations,
                        },
                    },
                },
            },
        }) as unknown as Store<{ gui: GuiState }>
        mounted = store

        return store
    }

    const withPanelInGroup = (state: GuiState) => {
        state.dashboard.desktopLayout3 = [panel('macrogroup_g1'), panel('webcam')]
        state.dashboard.stateLayouts.printing = { widescreenLayout4: [panel('macrogroup_g1')] }
        state.dashboard.panelDensity = { macrogroup_g1: 'compact' }
        state.dashboard.namedLayouts = {
            active: 'a',
            items: {
                a: { name: 'A', order: 0 },
                b: {
                    name: 'B',
                    order: 1,
                    snapshot: { panels: { widescreenLayout4: [panel('macrogroup_g1'), panel('macros')] } },
                },
                c: { name: 'C', order: 2, snapshot: { panels: { mobileLayout: [panel('webcam')] } } },
            },
        }
    }

    it('removes its panel from the dashboard with acknowledged writes, and removes the group after them', async () => {
        const store = await groupStore(withPanelInGroup)

        expect(await store.dispatch('gui/macros/groupDelete', 'g1')).toBe('saved')

        const dashboard = store.state.gui.dashboard
        expect(dashboard.desktopLayout3).toEqual([panel('webcam')])
        expect(dashboard.stateLayouts.printing.widescreenLayout4).toEqual([])
        expect(dashboard.panelDensity).toEqual({})
        expect(dashboard.namedLayouts?.items?.b?.snapshot).toEqual({
            panels: { widescreenLayout4: [panel('macros')] },
        })
        expect(dashboard.namedLayouts?.items?.c?.snapshot).toEqual({ panels: { mobileLayout: [panel('webcam')] } })
        expect(store.state.gui.macros?.macrogroups).toEqual({})

        expect(stored('dashboard.desktopLayout3')).toEqual([panel('webcam')])
        expect(stored('dashboard.namedLayouts.items.b.snapshot')).toEqual({
            panels: { widescreenLayout4: [panel('macros')] },
        })
        expect(socket.sent).toHaveBeenCalledWith('server.database.delete_item', {
            namespace: 'mainsail',
            key: 'macros.macrogroups.g1',
        })
    })

    it('shows the failure and leaves the dashboard and the group as they were when a removal is not acknowledged', async () => {
        vi.useFakeTimers()
        const store = await groupStore(withPanelInGroup)
        const before = JSON.parse(JSON.stringify(store.state.gui.dashboard))
        let dropped = false
        // The snapshot of the second named layout is dropped, once. The writes before it are acknowledged, so they are put back.
        socket.dropWhere = (method, params) => {
            if (dropped || method !== 'server.database.post_item') return false
            if (params.key !== 'dashboard.namedLayouts.items.b') return false
            dropped = true

            return true
        }

        const result = store.dispatch('gui/macros/groupDelete', 'g1')
        await vi.runAllTimersAsync()

        expect(await result).toBe('unavailable')
        expect(store.state.gui.dashboard).toEqual(before)
        expect(store.state.gui.macros?.macrogroups).toHaveProperty('g1')
        expect(socket.sent).not.toHaveBeenCalledWith('server.database.delete_item', {
            namespace: 'mainsail',
            key: 'macros.macrogroups.g1',
        })
        vi.useRealTimers()
    })

    it('refuses the group delete, with no write sent, when the dashboard cannot be read for the sync', async () => {
        const store = await groupStore(withPanelInGroup)
        const before = JSON.parse(JSON.stringify(store.state.gui.dashboard))
        // The dashboard read that the delete starts with fails. The socket stays open, so the writes would be sent.
        const answer = socket.emitAndWait.getMockImplementation() as (
            method: string,
            params: { key: string },
            options?: { timeout?: number }
        ) => Promise<unknown>
        socket.emitAndWait.mockImplementation(async (method, params, options) => {
            if (method === 'server.database.get_item' && params.key === 'dashboard') {
                throw { code: 500, message: 'connection lost' }
            }

            return answer(method, params, options)
        })

        expect(await store.dispatch('gui/macros/groupDelete', 'g1')).toBe('unavailable')
        expect(socket.sent.mock.calls.filter(([method]) => method !== 'server.database.get_item')).toEqual([])
        expect(store.state.gui.dashboard).toEqual(before)
        expect(store.state.gui.macros?.macrogroups).toHaveProperty('g1')
    })

    it('keeps every panel when a column-count change is queued before the group is deleted, and both report saved', async () => {
        const store = await groupStore((state) => {
            state.dashboard.desktopLayout1 = [panel('a'), panel('macrogroup_g1')]
            state.dashboard.desktopLayout2 = [panel('b')]
        })

        // The change is queued first. The group's removal is planned when it runs, after the change is applied, so it does not
        // write the columns as they were before the change.
        const count = store.dispatch('gui/editDashboardLayout', {
            action: 'setDashboardColumnCount',
            payload: { viewport: 'desktop', count: 1 },
        })
        const removal = store.dispatch('gui/macros/groupDelete', 'g1')

        expect(await count).toBe('saved')
        expect(await removal).toBe('saved')
        expect(store.state.gui.dashboard.desktopLayout1).toEqual([panel('a'), panel('b')])
        expect(stored('dashboard.desktopLayout1')).toEqual([panel('a'), panel('b')])
        expect(store.state.gui.macros?.macrogroups).toEqual({})
    })

    it('fails the delete, and leaves the dashboard and the group as they were, when the group removal is not acknowledged', async () => {
        vi.useFakeTimers()
        const store = await groupStore(withPanelInGroup)
        const dashboardBefore = JSON.parse(JSON.stringify(store.state.gui.dashboard))
        const groupsBefore = JSON.parse(JSON.stringify(store.state.gui.macros?.macrogroups))
        let dropped = false
        socket.dropWhere = (method, params) => {
            if (dropped || method !== 'server.database.delete_item' || params.key !== 'macros.macrogroups.g1')
                return false
            dropped = true

            return true
        }

        const result = store.dispatch('gui/macros/groupDelete', 'g1')
        await vi.runAllTimersAsync()

        expect(await result).toBe('unavailable')
        expect(store.state.gui.dashboard).toEqual(dashboardBefore)
        expect(store.state.gui.macros?.macrogroups).toEqual(groupsBefore)
        vi.useRealTimers()
    })

    it('treats the delete of a density that another device already removed as done, when a read confirms it is gone', async () => {
        const store = await groupStore(withPanelInGroup)
        type Answer = (method: string, params: { key: string }, options?: { timeout?: number }) => Promise<unknown>
        const answer = socket.emitAndWait.getMockImplementation() as Answer
        socket.emitAndWait.mockImplementation(async (method, params, options) => {
            // Another device removed the density after this session read the dashboard, so the server answers the delete with 404.
            if (method === 'server.database.delete_item' && params.key === 'dashboard.panelDensity.macrogroup_g1') {
                Vue.delete(store.state.gui.dashboard.panelDensity as Record<string, unknown>, 'macrogroup_g1')
            }

            return answer(method, params, options)
        })

        expect(await store.dispatch('gui/macros/groupDelete', 'g1')).toBe('saved')
        expect(socket.emitAndWait).toHaveBeenCalledWith(
            'server.database.delete_item',
            { namespace: 'mainsail', key: 'dashboard.panelDensity.macrogroup_g1' },
            expect.anything()
        )
        expect(store.state.gui.dashboard.panelDensity).toEqual({})
        expect(store.state.gui.macros?.macrogroups).toEqual({})
    })

    it('removes a group with no panel on the dashboard, without writing to the dashboard', async () => {
        const store = await groupStore(() => {})

        expect(await store.dispatch('gui/macros/groupDelete', 'g1')).toBe('saved')

        const dashboardWrites = socket.sent.mock.calls.filter(([, params]) =>
            String(params.key).startsWith('dashboard.')
        )
        expect(dashboardWrites).toEqual([])
        expect(store.state.gui.macros?.macrogroups).toEqual({})
        expect(socket.sent).toHaveBeenCalledWith('server.database.delete_item', {
            namespace: 'mainsail',
            key: 'macros.macrogroups.g1',
        })
    })
})
