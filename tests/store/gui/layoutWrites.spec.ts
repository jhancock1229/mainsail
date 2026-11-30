import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Vue from 'vue'
import { setSocket } from '@/plugins/socket'
import type { WebSocketClient } from '@/plugins/webSocketClient'
import Vuex, { Store } from 'vuex'
import { actions } from '@/store/gui/actions'
import { mutations } from '@/store/gui/mutations'
import { getDefaultState } from '@/store/gui'
import { resolveHomeLayouts } from '@/plugins/shellHomeLayout'
import { layoutNotice } from '@/plugins/layoutRefusals'
import { writeTogether } from '@/store/gui/layoutSync'
import type { GuiState } from '@/store/gui/types'
import { layoutSocket, type LayoutSocket, type LayoutWrite } from './layoutSocket'

Vue.use(Vuex)

type GuiStore = Store<{ gui: GuiState }>
type Answer = (method: string, params: LayoutWrite, options?: { timeout?: number }) => Promise<unknown>

const KEY = 'dashboard.panelDensity.webcam'
const DENSITY_EDIT = {
    action: 'setDashboardPanelDensity',
    payload: { name: 'webcam', density: 'compact' },
}

let database: Record<string, unknown>
let socket: LayoutSocket

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))

const read = (key: string): unknown =>
    key.split('.').reduce<unknown>((value, part) => (value as Record<string, unknown> | undefined)?.[part], database)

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

// Replaces how the socket answers the requests that match. Anything else is answered by the socket as it is.
const answerWhen = (
    matches: (method: string, params: LayoutWrite) => boolean,
    respond: () => Promise<unknown>
): void => {
    const answer = socket.emitAndWait.getMockImplementation() as Answer
    socket.emitAndWait.mockImplementation(async (method, params, options) => {
        if (matches(method, params)) return respond()

        return answer(method, params, options)
    })
}

// The first write that matches is held until the returned function is called, then it is answered as the socket answers.
const holdFirst = (matches: (key: string) => boolean): (() => void) => {
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
        release = resolve
    })
    const answer = socket.emitAndWait.getMockImplementation() as Answer
    let held = false
    socket.emitAndWait.mockImplementation(async (method, params, options) => {
        if (!held && method === 'server.database.post_item' && matches(params.key)) {
            held = true
            await gate
        }

        return answer(method, params, options)
    })

    return release
}

// Lets the queued work reach the socket.
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

const createStore = (prepare: (state: GuiState) => void = () => {}): GuiStore => {
    const state = getDefaultState()
    prepare(state)

    return new Vuex.Store({
        modules: { gui: { namespaced: true, state, actions, mutations } },
    }) as unknown as GuiStore
}

beforeEach(() => {
    database = {}
    socket = layoutSocket(read, (method, params) => {
        if (method === 'server.database.post_item') write(params.key, params.value)
        if (method === 'server.database.delete_item') write(params.key, undefined)
    })
    setSocket(socket as unknown as WebSocketClient)
})

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

