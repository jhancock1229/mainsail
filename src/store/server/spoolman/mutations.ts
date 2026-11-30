import { getDefaultState } from './index'
import { MutationTree } from 'vuex'
import { ServerSpoolmanState } from './types'
import { set } from '@/plugins/reactivity'

export const mutations: MutationTree<ServerSpoolmanState> = {
    reset(state) {
        Object.assign(state, getDefaultState())
    },

    setActiveSpoolId(state, payload) {
        set(state, 'active_spool_id', payload)
    },

    setActiveSpool(state, payload) {
        set(state, 'active_spool', payload)
    },

    setHealth(state, payload) {
        set(state, 'health', payload)
    },

    setInfo(state, payload) {
        set(state, 'info', payload)
    },

    setVendors(state, payload) {
        set(state, 'vendors', payload)
    },

    setSpools(state, payload) {
        set(state, 'spools', payload)
    },
}
