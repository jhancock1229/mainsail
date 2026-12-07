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
