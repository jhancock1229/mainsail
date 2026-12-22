import type { Store } from 'vuex'
import type { WebSocketClient } from '@/plugins/webSocketClient'

// `Store<any>` keeps `$store` untyped on purpose.
declare module 'vue' {
    interface ComponentCustomProperties {
        $socket: WebSocketClient
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        $store: Store<any>
    }
}
