import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocketClient } from '@/plugins/webSocketClient'
import { ReplyTimeoutError } from '@/plugins/replyTimeout'

const OPEN = 1

let client: WebSocketClient
let send: ReturnType<typeof vi.fn>
const store = { state: { socket: {} }, dispatch: vi.fn() }

// The real client, with its socket replaced by a stand-in whose sends are recorded.
const open = (): void => {
    send = vi.fn()
    ;(client as unknown as { instance: unknown }).instance = { readyState: OPEN, send, close: vi.fn() }
}

const reply = (id: number, result: unknown): void => {
    ;(client as unknown as { handleMessage: (data: object) => void }).handleMessage({ id, result })
}

beforeEach(() => {
    vi.stubGlobal('WebSocket', { OPEN, CONNECTING: 0, CLOSED: 3 })
    vi.stubGlobal('document', { addEventListener: () => {} })
    // The client reads its timers from window; they are looked up at call time, so fake timers apply.
    vi.stubGlobal('window', {
        addEventListener: () => {},
        setTimeout: (...args: Parameters<typeof setTimeout>) => setTimeout(...args),
        clearTimeout: (...args: Parameters<typeof clearTimeout>) => clearTimeout(...args),
        console: globalThis.console,
    })
    client = new WebSocketClient({ url: 'ws://printer.test/websocket', store: store as never })
})

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    store.dispatch.mockClear()
})

describe('emitAndWait', () => {
    it('rejects at once, and sends nothing, when the socket is not open', async () => {
        await expect(
            client.emitAndWait(
                'server.database.post_item',
                { namespace: 'mainsail', key: 'a', value: 1 },
                { timeout: 5000 }
            )
        ).rejects.toThrow('WebSocket is not connected')
        expect(client.isConnected()).toBe(false)
    })

    // A socket that exists but is not open takes no request: the check is on the state, not on whether a socket exists.
    it.each([
        ['connecting', 0],
        ['closed', 3],
    ])('rejects at once, and sends nothing, when the socket is %s', async (_name, readyState) => {
        send = vi.fn()
        ;(client as unknown as { instance: unknown }).instance = { readyState, send, close: vi.fn() }

        await expect(
            client.emitAndWait(
                'server.database.post_item',
                { namespace: 'mainsail', key: 'a', value: 1 },
                { timeout: 5000 }
            )
        ).rejects.toThrow('WebSocket is not connected')
        expect(send).not.toHaveBeenCalled()
        expect(client.isConnected()).toBe(false)
    })

    it('resolves with the reply, and the timeout does not fire afterwards', async () => {
        vi.useFakeTimers()
        open()

        const answered = client.emitAndWait(
            'server.database.post_item',
            { namespace: 'mainsail', key: 'a', value: 1 },
            { timeout: 5000 }
        )
        reply(0, { namespace: 'mainsail', key: 'a', value: 1 })

        await expect(answered).resolves.toEqual({ namespace: 'mainsail', key: 'a', value: 1 })
        expect(vi.getTimerCount()).toBe(0)
        expect(send).toHaveBeenCalledTimes(1)
    })

    it('rejects when no reply comes in time, and a reply that comes later is not taken for it', async () => {
        vi.useFakeTimers()
        open()

        const answered = client
            .emitAndWait('server.database.delete_item', { namespace: 'mainsail', key: 'a' }, { timeout: 5000 })
            .catch((error: Error) => error)
        vi.advanceTimersByTime(5000)

        expect(await answered).toEqual(new Error('No reply to server.database.delete_item within 5000 ms'))
        expect(await answered).toBeInstanceOf(ReplyTimeoutError)
        // The late reply finds no wait, so it is passed on as an unmatched message and settles nothing.
        reply(0, {})
        expect(store.dispatch).toHaveBeenCalledWith('socket/onMessage', expect.anything())
    })

    it('rejects when the connection is lost before the reply, even when a timeout is set', async () => {
        vi.useFakeTimers()
        open()

        const answered = client.emitAndWait(
            'server.database.post_item',
            { namespace: 'mainsail', key: 'a', value: 1 },
            { timeout: 5000 }
        )
        ;(client as unknown as { rejectPendingWaits: () => void }).rejectPendingWaits()

        await expect(answered).rejects.toThrow('WebSocket connection lost')
        expect(vi.getTimerCount()).toBe(0)
    })
})
