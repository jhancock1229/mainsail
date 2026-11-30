import { MutationTree } from 'vuex'
import { RootState } from './types'
import { set } from '@/plugins/reactivity'

export const mutations: MutationTree<RootState> = {
    setNaviDrawer(state, payload) {
        set(state, 'naviDrawer', payload)
        localStorage.setItem('naviDrawer', payload)
    },

    setInstancesDB(state, payload) {
        set(state, 'instancesDB', payload)
    },

    setConfigInstances(state, payload) {
        set(state, 'configInstances', payload)
    },
}
