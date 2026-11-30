import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocketClient } from '@/plugins/webSocketClient'
import { ReplyTimeoutError } from '@/plugins/replyTimeout'
import type { RPCMethods } from '@/types/moonraker'

const OPEN = 1

let timeoutClient: WebSocketClient
let send: ReturnType<typeof vi.fn>
const store = { state: { socket: {} }, dispatch: vi.fn() }

// The real client, with its socket replaced by a stand-in whose sends are recorded.
const open = (): void => {
    send = vi.fn()
    ;(timeoutClient as unknown as { instance: unknown }).instance = { readyState: OPEN, send, close: vi.fn() }
}

const reply = (id: number, result: unknown): void => {
    ;(timeoutClient as unknown as { handleMessage: (data: object) => void }).handleMessage({ id, result })
}

describe('WebSocketClient reply timeout', () => {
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
        timeoutClient = new WebSocketClient({ url: 'ws://printer.test/websocket', store: store as never })
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.unstubAllGlobals()
        store.dispatch.mockClear()
    })

    describe('emitAndWait', () => {
        it('rejects at once, and sends nothing, when the socket is not open', async () => {
            await expect(
                timeoutClient.emitAndWait(
                    'server.database.post_item',
                    { namespace: 'mainsail', key: 'a', value: 1 },
                    { timeout: 5000 }
                )
            ).rejects.toThrow('WebSocket is not connected')
            expect(timeoutClient.isConnected()).toBe(false)
        })

        // A socket that exists but is not open takes no request: the check is on the state, not on whether a socket exists.
        it.each([
            ['connecting', 0],
            ['closed', 3],
        ])('rejects at once, and sends nothing, when the socket is %s', async (_name, readyState) => {
            send = vi.fn()
            ;(timeoutClient as unknown as { instance: unknown }).instance = { readyState, send, close: vi.fn() }

            await expect(
                timeoutClient.emitAndWait(
                    'server.database.post_item',
                    { namespace: 'mainsail', key: 'a', value: 1 },
                    { timeout: 5000 }
                )
            ).rejects.toThrow('WebSocket is not connected')
            expect(send).not.toHaveBeenCalled()
            expect(timeoutClient.isConnected()).toBe(false)
        })

        it('resolves with the reply, and the timeout does not fire afterwards', async () => {
            vi.useFakeTimers()
            open()

            const answered = timeoutClient.emitAndWait(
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

            const answered = timeoutClient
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

            const answered = timeoutClient.emitAndWait(
                'server.database.post_item',
                { namespace: 'mainsail', key: 'a', value: 1 },
                { timeout: 5000 }
            )
            ;(timeoutClient as unknown as { rejectPendingWaits: () => void }).rejectPendingWaits()

            await expect(answered).rejects.toThrow('WebSocket connection lost')
            expect(vi.getTimerCount()).toBe(0)
        })

        // The timeout counts from the send, so the time spent at the kiosk PIN prompt does not use it up.
        it('starts the timeout only once the request guard permits the request', async () => {
            vi.useFakeTimers()
            open()
            let permit: (allowed: boolean) => void = () => undefined
            timeoutClient.setRequestGuard(() => new Promise<boolean>((resolve) => (permit = resolve)))

            const answered = timeoutClient.emitAndWait(
                'server.database.post_item',
                { namespace: 'mainsail', key: 'a', value: 1 },
                { timeout: 5000 }
            )
            vi.advanceTimersByTime(10_000)
            expect(send).not.toHaveBeenCalled()

            permit(true)
            await vi.advanceTimersByTimeAsync(0)
            expect(send).toHaveBeenCalledTimes(1)
            reply(0, { namespace: 'mainsail', key: 'a', value: 1 })

            await expect(answered).resolves.toEqual({ namespace: 'mainsail', key: 'a', value: 1 })
        })
    })
})

class FakeSocket {
    static OPEN = 1
    static CONNECTING = 0
    static instances: FakeSocket[] = []

    readyState = FakeSocket.OPEN
    sent: { method: string; id: number }[] = []
    onopen: (() => void) | null = null
    onclose: (() => void) | null = null
    onerror: (() => void) | null = null
    onmessage: ((message: { data: string }) => void) | null = null

