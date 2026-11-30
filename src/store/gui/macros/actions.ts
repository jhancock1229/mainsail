import { ActionTree } from 'vuex'
import { RootState } from '@/store/types'
import { panelRemovalWrites, planInOrder } from '@/store/gui/dashboardLayoutActions'
import { LayoutSaveResult } from '@/store/gui/layoutSync'
import { v4 as uuidv4 } from 'uuid'
import { GuiMacrosState } from '@/store/gui/macros/types'
import { GuiState } from '@/store/gui/types'
import { getSocket } from '@/plugins/socket'

export const actions: ActionTree<GuiMacrosState, RootState> = {
    reset({ commit }) {
        commit('reset')
    },

    saveSetting({ dispatch }, payload) {
        dispatch(
            'gui/saveSetting',
            {
                name: 'macros.' + payload.name,
                value: payload.value,
            },
            { root: true }
        )
    },

    groupUpload({ state }, id) {
        getSocket().emit('server.database.post_item', {
            namespace: 'mainsail',
            key: 'macros.macrogroups.' + id,
            value: state.macrogroups[id],
        })
    },

    async groupStore({ commit, dispatch }, payload) {
        const id = uuidv4()

        await commit('groupStore', { id, values: payload.values })
        await dispatch('groupUpload', id)

        return id
    },

    groupUpdate({ commit, dispatch }, payload) {
        commit('groupUpdate', payload)
        dispatch('groupUpload', payload.id)
    },

    addMacroToMacrogroup({ commit, dispatch }, payload) {
        commit('addMacroToMacrogroup', payload)
        dispatch('groupUpload', payload.id)
    },

    updateMacroFromMacrogroup({ commit, dispatch }, payload) {
        commit('updateMacroFromMacrogroup', payload)

        if (!payload.skipUpload) dispatch('groupUpload', payload.id)
    },

    removeMacroFromMacrogroup({ commit, dispatch }, payload) {
        commit('removeMacroFromMacrogroup', payload)
        dispatch('groupUpload', payload.id)
    },

    // The panels that hold the group are removed from the dashboard, and the group is removed, as one acknowledged plan. The
    // plan runs in the dashboard queue, after the dashboard is synced, so it is planned from what is stored when it runs. A write
    // that is not acknowledged puts every write back, the group included, and the caller shows the result.
    groupDelete({ commit, rootState }, id: string): Promise<LayoutSaveResult> {
        const context = {
            state: rootState.gui as GuiState,
            commit: (type: string, payload?: unknown) => commit(`gui/${type}`, payload, { root: true }),
        }

        return planInOrder(context, (gui) => [
            ...(gui.dashboard ? panelRemovalWrites(gui, 'macrogroup_' + id) : []),
            { name: 'macros.macrogroups.' + id },
        ])
    },
}
