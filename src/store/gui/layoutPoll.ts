import { Store } from 'vuex'
import { RootState } from '@/store/types'
import { getDefaultState } from './index'
import { isLayoutActionRunning, readStoredSetting, withStoredValues } from './layoutSync'
import { dashboardEditBus } from '@/plugins/dashboardEditBus'
import { isRecord } from '@/plugins/helpers'
import { shellHomeEdit } from '@/plugins/shellHomeEdit'

export const LAYOUT_POLL_INTERVAL = 5_000

// `.layout-list` is in both settings tabs that edit layouts.
const BUSY_ELEMENTS = '.v-dialog.v-overlay--active, .v-menu.v-overlay--active, .layout-list'

const isBusy = (): boolean =>
    document.hidden ||
    dashboardEditBus.editing ||
    shellHomeEdit.editing ||
    isLayoutActionRunning() ||
    document.querySelector(BUSY_ELEMENTS) !== null

const pollSetting = async ({ commit, state }: Store<RootState>, key: 'dashboard' | 'shellHome'): Promise<void> => {
    const gui = state.gui
    if (gui === undefined || isBusy()) return

    const before = JSON.stringify(gui[key])
    const stored = await readStoredSetting(key)
    if (stored === null || (stored.value !== undefined && !isRecord(stored.value))) return
    // a local change made during the read is newer than the answer
    if (isBusy() || JSON.stringify(gui[key]) !== before) return

    const fresh = withStoredValues({ ...getDefaultState()[key] }, stored.value)
    // collapsed panels stay as they are in this window
    if ('nonExpandPanels' in fresh) fresh.nonExpandPanels = gui.dashboard.nonExpandPanels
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
