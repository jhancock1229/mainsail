import { ActionTree } from 'vuex'
import { RootState } from '@/store/types'
import { panelRemovalWrites } from '@/store/gui/dashboardLayoutActions'
import { LayoutSaveResult, inOrder, writePlan } from '@/store/gui/layoutSync'
import { v4 as uuidv4 } from 'uuid'
import Vue from 'vue'
import { GuiMacrosState } from '@/store/gui/macros/types'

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
        Vue.$socket.emit('server.database.post_item', {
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

    // The dashboard panels that hold the group are removed first, as one acknowledged operation. The group itself is removed
    // only when that operation is acknowledged: a write that was not acknowledged leaves the group and the dashboard as they were,
    // and the caller shows the result.
    async groupDelete({ commit, rootState }, id: string): Promise<LayoutSaveResult> {
        const gui = rootState.gui
        const writes = gui?.dashboard ? panelRemovalWrites(gui, 'macrogroup_' + id) : []
        const context = {
            state: gui,
            commit: (type: string, payload?: unknown) => commit(`gui/${type}`, payload, { root: true }),
        }

        const result = await inOrder(() => writePlan(context, writes))
        if (result !== 'saved') return result

        commit('groupDelete', id)
        Vue.$socket.emit('server.database.delete_item', { namespace: 'mainsail', key: 'macros.macrogroups.' + id })

        return 'saved'
    },
}
