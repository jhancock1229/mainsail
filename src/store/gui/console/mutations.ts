import { getDefaultState } from './index'
import { MutationTree } from 'vuex'
import { GuiConsoleState } from '@/store/gui/console/types'
import { del, set } from '@/plugins/reactivity'

export const mutations: MutationTree<GuiConsoleState> = {
    reset(state) {
        Object.assign(state, getDefaultState())
    },

    clear(state, payload) {
        set(state, 'cleared_since', payload.cleared_since)
    },

    filterStore(state, payload) {
        set(state.consolefilters, payload.id, payload.values)
    },

    filterUpdate(state, payload) {
        if (!(payload.id in state.consolefilters)) return

        const preset = { ...state.consolefilters[payload.id] }
        Object.assign(preset, payload.values)

        set(state.consolefilters, payload.id, preset)
    },

    filterDelete(state, payload) {
        if (!(payload in state.consolefilters)) return

        del(state.consolefilters, payload)
    },
}
