import type { WebSocketClient } from '@/plugins/webSocketClient'

let socket: WebSocketClient | null = null

/**
 * Registers the websocket client that the store talks to. Called once by the websocket plugin.
 * Passing `null` clears it (tests).
 */
export function setSocket(instance: WebSocketClient | null): void {
    socket = instance
}

/**
 * Returns the registered websocket client. Resolved at call time, so callers must not cache the result
 * before the plugin is installed.
 */
export function getSocket(): WebSocketClient {
    if (!socket) throw new Error('The websocket client is not installed yet')

    return socket
}
