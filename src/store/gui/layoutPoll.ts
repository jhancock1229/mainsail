import { Store } from 'vuex'
import { GuiStateDashboard } from '@/store/gui/types'
import { RootState } from '@/store/types'
import { getDefaultState } from './index'
import { isLayoutActionRunning, readStoredSetting, withStoredValues } from './layoutSync'
import { dashboardEditBus } from '@/plugins/dashboardEditBus'
import { isRecord } from '@/plugins/helpers'
import { shellHomeEdit } from '@/plugins/shellHomeEdit'

export const LAYOUT_POLL_INTERVAL = 5_000

// The new interface edits layouts on a settings page, not in a dialog.
const BUSY_ELEMENTS = '.v-dialog.v-overlay--active, .v-menu.v-overlay--active, .shell-settings .layout-list'

// A moved panel loses its half-typed text. inputmode "none" is a select, which keeps its value and the focus.
const isTyping = (): boolean => {
    const field = document.activeElement as HTMLInputElement | null

    return field?.matches(':read-write:not([inputmode="none"])') === true && Boolean(field.value)
}

const isBusy = (): boolean =>
    document.hidden ||
    dashboardEditBus.editing ||
    shellHomeEdit.editing ||
    isLayoutActionRunning() ||
    isTyping() ||
    document.querySelector(BUSY_ELEMENTS) !== null

const pollSetting = async ({ commit, state }: Store<RootState>, key: 'dashboard' | 'shellHome'): Promise<void> => {
    const gui = state.gui
    if (gui === undefined || isBusy()) return

    const before = JSON.stringify(gui[key])
    const stored = await readStoredSetting(key)
    if (stored === null || (stored.value !== undefined && !isRecord(stored.value))) return
    // a local change made during the read is newer than the answer
    if (isBusy() || JSON.stringify(gui[key]) !== before) return

    const fresh = withStoredValues(getDefaultState()[key] as Partial<GuiStateDashboard>, stored.value)
    if (key === 'dashboard') {
        if (fresh.namedLayouts?.switching) return
        // collapsed panels stay as they are in this window
        fresh.nonExpandPanels = gui.dashboard.nonExpandPanels
    }
    if (JSON.stringify(fresh) !== before) commit('gui/replaceSetting', { name: key, value: fresh })
}

export const startLayoutPolling = (store: Store<RootState>): void => {
    let polling = false
    const isReady = (): boolean =>
        store.state.socket?.isConnected === true && store.state.socket.initializationList.length === 0
    const poll = async (): Promise<void> => {
        if (polling || !isReady()) return

        polling = true
        try {
            await pollSetting(store, 'dashboard')
            await pollSetting(store, 'shellHome')
        } finally {
            polling = false
        }
    }

    window.setInterval(poll, LAYOUT_POLL_INTERVAL)
    document.addEventListener('visibilitychange', poll)
    store.watch(isReady, poll)
}
