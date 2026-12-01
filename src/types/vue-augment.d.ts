import type { Plugin } from 'vue'
import type { Store } from 'vuex'
import type { WebSocketClient } from '@/plugins/webSocketClient'

// Global instance properties. `Store<any>` keeps the untyped `$store` of the Vue 2 code on purpose (plan R5).
declare module 'vue' {
    interface ComponentCustomProperties {
        $socket: WebSocketClient
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        $store: Store<any>
    }
}

// vue-toast-notification 3 exports `ToastPlugin` by name, but its .d.ts only declares the default export.
// The default import resolves to the whole UMD exports object under Vite, so main.ts uses the named one.
declare module 'vue-toast-notification' {
    export const ToastPlugin: Plugin
}
