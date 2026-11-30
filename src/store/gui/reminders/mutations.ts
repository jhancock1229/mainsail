import { MutationTree } from 'vuex'
import { GuiRemindersState } from '@/store/gui/reminders/types'
import { getDefaultState } from './index'
import { del, set } from '@/plugins/reactivity'

export const mutations: MutationTree<GuiRemindersState> = {
    reset(state) {
        Object.assign(state, getDefaultState())
    },

    initStore(state, payload) {
        set(state, 'reminders', payload.value)
    },

    store(state, payload) {
        set(state.reminders, payload.id, payload.values)
    },

    update(state, payload) {
        if (payload.id in state.reminders) {
            const reminder = { ...state.reminders[payload.id] }
            Object.assign(reminder, payload)
            set(state.reminders, payload.id, reminder)
        }
    },

    delete(state, payload) {
        if (payload in state.reminders) {
            del(state.reminders, payload)
        }
    },
}
