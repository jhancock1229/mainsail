import { getDefaultState } from './index'
import { MutationTree } from 'vuex'
import { GcodeviewerState } from '@/store/gcodeviewer/types'
import { markRaw } from 'vue'
import { set } from '@/plugins/reactivity'

export const mutations: MutationTree<GcodeviewerState> = {
    reset(state) {
        Object.assign(state, getDefaultState())
    },

    setViewerBackup(state, backup) {
        set(state, 'viewerBackup', markRaw(backup) /* viewer object is large and quite slow to proxy */)
    },

    setCanvasBackup(state, backup) {
        set(state, 'canvasBackup', backup)
    },

    setLoadedFileBackup(state, backup) {
        set(state, 'loadedFileBackup', backup)
    },
}
