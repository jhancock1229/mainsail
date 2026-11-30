import { getDefaultState } from './index'
import { MutationTree } from 'vuex'
import { ServerJobQueueState, ServerJobQueueStateJob } from '@/store/server/jobQueue/types'
import { set } from '@/plugins/reactivity'

export const mutations: MutationTree<ServerJobQueueState> = {
    reset(state) {
        Object.assign(state, getDefaultState())
    },

    setQueuedJobs(state, payload: ServerJobQueueStateJob[]) {
        set(state, 'queued_jobs', payload)
    },

    setQueueState(state, payload: string) {
        set(state, 'queue_state', payload)
    },
}
