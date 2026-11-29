import { vi, type Mock } from 'vitest'
import { ReplyTimeoutError } from '@/plugins/replyTimeout'

// A stand-in for the socket with the behaviour of the real client, so a test can drop what the real client would drop.
//  - emit sends silently: a message is dropped without a sign when the socket is closed or the test drops it.
//  - emitAndWait rejects at once when the socket is closed. When the test drops a request, or loses its reply, it never settles
//    on its own: it rejects with a ReplyTimeoutError only when the caller's timeout runs out, as the real client does. Such a
//    test uses fake timers.
// Every write the store sends is recorded in `sent`, dropped or not, so an assertion sees what the store attempted.
export interface LayoutWrite {
    key: string
    value?: unknown
}

export interface LayoutSocket {
    emit: Mock<(method: string, params: LayoutWrite) => void>
    emitAndWait: Mock<(method: string, params: LayoutWrite, options?: { timeout?: number }) => Promise<unknown>>
    sent: Mock<(method: string, params: LayoutWrite) => void>
    isConnected: () => boolean
    // true closes the socket: emit drops every message and emitAndWait rejects.
    closed: boolean
    // Decides whether a write is dropped, from its method and params. Null drops nothing. A test that drops one write keeps its
    // own flag, so the restore that follows is not dropped too.
    dropWhere: ((method: string, params: LayoutWrite) => boolean) | null
    // Decides whether a write is applied but its reply is lost: the server stored it, the caller hears nothing.
    loseReply: ((method: string, params: LayoutWrite) => boolean) | null
}

// Applies a write that got through, to whatever stands in for the database. Local state is changed by the store itself.
export type WriteApplier = (method: string, params: LayoutWrite) => void

export const layoutSocket = (read: (key: string) => unknown, apply: WriteApplier = () => {}): LayoutSocket => {
    const socket: LayoutSocket = {
        emit: vi.fn<(method: string, params: LayoutWrite) => void>(),
        emitAndWait: vi.fn<(method: string, params: LayoutWrite, options?: { timeout?: number }) => Promise<unknown>>(),
        sent: vi.fn<(method: string, params: LayoutWrite) => void>(),
        isConnected: () => !socket.closed,
        closed: false,
        dropWhere: null,
        loseReply: null,
    }

    // Records the write, then applies it unless the test drops it. Returns false when it was dropped.
    const transmit = (method: string, params: LayoutWrite): boolean => {
        socket.sent(method, params)
        if (socket.dropWhere?.(method, params) === true) return false

        apply(method, params)

        return true
    }

    socket.emit.mockImplementation((method: string, params: LayoutWrite) => {
        if (socket.closed) return
        transmit(method, params)
    })

    socket.emitAndWait.mockImplementation(
        async (method: string, params: LayoutWrite, options: { timeout?: number } = {}) => {
            if (socket.closed) throw new Error('WebSocket is not connected')

            if (method === 'server.database.get_item') {
                const value = read(params.key)
                if (value === undefined) throw { code: 404, message: 'not found' }

                return { namespace: 'mainsail', key: params.key, value: JSON.parse(JSON.stringify(value)) }
            }

            const applied = transmit(method, params)
            if (applied && socket.loseReply?.(method, params) !== true) return {}

            return new Promise((_resolve, reject) => {
                setTimeout(
                    () => reject(new ReplyTimeoutError(`No reply to ${method} within ${options.timeout ?? 0} ms`)),
                    options.timeout ?? 0
                )
            })
        }
    )

    return socket
}
