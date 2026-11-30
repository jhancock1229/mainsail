import { getDefaultState } from './index'
import { MutationTree } from 'vuex'
import { GuiGcodehistoryState } from '@/store/gui/gcodehistory/types'
import { set } from '@/plugins/reactivity'

export const mutations: MutationTree<GuiGcodehistoryState> = {
    reset(state) {
        Object.assign(state, getDefaultState())
    },

    updateHistory(state, payload) {
        set(state, 'entries', payload)
    },
}