describe('a write that the server refuses after it was sent', () => {
    it('puts back a key that was not stored with a 404 delete, and reports the write unavailable, not inconsistent', async () => {
        database.shellHome = {
            active: 'a',
            items: { a: { name: 'A', order: 0, layout: { actions: ['macros', 'speed', 'console', 'limits'] } } },
        }
        // The screen holds the same active layout as the server, so the read on the edit's start does not report a change.
        const store = createStore(
            (state) => (state.shellHome = { active: 'a', showMenu: true, items: { a: { name: 'A', order: 0 } } })
        )
        // The first write of the reset is refused. Its state was not stored, so putting it back is a delete of a nested key that
        // is missing: the socket answers that with 404, as Moonraker does, which is the state the rollback wants.
        const refused = 'shellHome.items.a.layout.states.printing'
        answerWhen(
            (method, params) => method === 'server.database.post_item' && params.key === refused,
            () => Promise.reject(new Error('WebSocket connection lost'))
        )
        const errors = vi.fn()
        vi.stubGlobal('window', { console: { error: errors } })

        const result = await store.dispatch('gui/resetHomeArrangement', { layoutId: 'a', edit: 'printing' })

        expect(result).toBe('unavailable')
        expect(errors).not.toHaveBeenCalled()
        expect(read(refused)).toBeUndefined()
        const local = store.state.gui.shellHome as unknown as {
            items: Record<string, { layout?: { states?: unknown } }>
        }
        expect(local.items.a.layout?.states).toBeUndefined()
        expect(socket.emitAndWait).toHaveBeenCalledWith(
            'server.database.delete_item',
            { namespace: 'mainsail', key: refused },
            expect.anything()
        )
    })

    it('keeps a stored key when a delete of it is answered with 404: that is a failure, not a success', async () => {
        database.shellHome = {
            active: 'a',
            items: { a: { name: 'A', order: 0 }, b: { name: 'B', order: 1 } },
        }
        const store = createStore()
        answerWhen(
            (method, params) => method === 'server.database.delete_item' && params.key === 'shellHome.items.b',
            () => Promise.reject({ code: 404, message: 'Key not found' })
        )

        const result = await store.dispatch('gui/deleteHomeLayout', 'b')

        expect(result).toBe('unavailable')
        expect(resolveHomeLayouts(store.state.gui.shellHome).layouts.map((entry) => entry.id)).toEqual(['a', 'b'])
        expect(read('shellHome.items.b')).toEqual({ name: 'B', order: 1 })
    })
})

describe('two Home changes made before the first is saved', () => {
    it('keeps both removals, so neither block comes back', async () => {
        const store = createStore()
        // The first write of the first change is held, so the second change is made before it is acknowledged.
        const release = holdFirst((key) => key.startsWith('shellHome.'))

        const first = store.dispatch('gui/saveHomeEdit', {
            layoutId: 'default',
            edit: { kind: 'remove', state: 'printing', index: 2, id: 'spool' },
        })
        const second = store.dispatch('gui/saveHomeEdit', {
            layoutId: 'default',
            edit: { kind: 'remove', state: 'printing', index: 2, id: 'events' },
        })
        await settle()
        release()

        expect(await first).toBe('saved')
        expect(await second).toBe('saved')
        const blocks = resolveHomeLayouts(store.state.gui.shellHome).layouts[0].layout.states.printing[2].blocks
        expect(blocks).toEqual(['heat'])
        const stored = read('shellHome.items.default.layout.states.printing') as { blocks: string[] }[]
        expect(stored[2].blocks).toEqual(['heat'])
    })

    it('refuses a change that does not fit the layout as it is when the change is applied', async () => {
        const store = createStore()

        expect(
            await store.dispatch('gui/saveHomeEdit', {
                layoutId: 'default',
                edit: { kind: 'replace', state: 'printing', index: 0, from: 'job', to: 'heat' },
            })
        ).toBe('invalid')
        expect(read('shellHome')).toBeUndefined()
    })
})

describe('dashboard edits report what the server acknowledged', () => {
    it('reports a dropped edit as a failure, not as saved, and leaves the local copy unchanged', async () => {
        vi.useFakeTimers()
        const store = createStore()
        socket.dropWhere = (method, params) => method === 'server.database.post_item' && params.key === KEY

        const result = store.dispatch('gui/editDashboardLayout', DENSITY_EDIT)
        await vi.runAllTimersAsync()

        expect(await result).toBe('unavailable')
        expect(store.state.gui.dashboard.panelDensity?.webcam).toBeUndefined()
    })

    it('reports a dropped column width as a failure, and keeps the widths it had', async () => {
        vi.useFakeTimers()
        const store = createStore()
        const before = store.state.gui.dashboard.columns?.desktop
        socket.dropWhere = (method, params) =>
            method === 'server.database.post_item' && params.key === 'dashboard.columns.desktop'

        const result = store.dispatch('gui/editDashboardLayout', {
            action: 'setDashboardColumnWidths',
            payload: { viewport: 'desktop', widths: [8, 16] },
        })
        await vi.runAllTimersAsync()

        expect(await result).toBe('unavailable')
        expect(store.state.gui.dashboard.columns?.desktop).toEqual(before)
    })

    it('refuses a dashboard edit while the socket is closed', async () => {
        const store = createStore()
        socket.closed = true

        expect(await store.dispatch('gui/editDashboardLayout', DENSITY_EDIT)).toBe('unavailable')
        expect(store.state.gui.dashboard.panelDensity?.webcam).toBeUndefined()
    })

    it('does not change the local copy while its write is pending, and changes it once the write is acknowledged', async () => {
        const store = createStore()
        const release = holdFirst((key) => key === KEY)

        const pending = store.dispatch('gui/editDashboardLayout', DENSITY_EDIT)
        await settle()

        expect(socket.emitAndWait).toHaveBeenCalledWith(
            'server.database.post_item',
            { namespace: 'mainsail', key: KEY, value: 'compact' },
            expect.anything()
        )
        expect(store.state.gui.dashboard.panelDensity?.webcam).toBeUndefined()

        release()

        expect(await pending).toBe('saved')
        expect(store.state.gui.dashboard.panelDensity?.webcam).toBe('compact')
        expect(read(KEY)).toBe('compact')
    })
})

