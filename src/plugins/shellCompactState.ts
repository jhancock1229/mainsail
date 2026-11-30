import { reactive } from 'vue'

export type ShellHomeView = 'camera' | 'console'

export const shellCompactState = reactive({
    homeView: null as ShellHomeView | null,
})
