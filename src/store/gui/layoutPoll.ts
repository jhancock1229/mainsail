import { Store } from 'vuex'
import { GuiStateDashboard } from '@/store/gui/types'
import { RootState } from '@/store/types'
import { getDefaultState } from './index'
import { isLayoutActionRunning, readStoredSetting, withStoredValues } from './layoutSync'
import { dashboardEditBus } from '@/plugins/dashboardEditBus'
import { isRecord } from '@/plugins/helpers'
import { shellHomeEdit } from '@/plugins/shellHomeEdit'

export const LAYOUT_POLL_INTERVAL = 3_000

// The new interface edits layouts on a settings page, not in a dialog.
const BUSY_ELEMENTS = '.v-dialog.v-overlay--active, .v-menu.v-overlay--active, .shell-settings .layout-list'

const isTyping = (): boolean =>
    document.activeElement instanceof HTMLTextAreaElement && document.activeElement.value !== ''

const isBusy = (): boolean =>
    document.hidden ||
    dashboardEditBus.editing ||
    shellHomeEdit.editing ||
    isLayoutActionRunning() ||
    isTyping() ||
    document.querySelector(BUSY_ELEMENTS) !== null

const isReady = (state: RootState): boolean =>
    state.socket?.isConnected === true && state.socket.initializationList.length === 0

const pollSetting = async (
    { commit, state }: Store<RootState>,
    key: 'dashboard' | 'shellHome',
    lastReads: Map<string, string>
): Promise<void> => {
    const lastRead = lastReads.get(key)
    lastReads.delete(key)

    const gui = state.gui
    if (gui === undefined || !isReady(state) || isBusy()) return

    const before = JSON.stringify(gui[key])
    const stored = await readStoredSetting(key)
    if (stored === null || (stored.value !== undefined && !isRecord(stored.value))) return
    // a local change made during the read is newer than the answer
    if (isBusy() || JSON.stringify(gui[key]) !== before) return

    // A layout switch is many writes: only a value read twice in a row is taken over, not the mix in between.
    const read = JSON.stringify(stored)
    lastReads.set(key, read)
    if (read !== lastRead) return

    const fresh = withStoredValues(getDefaultState()[key] as Partial<GuiStateDashboard>, stored.value)
    // collapsed panels stay as they are in this window
    if (key === 'dashboard') fresh.nonExpandPanels = gui.dashboard.nonExpandPanels
    if (JSON.stringify(fresh) !== before) commit('gui/replaceSetting', { name: key, value: fresh })
}

export const startLayoutPolling = (store: Store<RootState>): void => {
    const lastReads = new Map<string, string>()
    // undefined while a poll runs
    let timer: number | undefined

    // Timed from the last answer, so that two reads are a full interval apart.
    const schedule = (): void => {
        timer = window.setTimeout(poll, LAYOUT_POLL_INTERVAL)
    }
    const poll = async (): Promise<void> => {
        timer = undefined
        try {
            await pollSetting(store, 'dashboard', lastReads)
            await pollSetting(store, 'shellHome', lastReads)
        } finally {
            schedule()
        }
    }
    const pollNow = (): void => {
        if (timer === undefined) return

        window.clearTimeout(timer)
        lastReads.clear()
        poll()
    }

    schedule()
    document.addEventListener('visibilitychange', pollNow)
    store.watch(isReady, pollNow)
}
