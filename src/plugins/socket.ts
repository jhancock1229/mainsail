import type { WebSocketClient } from '@/plugins/webSocketClient'

let socket: WebSocketClient | null = null

/** `null` clears it (tests) */
export function setSocket(instance: WebSocketClient | null): void {
    socket = instance
}

/** Resolved at call time: do not cache the result before the plugin is installed. */
export function getSocket(): WebSocketClient {
    if (!socket) throw new Error('The websocket client is not installed yet')

    return socket
}
