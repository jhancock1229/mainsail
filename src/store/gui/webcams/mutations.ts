import { getDefaultState } from './index'
import { MutationTree } from 'vuex'
import { GuiWebcamState } from '@/store/gui/webcams/types'
import { set } from '@/plugins/reactivity'

export const mutations: MutationTree<GuiWebcamState> = {
    reset(state) {
        Object.assign(state, getDefaultState())
    },

    initStore(state, payload) {
        set(state, 'webcams', payload)
    },
}
