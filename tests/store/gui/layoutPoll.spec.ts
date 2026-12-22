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
// a value is taken over when two polls in a row read it
const twoPolls = async () => {
    await nextPoll()
    await nextPoll()
}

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
        await twoPolls()

        expect(gui().dashboard.desktopLayout1).toEqual(remoteDashboard().desktopLayout1)
        expect(gui().shellHome?.active).toBe('b')
        expect(commits).toEqual(['gui/replaceSetting', 'gui/replaceSetting'])
        expect(reads()).toEqual(['dashboard', 'shellHome', 'dashboard', 'shellHome'])

        await twoPolls()
        expect(reads()).toHaveLength(8)
        expect(commits).toHaveLength(2)
    })

    it('commits nothing after a change made in this window', async () => {
        await twoPolls()
        await store.dispatch('gui/createDashboardLayout', { name: 'Mine' })
        await store.dispatch('gui/createHomeLayout', { name: 'Mine' })
        commits.length = 0
        await twoPolls()

        expect(commits).toEqual([])
    })

    it('returns to the defaults when the stored layouts were removed', async () => {
        await twoPolls()
        database = {}
        await twoPolls()

        expect(gui().dashboard).toEqual(getDefaultState().dashboard)
        expect(gui().shellHome).toEqual(getDefaultState().shellHome)
    })

    it('leaves the collapsed panels of this window alone', async () => {
        const collapsed = { mobile: [], tablet: [], desktop: ['macros'], widescreen: [] }
        gui().dashboard.nonExpandPanels = collapsed
        database.dashboard = { nonExpandPanels: { desktop: ['webcam'] } }

        await twoPolls()
        expect(gui().dashboard.nonExpandPanels).toEqual(collapsed)
        expect(commits).toEqual(['gui/replaceSetting'])
    })

    it.each([
        ['a failed read', () => Promise.reject({ code: 500 })],
        ['a value that is not an object', () => Promise.resolve({ value: 'broken' })],
        ['a null value', () => Promise.resolve({ value: null })],
    ])('changes nothing after %s', async (_name, answer) => {
        await twoPolls()
        commits.length = 0
        socket.emitAndWait.mockImplementation(answer)
        await twoPolls()

        expect(reads()).toHaveLength(8)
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
        await twoPolls()
        expect(reads()).toEqual([])

        stop()
        await twoPolls()
        expect(gui().shellHome?.active).toBe('b')
    })

    it.each([
        ['a closed settings dialog that stays mounted', '<div class="v-dialog"><div class="layout-list"></div></div>'],
        ['a focused number field', '<input type="number" value="60">'],
    ])('does not wait for %s', async (_name, html) => {
        focus(html)
        await twoPolls()

        expect(gui().shellHome?.active).toBe('b')
    })

    describe('while another window switches the dashboard layout', () => {
        let old: GuiState['dashboard']
        let switched: unknown
        // the stored value before each write of the switch
        let steps: unknown[]

        beforeEach(async () => {
            await store.dispatch('gui/createDashboardLayout', { name: 'Other' })
            const other = gui().dashboard.namedLayouts?.active
            // every column differs, so that every write changes the stored value
            Object.entries(database.dashboard as object)
                .filter(([, value]) => Array.isArray(value))
                .forEach(([, panels]) => panels.reverse())
            await store.dispatch('gui/switchDashboardLayout', 'default')
            old = clone(gui().dashboard)

            steps = []
            socket.sent.mockImplementation(() => steps.push(clone(database.dashboard)))
            await store.dispatch('gui/switchDashboardLayout', other)
            switched = clone(database.dashboard)
            store.commit('gui/replaceSetting', { name: 'dashboard', value: clone(old) })
        })

        it('does not take over a read between two writes, so an edit after it is refused', async () => {
            const partial = steps.filter((step) => JSON.stringify(step) !== JSON.stringify(switched))
            expect(partial.length).toBeGreaterThan(10)

            for (const step of partial) {
                store.commit('gui/replaceSetting', { name: 'dashboard', value: clone(old) })
                database.dashboard = step
                await nextPoll()
                database.dashboard = clone(switched)
                await nextPoll()
                expect(gui().dashboard).toEqual(old)

                const edit = { action: 'setDashboardPanelDensity', payload: { name: 'webcam', density: 'compact' } }
                expect(await store.dispatch('gui/editDashboardLayout', edit)).toBe('stale')
            }
        })

        it('goes on with what an interrupted switch left stored', async () => {
            database.dashboard = clone(steps[5])
            await twoPolls()

            expect(gui().dashboard.namedLayouts).toEqual((steps[5] as GuiState['dashboard']).namedLayouts)
            expect(gui().dashboard.namedLayouts).not.toEqual(old.namedLayouts)
        })
    })

    it.each([
        ['a failed read', () => socket.emitAndWait.mockRejectedValueOnce({ code: 500 })],
        ['a skipped poll', () => startDashboardEdit('idle')],
    ])('forgets the last read after %s', async (_name, interrupt) => {
        await nextPoll()
        interrupt()
        await nextPoll()
        stopDashboardEdit()
        await nextPoll()
        expect(gui().dashboard.desktopLayout1).toEqual(getDefaultState().dashboard.desktopLayout1)

        await nextPoll()
        expect(gui().dashboard.desktopLayout1).toEqual(remoteDashboard().desktopLayout1)
    })

    it('drops an answer that arrives after an edit has started', async () => {
        await nextPoll()
        const answer = holdReads()
        await nextPoll()
        startDashboardEdit('idle')
        answer(remoteDashboard())
        await vi.advanceTimersByTimeAsync(0)

        expect(commits).toEqual([])
    })

    it('drops an answer that is older than a local change', async () => {
        await nextPoll()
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
        await twoPolls()
        expect(reads()).toEqual(['shellHome'])
        answerAction(remoteHome())
        await rename

        holdReads()
        await nextPoll()
        expect(await store.dispatch('gui/switchHomeLayout', 'b')).toBe('saved')
    })

    it('does not start a poll while one is unanswered', async () => {
        const answer = holdReads()
        await twoPolls()
        document.dispatchEvent(new Event('visibilitychange'))
        expect(reads()).toEqual(['dashboard'])

        answer(remoteDashboard())
        await vi.advanceTimersByTimeAsync(0)
        expect(reads()).toEqual(['dashboard', 'shellHome'])
    })

    it('still refuses an edit made on an older copy', async () => {
        startShellHomeEdit('idle')
        await twoPolls()

        const edit = { layoutId: 'default', edit: { kind: 'add', state: 'idle', index: 0, id: 'spool' } }
        expect(await store.dispatch('gui/saveHomeEdit', edit)).toBe('stale')
        expect(socket.sent).not.toHaveBeenCalled()
    })

    it('polls at once when the page becomes visible, and takes over what is the same one interval later', async () => {
        await nextPoll()
        await vi.advanceTimersByTimeAsync(LAYOUT_POLL_INTERVAL / 2)
        document.dispatchEvent(new Event('visibilitychange'))
        await vi.advanceTimersByTimeAsync(LAYOUT_POLL_INTERVAL - 1)
        expect(reads()).toHaveLength(4)
        expect(commits).toEqual([])

        await vi.advanceTimersByTimeAsync(1)
        expect(gui().shellHome?.active).toBe('b')
    })

    it('polls only when connected and loaded, and at once after a reconnect', async () => {
        store.state.socket.isConnected = false
        await twoPolls()
        store.state.socket.initializationList = ['gui/init']
        store.state.socket.isConnected = true
        await twoPolls()
        expect(reads()).toEqual([])

        store.state.socket.initializationList = []
        await vi.advanceTimersByTimeAsync(0)
        expect(reads()).toEqual(['dashboard', 'shellHome'])
    })
})
