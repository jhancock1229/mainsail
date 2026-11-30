import { getDefaultState } from './index'
import { MutationTree } from 'vuex'
import { ServerUpdateManagerState } from '@/store/server/updateManager/types'
import { getSocket } from '@/plugins/socket'
import { set } from '@/plugins/reactivity'

export const mutations: MutationTree<ServerUpdateManagerState> = {
    reset(state) {
        Object.assign(state, getDefaultState())
    },

    resetRepos(state) {
        set(state, 'git_repos', [])
        set(state, 'web_repos', [])
        set(state, 'system', {
            package_count: 0,
            package_list: [],
        })
    },

    storeGitRepo(state, payload) {
        const newGitRepos = [...state.git_repos]
        newGitRepos.push({ ...payload })

        set(state, 'git_repos', newGitRepos)
    },

    storeWebRepo(state, payload) {
        const newWebRepos = [...state.web_repos]
        newWebRepos.push({ ...payload })

        set(state, 'web_repos', newWebRepos)
    },

    updateSystem(state, payload) {
        const newSystem = { ...state.system }
        newSystem.package_count = payload.package_count
        newSystem.package_list = payload.package_list

        set(state, 'system', newSystem)
    },

    addUpdateResponse(state, payload) {
        if (state.updateResponse.application !== payload.application)
            set(state.updateResponse, 'application', payload.application)

        if (state.updateResponse.complete !== payload.complete) set(state.updateResponse, 'complete', payload.complete)

        if ('complete' in payload && payload.complete)
            getSocket().emit(
                'machine.update.status',
                { refresh: false },
                { action: 'server/updateManager/onUpdateStatus' }
            )

        state.updateResponse.messages.push({
            date: new Date(),
            message: payload.message,
        })
    },

    resetUpdateResponse(state) {
        set(state, 'updateResponse', {
            application: '',
            complete: true,
            messages: [],
        })
    },
}
