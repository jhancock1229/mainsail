import { getDefaultState } from './index'
import { MutationTree } from 'vuex'
import { GuiPresetsState } from '@/store/gui/presets/types'
import { del, set } from '@/plugins/reactivity'

export const mutations: MutationTree<GuiPresetsState> = {
    reset(state) {
        Object.assign(state, getDefaultState())
    },

    initStore(state, payload) {
        if ('cooldownGcode' in payload.value) {
            set(state, 'cooldownGcode', payload.value.cooldownGcode)
            delete payload.value.cooldownGcode
        }

        set(state, 'presets', payload.value)
    },

    store(state, payload) {
        set(state.presets, payload.id, payload.values)
    },

    update(state, payload) {
        if (!(payload.id in state.presets)) return

        set(state.presets, payload.id, payload.values)
    },

    updateCooldownGcode(state, payload) {
        set(state, 'cooldownGcode', payload)
    },

    delete(state, payload) {
        if (payload in state.presets) {
            del(state.presets, payload)
        }
    },
}
