import { getDefaultState } from './index'
import { MutationTree } from 'vuex'
import { GuiNotificationState } from './types'
import { set } from '@/plugins/reactivity'

export const mutations: MutationTree<GuiNotificationState> = {
    reset(state) {
        Object.assign(state, getDefaultState())
    },

    addDismiss(state, payload) {
        const dismiss = [...state.dismiss]
        dismiss.push(payload)

        set(state, 'dismiss', dismiss)
    },

    removeDismiss(state, payload) {
        const dismiss = [...state.dismiss]
        const index = dismiss.findIndex(
            (dismiss) =>
                dismiss.id === payload.id && dismiss.category === payload.category && dismiss.type === payload.type
        )
        if (index !== -1) dismiss.splice(index)

        set(state, 'dismiss', dismiss)
    },
}