describe('a write whose reply comes too late', () => {
    it('finds that the server holds the new value, puts it back, and reports unavailable', async () => {
        vi.useFakeTimers()
        const store = createStore()
        let lost = false
        // The server stores the write and its reply is lost. Once only: the put-back is answered.
        socket.loseReply = (method, params) => {
            if (lost || params.key !== KEY) return false
            lost = true

            return true
        }

        const result = store.dispatch('gui/editDashboardLayout', DENSITY_EDIT)
        await vi.runAllTimersAsync()

        expect(await result).toBe('unavailable')
        expect(read(KEY)).toBeUndefined()
        expect(store.state.gui.dashboard.panelDensity?.webcam).toBeUndefined()
    })

    it('finds that the server holds the old value, puts the write back, and reports unavailable', async () => {
        vi.useFakeTimers()
        const store = createStore()
        let dropped = false
        socket.dropWhere = (method, params) => {
            if (dropped || method !== 'server.database.post_item' || params.key !== KEY) return false
            dropped = true

            return true
        }

        const result = store.dispatch('gui/editDashboardLayout', DENSITY_EDIT)
        await vi.runAllTimersAsync()

        expect(await result).toBe('unavailable')
        expect(read(KEY)).toBeUndefined()
        expect(store.state.gui.dashboard.panelDensity?.webcam).toBeUndefined()
    })

    it('cannot read the key back, and reports unknown instead of saved or inconsistent', async () => {
        vi.useFakeTimers()
        const store = createStore()
        let dropped = false
        socket.dropWhere = (method, params) => {
            if (dropped || method !== 'server.database.post_item' || params.key !== KEY) return false
            dropped = true

            return true
        }
        answerWhen(
            (method, params) => method === 'server.database.get_item' && params.key === KEY,
            () => Promise.reject({ code: 500, message: 'connection lost' })
        )

        const result = store.dispatch('gui/editDashboardLayout', DENSITY_EDIT)
        await vi.runAllTimersAsync()

        expect(await result).toBe('unknown')
        expect(store.state.gui.dashboard.panelDensity?.webcam).toBeUndefined()
    })

    it('shows an unknown result as a failure to confirm, in the layout notices', () => {
        expect(layoutNotice('unknown')).toEqual({ level: 'error', key: 'Dashboard.Layouts.Unknown' })
        expect(layoutNotice({ refused: 'unknown' })).toEqual({ level: 'error', key: 'Dashboard.Layouts.Unknown' })
    })
})

