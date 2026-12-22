// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStore as createVuexStore, Store, StoreOptions } from 'vuex'
import { startDashboardEdit, stopDashboardEdit } from '@/plugins/dashboardEditBus'
import { startShellHomeEdit, stopShellHomeEdit } from '@/plugins/shellHomeEdit'
import { setSocket } from '@/plugins/socket'
import type { WebSocketClient } from '@/plugins/webSocketClient'
import { getDefaultState } from '@/store/gui'
import { actions } from '@/store/gui/actions'
import { LAYOUT_POLL_INTERVAL, startLayoutPolling } from '@/store/gui/layoutPoll'
import { mutations } from '@/store/gui/mutations'
import type { GuiState } from '@/store/gui/types'
import type { RootState } from '@/store/types'
import { layoutSocket, type LayoutSocket } from './layoutSocket'

type PollStore = Store<{ gui: GuiState; socket: { isConnected: boolean; initializationList: string[] } }>

const remoteDashboard = () => ({ desktopLayout1: [{ name: 'webcam', visible: true }] })
const remoteHome = () => ({ active: 'b', items: { b: { name: 'B', order: 1 } } })

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))

let database: Record<string, unknown>
let socket: LayoutSocket
let store: PollStore
let commits: string[]
let hidden: boolean

const gui = (): GuiState => store.state.gui
const reads = (): string[] => socket.emitAndWait.mock.calls.map(([, params]) => params.key)
const nextPoll = () => vi.advanceTimersByTimeAsync(LAYOUT_POLL_INTERVAL)

const show = (html: string) => (document.body.innerHTML = html)
const focus = (html: string) => {
    show(html)
    ;(document.body.firstElementChild as HTMLElement).focus()
}

const holdReads = (): ((value: unknown) => void) => {
    let answer: (value: unknown) => void = () => {}
    socket.emitAndWait.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))

    return (value) => answer({ value })
}

beforeEach(() => {
    vi.useFakeTimers()
    hidden = false
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
    vi.spyOn(document, 'addEventListener')

    database = { dashboard: remoteDashboard(), shellHome: remoteHome() }
    socket = layoutSocket(
        (key) => database[key],
        (_method, { key, value }) => {
            const path = key.split('.')
            const last = path.pop() as string
            const target = path.reduce<Record<string, unknown>>(
                (node, part) => (node[part] ??= {}) as Record<string, unknown>,
                database
            )
            if (value === undefined) delete target[last]
            else target[last] = value
        }
    )
    setSocket(socket as unknown as WebSocketClient)

    store = createVuexStore({
        state: { socket: { isConnected: true, initializationList: [] } },
        modules: { gui: { namespaced: true, state: getDefaultState(), actions, mutations } },
    } as unknown as StoreOptions<RootState>) as unknown as PollStore
    commits = []
    store.subscribe(({ type }) => commits.push(type))
    startLayoutPolling(store as unknown as Store<RootState>)
})

afterEach(() => {
    vi.mocked(document.addEventListener).mock.calls.forEach(([type, listener]) =>
        document.removeEventListener(type, listener)
    )
    vi.restoreAllMocks()
    vi.useRealTimers()
    document.body.innerHTML = ''
    stopDashboardEdit()
    stopShellHomeEdit()
    setSocket(null)
})