    constructor() {
        FakeSocket.instances.push(this)
    }

    send(body: string): void {
        const parsed = JSON.parse(body)
        this.sent.push(...(Array.isArray(parsed) ? parsed : [parsed]))
    }

    close(): void {
        this.readyState = 3
    }
}

const connect = () => {
    const store = { dispatch: vi.fn(), state: { socket: { initializationList: [] } } }
    const client = new WebSocketClient({ url: 'ws://printer', store: store as never })
    client.connect()

    return { client, socket: () => FakeSocket.instances[FakeSocket.instances.length - 1] }
}

const sentMethods = (socket: FakeSocket): string[] => socket.sent.map((message) => message.method)
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))
const restart = 'printer.restart' as RPCMethods
const info = 'printer.info' as RPCMethods

describe('WebSocketClient request guard', () => {
    beforeEach(() => {
        FakeSocket.instances = []
        vi.stubGlobal('WebSocket', FakeSocket)
        vi.stubGlobal('document', { addEventListener: vi.fn(), visibilityState: 'visible' })
        vi.stubGlobal('window', { addEventListener: vi.fn(), setTimeout, clearTimeout })
    })

    it('sends everything while no guard is set', () => {
        const { client, socket } = connect()
        client.emit('printer.restart', {})

        expect(sentMethods(socket())).toEqual(['printer.restart'])
    })

    it('sends a permitted request right away and drops a denied one', async () => {
        const { client, socket } = connect()
        client.setRequestGuard((method) => (method === 'printer.restart' ? Promise.resolve(false) : true))

        client.emit('printer.info', {})
        client.emit('printer.restart', {})
        await settled()

        expect(sentMethods(socket())).toEqual(['printer.info'])
    })

    it('sends a request once the guard permits it', async () => {
        const { client, socket } = connect()
        let permit: (allowed: boolean) => void = () => undefined
        client.setRequestGuard(() => new Promise<boolean>((resolve) => (permit = resolve)))

        client.emit('printer.restart', {})
        expect(socket().sent).toEqual([])

        permit(true)
        await settled()
        expect(sentMethods(socket())).toEqual(['printer.restart'])
    })

    it('guards a request that waits for its answer and rejects it when denied', async () => {
        const { client, socket } = connect()
        client.setRequestGuard((method) => (method === 'printer.restart' ? Promise.resolve(false) : true))

        await expect(client.emitAndWait(restart)).rejects.toThrow('printer.restart is not permitted')
        expect(socket().sent).toEqual([])

        client.emitAndWait(info)
        expect(sentMethods(socket())).toEqual(['printer.info'])
    })

    it('guards every request of a batch and sends the batch only when all are permitted', async () => {
        const { client, socket } = connect()
        client.setRequestGuard((method) => (method === 'server.files.delete_file' ? Promise.resolve(false) : true))

        client.emitBatch([
            { method: 'server.files.metadata', params: {}, emitOptions: {} },
            { method: 'server.files.delete_file', params: {}, emitOptions: {} },
        ])
        await settled()
        expect(socket().sent).toEqual([])

        client.emitBatch([{ method: 'server.files.metadata', params: {}, emitOptions: {} }])
        expect(sentMethods(socket())).toEqual(['server.files.metadata'])
    })

    it('does not send a request that was permitted after the connection was replaced', async () => {
        const { client, socket } = connect()
        let permit: (allowed: boolean) => void = () => undefined
        client.setRequestGuard(() => new Promise<boolean>((resolve) => (permit = resolve)))

        client.emit('printer.print.cancel', {})
        const first = socket()
        client.connect()
        permit(true)
        await settled()

        expect(first.sent).toEqual([])
        expect(socket()).not.toBe(first)
        expect(socket().sent).toEqual([])
    })

    it('rejects a waiting request that was permitted after the connection was replaced', async () => {
        const { client } = connect()
        let permit: (allowed: boolean) => void = () => undefined
        client.setRequestGuard(() => new Promise<boolean>((resolve) => (permit = resolve)))

        const answer = client.emitAndWait(restart)
        client.connect()
        permit(true)

        await expect(answer).rejects.toThrow('not permitted')
    })
})
