import type { HomeLayoutState } from '@/plugins/shellHomeLayout'
import { reactive } from 'vue'

export const shellHomeEdit = reactive({
    editing: false,
    state: 'idle' as HomeLayoutState,
})

export const startShellHomeEdit = (state: HomeLayoutState): void => {
    shellHomeEdit.state = state
    shellHomeEdit.editing = true
}

export const stopShellHomeEdit = (): void => {
    shellHomeEdit.editing = false
}