describe('live layout sync', () => {
    it('takes over both layouts once and commits nothing while they stay the same', async () => {
        await nextPoll()

        expect(gui().dashboard.desktopLayout1).toEqual(remoteDashboard().desktopLayout1)
        expect(gui().shellHome?.active).toBe('b')
        expect(commits).toEqual(['gui/replaceSetting', 'gui/replaceSetting'])
        expect(reads()).toEqual(['dashboard', 'shellHome'])

        await nextPoll()
        expect(reads()).toHaveLength(4)
        expect(commits).toHaveLength(2)
    })

    it('commits nothing after a change made in this window', async () => {
        await nextPoll()
        await store.dispatch('gui/createDashboardLayout', { name: 'Mine' })
        await store.dispatch('gui/createHomeLayout', { name: 'Mine' })
        commits.length = 0
        await nextPoll()

        expect(commits).toEqual([])
    })

    it('returns to the defaults when the stored layouts were removed', async () => {
        await nextPoll()
        database = {}
        await nextPoll()

        expect(gui().dashboard).toEqual(getDefaultState().dashboard)
        expect(gui().shellHome).toEqual(getDefaultState().shellHome)
    })

    it('leaves the collapsed panels of this window alone', async () => {
        const collapsed = { mobile: [], tablet: [], desktop: ['macros'], widescreen: [] }
        gui().dashboard.nonExpandPanels = collapsed
        database.dashboard = { nonExpandPanels: { desktop: ['webcam'] } }

        await nextPoll()
        expect(gui().dashboard.nonExpandPanels).toEqual(collapsed)
        expect(commits).toEqual(['gui/replaceSetting'])
    })

    it.each([
        ['a failed read', () => Promise.reject({ code: 500 })],
        ['a value that is not an object', () => Promise.resolve({ value: 'broken' })],
        ['a null value', () => Promise.resolve({ value: null })],
    ])('changes nothing after %s', async (_name, answer) => {
        await nextPoll()
        commits.length = 0
        socket.emitAndWait.mockImplementation(answer)
        await nextPoll()

        expect(reads()).toHaveLength(4)
        expect(commits).toEqual([])
    })

    it.each([
        ['the dashboard is edited', () => startDashboardEdit('idle'), stopDashboardEdit],
        ['Home is edited', () => startShellHomeEdit('idle'), stopShellHomeEdit],
        ['a dialog is open', () => show('<div class="v-dialog v-overlay--active"></div>'), () => show('')],
        ['a menu is open', () => show('<div class="v-menu v-overlay--active"></div>'), () => show('')],
        [
            'the settings page shows layouts',
            () => show('<div class="shell-settings"><div class="layout-list"></div></div>'),
            () => show(''),
        ],
        ['a half-typed text has the focus', () => focus('<textarea>G1 X10</textarea>'), () => focus('<textarea>')],
        ['the page is hidden', () => (hidden = true), () => (hidden = false)],
    ])('waits while %s', async (_name, start, stop) => {
        start()
        await nextPoll()
        expect(reads()).toEqual([])

        stop()
        await nextPoll()
        expect(gui().shellHome?.active).toBe('b')
    })

    it.each([
        ['a closed settings dialog that stays mounted', '<div class="v-dialog"><div class="layout-list"></div></div>'],
        ['a focused checkbox', '<input type="checkbox" value="on">'],
        ['a focused select', '<input type="text" inputmode="none" value="Chosen">'],
    ])('does not wait for %s', async (_name, html) => {
        focus(html)
        await nextPoll()

        expect(gui().shellHome?.active).toBe('b')
    })

    it('never takes over a half-written layout switch, so an edit after it is refused', async () => {
        await store.dispatch('gui/createDashboardLayout', { name: 'Other' })
        const other = gui().dashboard.namedLayouts?.active
        await store.dispatch('gui/switchDashboardLayout', 'default')
        const old = clone(gui().dashboard)

        const steps: unknown[] = []
        socket.sent.mockImplementation(() => steps.push(clone(database.dashboard)))
        await store.dispatch('gui/switchDashboardLayout', other)
        const switched = clone(database.dashboard)
        expect(steps.length).toBeGreaterThan(10)

        for (const step of steps) {
            store.commit('gui/replaceSetting', { name: 'dashboard', value: clone(old) })
            database.dashboard = step
            await nextPoll()
            expect(gui().dashboard).toEqual(old)

            database.dashboard = clone(switched)
            const edit = { action: 'setDashboardPanelDensity', payload: { name: 'webcam', density: 'compact' } }
            expect(await store.dispatch('gui/editDashboardLayout', edit)).toBe('stale')
        }
    })

    it('drops an answer that arrives after an edit has started', async () => {
        const answer = holdReads()
        await nextPoll()
        startDashboardEdit('idle')
        answer(remoteDashboard())
        await vi.advanceTimersByTimeAsync(0)

        expect(commits).toEqual([])
    })

    it('drops an answer that is older than a local change', async () => {
        const answer = holdReads()
        await nextPoll()
        store.commit('gui/saveSetting', { name: 'dashboard.showLayoutBar', value: false })
        answer(remoteDashboard())
        await vi.advanceTimersByTimeAsync(0)

        expect(gui().dashboard.showLayoutBar).toBe(false)
        expect(gui().dashboard.desktopLayout1).toEqual(getDefaultState().dashboard.desktopLayout1)
    })

    it('waits for a running layout action, and an action never waits for a poll', async () => {
        const answerAction = holdReads()
        const rename = store.dispatch('gui/renameHomeLayout', { id: 'b', name: 'C' })
        await nextPoll()
        expect(reads()).toEqual(['shellHome'])
        answerAction(remoteHome())
        await rename

        holdReads()
        await nextPoll()
        expect(await store.dispatch('gui/switchHomeLayout', 'b')).toBe('saved')
    })

    it('does not start a poll while one is unanswered', async () => {
        const answer = holdReads()
        await nextPoll()
        await nextPoll()
        expect(reads()).toEqual(['dashboard'])

        answer(remoteDashboard())
        await vi.advanceTimersByTimeAsync(0)
        expect(reads()).toEqual(['dashboard', 'shellHome'])
    })

    it('still refuses an edit made on an older copy', async () => {
        startShellHomeEdit('idle')
        await nextPoll()

        const edit = { layoutId: 'default', edit: { kind: 'add', state: 'idle', index: 0, id: 'spool' } }
        expect(await store.dispatch('gui/saveHomeEdit', edit)).toBe('stale')
        expect(socket.sent).not.toHaveBeenCalled()
    })

    it('polls at once when the page becomes visible', async () => {
        document.dispatchEvent(new Event('visibilitychange'))
        await vi.advanceTimersByTimeAsync(0)

        expect(gui().shellHome?.active).toBe('b')
    })

    it('polls only when connected and loaded, and at once after a reconnect', async () => {
        store.state.socket.isConnected = false
        await nextPoll()
        store.state.socket.initializationList = ['gui/init']
        store.state.socket.isConnected = true
        await nextPoll()
        expect(reads()).toEqual([])

        store.state.socket.initializationList = []
        await vi.advanceTimersByTimeAsync(0)
        expect(gui().shellHome?.active).toBe('b')
    })
})
