import { vi, type Mock } from 'vitest'
import { ReplyTimeoutError } from '@/plugins/replyTimeout'
import { isRecord } from '@/plugins/helpers'

// Stand-in for the socket with the behaviour of the real client and Moonraker:
//  - emit drops a message silently when the socket is closed.
//  - a get, or a delete of a nested key, that is not stored is answered with 404; a delete of a top-level key succeeds.
//  - emitAndWait rejects when the socket is closed. A dropped request or lost reply rejects with a ReplyTimeoutError
//    only when the timeout runs out, so such a test uses fake timers.
// `sent` records every write, dropped or not.
export interface LayoutWrite {
    key: string
    value?: unknown
}

export interface LayoutSocket {
    emit: Mock<(method: string, params: LayoutWrite) => void>
    emitAndWait: Mock<(method: string, params: LayoutWrite, options?: { timeout?: number }) => Promise<unknown>>
    sent: Mock<(method: string, params: LayoutWrite) => void>
    isConnected: () => boolean
    // true closes the socket: emit drops every message and emitAndWait rejects
    closed: boolean
    // Null drops nothing. A test that drops one write keeps its own flag, so the restore is not dropped too.
    dropWhere: ((method: string, params: LayoutWrite) => boolean) | null
    // the write is applied, but its reply is lost
    loseReply: ((method: string, params: LayoutWrite) => boolean) | null
}

// applies a write that got through to the stand-in database
export type WriteApplier = (method: string, params: LayoutWrite) => void

// `read` answers a top-level key; the rest of the dotted key is walked in its value
const storedAt = (read: (key: string) => unknown, key: string): unknown => {
    const [root, ...rest] = key.split('.')

    return rest.reduce<unknown>((node, part) => (isRecord(node) ? node[part] : undefined), read(root))
}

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

    // Returns false when the write was dropped.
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
                const value = storedAt(read, params.key)
                if (value === undefined) throw { code: 404, message: 'Key not found' }

                return { namespace: 'mainsail', key: params.key, value: JSON.parse(JSON.stringify(value)) }
            }

            if (method === 'server.database.delete_item' && params.key.includes('.')) {
                if (storedAt(read, params.key) === undefined) throw { code: 404, message: 'Key not found' }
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