describe('a Home edit is written to the layout it was made on', () => {
    it('refuses the edits made on a layout that another device deleted and replaced as active, and writes nothing to the active one', async () => {
        database.shellHome = { active: 'x', items: { x: { name: 'X', order: 0 }, y: { name: 'Y', order: 1 } } }
        const store = createStore(
            (state) =>
                (state.shellHome = {
                    active: 'x',
                    showMenu: true,
                    items: { x: { name: 'X', order: 0 }, y: { name: 'Y', order: 1 } },
                }) as unknown as GuiState['shellHome']
        )

        // Two edits are made on X before either is applied.
        const first = store.dispatch('gui/saveHomeEdit', {
            layoutId: 'x',
            edit: { kind: 'remove', state: 'idle', index: 2, id: 'last' },
        })
        const second = store.dispatch('gui/saveHomeEdit', {
            layoutId: 'x',
            edit: { kind: 'remove', state: 'idle', index: 2, id: 'spool' },
        })
        // Another device deletes X and makes Y active before the edits are applied.
        database.shellHome = { active: 'y', items: { y: { name: 'Y', order: 1 } } }

        expect(await first).toBe('stale')
        expect(await second).toBe('stale')
        expect(
            socket.sent.mock.calls.filter(([, params]) => String(params.key).startsWith('shellHome.items.y'))
        ).toEqual([])
        expect(read('shellHome.items.y.layout')).toBeUndefined()
    })
})

