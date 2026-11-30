import { getDefaultState } from './index'
import { MutationTree } from 'vuex'
import { ServerSensorState } from '@/store/server/sensor/types'
import { set } from '@/plugins/reactivity'

export const mutations: MutationTree<ServerSensorState> = {
    reset(state) {
        Object.assign(state, getDefaultState())
    },

    setSensors(state, payload) {
        set(state, 'sensors', payload)
    },

    updateSensor(state, payload) {
        if (!(payload.key in state.sensors)) return

        set(state.sensors[payload.key], 'values', payload.value)
    },
}
