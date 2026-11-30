import type { Store } from 'vuex'
import type { WebSocketClient } from '@/plugins/webSocketClient'

// B1 `vue-augment.d.ts` shape (plan 3.6). `Store<any>` keeps today's untyped `$store` on purpose (R5).
declare module 'vue' {
    interface ComponentCustomProperties {
        $socket: WebSocketClient
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        $store: Store<any>
    }
}