describe('a rollback that finds a value another device wrote', () => {
    const DENSITY_KEY = 'dashboard.panelDensity.webcam'
    const COLUMNS_KEY = 'dashboard.columns.desktop'
    const COLUMNS = [{ name: 'webcam', visible: true }]

    const context = (state: Record<string, unknown>) => ({ commit: vi.fn(), state })

    // Drops the first write to the key, so its reply is never sent. The write is not applied.
    const dropFirstWriteTo = (key: string): void => {
        let dropped = false
        socket.dropWhere = (method, params) => {
            if (dropped || method !== 'server.database.post_item' || params.key !== key) return false
            dropped = true

            return true
        }
    }

    // Every request for a write to the key, answered or not: an answer that replaces the socket's is still a request made.
    const writesTo = (key: string): string[] =>
        socket.emitAndWait.mock.calls
            .filter(([method, params]) => method !== 'server.database.get_item' && params.key === key)
            .map(([method]) => method)

    it('does not put back a key another device wrote while a delete was refused, and reports stale', async () => {
        database.dashboard = { panelDensity: { webcam: 'compact' } }
        const ctx = context({ dashboard: { panelDensity: { webcam: 'compact' } } })
        // The other device writes the key while this delete is answered 404: the confirming read sees its value.
        answerWhen(
            (method, params) => method === 'server.database.delete_item' && params.key === DENSITY_KEY,
            () => {
                write(DENSITY_KEY, 'OTHER')

                return Promise.reject({ code: 404, message: 'Key not found' })
            }
        )

        const outcome = await writeTogether(ctx, async (log) => {
            await log.set(COLUMNS_KEY, COLUMNS)
            await log.remove(DENSITY_KEY)
        })

        expect(outcome).toEqual({ failed: 'stale' })
        // The key is not written back: the only write to it is the refused delete.
        expect(writesTo(DENSITY_KEY)).toEqual(['server.database.delete_item'])
        expect(read(DENSITY_KEY)).toBe('OTHER')
        expect(ctx.commit).toHaveBeenCalledWith('replaceSetting', { name: DENSITY_KEY, value: 'OTHER' })
        // The key this operation wrote before is put back as usual.
        expect(read(COLUMNS_KEY)).toBeUndefined()
    })

    it('does not write a key whose read fails during the rollback, and reports unknown', async () => {
        vi.useFakeTimers()
        const ctx = context({})
        dropFirstWriteTo(COLUMNS_KEY)
        answerWhen(
            (method, params) => method === 'server.database.get_item' && params.key === COLUMNS_KEY,
            () => Promise.reject({ code: 500, message: 'connection lost' })
        )

        const outcome = writeTogether(ctx, (log) => log.set(COLUMNS_KEY, COLUMNS))
        await vi.runAllTimersAsync()

        expect(await outcome).toEqual({ failed: 'unknown' })
        expect(writesTo(COLUMNS_KEY)).toEqual(['server.database.post_item'])
    })

    it('reads a timed-out key that another client wrote as a third value, leaves it alone, and reports stale', async () => {
        vi.useFakeTimers()
        const ctx = context({})
        dropFirstWriteTo(DENSITY_KEY)
        // Between the timeout and the read, another client writes X. The read sees X, which is neither the old value nor the new.
        answerWhen(
            (method, params) => method === 'server.database.get_item' && params.key === DENSITY_KEY,
            () => {
                write(DENSITY_KEY, 'X')

                return Promise.resolve({ namespace: 'mainsail', key: DENSITY_KEY, value: 'X' })
            }
        )

        const outcome = writeTogether(ctx, (log) => log.set(DENSITY_KEY, 'compact'))
        await vi.runAllTimersAsync()

        expect(await outcome).toEqual({ failed: 'stale' })
        expect(writesTo(DENSITY_KEY)).toEqual(['server.database.post_item'])
        expect(read(DENSITY_KEY)).toBe('X')
    })

    // The guarantee writeTogether cites: the server answers a connection's requests in the order it received them. A write that
    // lands after its timeout therefore lands before the read sent after it is answered, and the read sees it.
    it('reads a lost write that lands after its timeout, before the read that follows it, as landed, and reports unavailable', async () => {
        vi.useFakeTimers()
        const ctx = context({})
        dropFirstWriteTo(DENSITY_KEY)
        // The lost write is applied when the read reaches the server, after the timeout and before the read is answered.
        answerWhen(
            (method, params) => method === 'server.database.get_item' && params.key === DENSITY_KEY,
            () => {
                write(DENSITY_KEY, 'compact')

                return Promise.resolve({ namespace: 'mainsail', key: DENSITY_KEY, value: 'compact' })
            }
        )

        const outcome = writeTogether(ctx, (log) => log.set(DENSITY_KEY, 'compact'))
        await vi.runAllTimersAsync()

        expect(await outcome).toEqual({ failed: 'unavailable' })
        // The landed value is put back: the key was absent before the operation.
        expect(read(DENSITY_KEY)).toBeUndefined()
        expect(ctx.commit).toHaveBeenLastCalledWith('deleteSetting', { name: DENSITY_KEY })
    })

    it('rolls back a timed-out write when its read fails once and every put-back is acknowledged, and reports unavailable', async () => {
        vi.useFakeTimers()
        const store = createStore()
        dropFirstWriteTo(DENSITY_KEY)
        // Only the first read of the key fails. The read made for the rollback succeeds.
        let failed = false
        const answer = socket.emitAndWait.getMockImplementation() as Answer
        socket.emitAndWait.mockImplementation(async (method, params, options) => {
            if (!failed && method === 'server.database.get_item' && params.key === DENSITY_KEY) {
                failed = true
                throw { code: 500, message: 'connection lost' }
            }

            return answer(method, params, options)
        })

        const result = store.dispatch('gui/editDashboardLayout', DENSITY_EDIT)
        await vi.runAllTimersAsync()

        expect(await result).toBe('unavailable')
        expect(read(DENSITY_KEY)).toBeUndefined()
        expect(store.state.gui.dashboard.panelDensity?.webcam).toBeUndefined()
    })
})

describe("a Home edit refused after this device's own queued change", () => {
    it('reports queued, and writes nothing to the layout, when a switch queued before the edit changed the layout it was made on', async () => {
        database.shellHome = {
            active: 'x',
            items: { x: { name: 'X', order: 0 }, y: { name: 'Y', order: 1 } },
        }
        const store = createStore(
            (state) =>
                (state.shellHome = {
                    active: 'x',
                    showMenu: true,
                    items: { x: { name: 'X', order: 0 }, y: { name: 'Y', order: 1 } },
                }) as unknown as GuiState['shellHome']
        )
        // The switch to Y is held until it is released, so the edit made on X is queued behind it.
        const release = holdFirst((key) => key === 'shellHome.active')

        const switching = store.dispatch('gui/switchHomeLayout', 'y')
        const editing = store.dispatch('gui/saveHomeEdit', {
            layoutId: 'x',
            edit: { kind: 'remove', state: 'idle', index: 2, id: 'last' },
        })
        await settle()
        release()

        expect(await switching).toBe('saved')
        expect(await editing).toBe('queued')
        expect(read('shellHome.items.x.layout')).toBeUndefined()
    })
})
