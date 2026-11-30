import { getDefaultState } from './index'
import { MutationTree } from 'vuex'
import { ServerTimelapseState } from '@/store/server/timelapse/types'
import { set } from '@/plugins/reactivity'

export const mutations: MutationTree<ServerTimelapseState> = {
    reset(state) {
        Object.assign(state, getDefaultState())
    },

    setSettings(state, payload) {
        Object.keys(payload).forEach((key) => {
            if (key in state.settings && state.settings[key] !== payload[key]) set(state.settings, key, payload[key])
        })
    },

    setLastFrame(state, payload) {
        set(state.lastFrame, 'count', payload.count)
        set(state.lastFrame, 'file', payload.file)
    },

    setRenderStatus(state, payload) {
        set(state, 'rendering', {
            status: payload.status,
            progress: payload.progress ?? 0,
            filename: payload.filename ?? '',
        })
    },

    resetSnackbar(state) {
        set(state, 'rendering', {
            status: '',
            progress: 0,
            filename: '',
        })
    },
}
