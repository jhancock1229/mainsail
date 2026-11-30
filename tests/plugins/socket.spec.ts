import { afterEach, describe, expect, it } from 'vitest'
import { getSocket, setSocket } from '@/plugins/socket'
import type { WebSocketClient } from '@/plugins/webSocketClient'

describe('socket seam', () => {
    afterEach(() => setSocket(null))

    it('throws a clear error before a socket is registered', () => {
        expect(() => getSocket()).toThrow('not installed')
    })

    it('returns the registered socket, resolved at call time', () => {
        const first = { id: 1 } as unknown as WebSocketClient
        const second = { id: 2 } as unknown as WebSocketClient

        setSocket(first)
        expect(getSocket()).toBe(first)

        setSocket(second)
        expect(getSocket()).toBe(second)
    })

    it('forgets the socket when cleared', () => {
        setSocket({} as WebSocketClient)
        setSocket(null)

        expect(() => getSocket()).toThrow()
    })
})
