import Vue from 'vue'
import { isRecord, setDataDeep } from '@/plugins/helpers'

const NOT_FOUND = 404

// What a layout action reports back. 'unavailable' means the stored copy could not be read, so nothing was written.
export type LayoutSaveResult = 'saved' | 'stale' | 'invalid' | 'unavailable'
export type LayoutCreateResult = { id: string } | { refused: 'unavailable' | 'limit' | 'name' }

// Read through the websocket: the request is answered after the writes this session already sent.
// Returns null when the read failed for any reason other than "nothing stored yet" (404).
export const readStoredSetting = async (key: string): Promise<{ value: unknown } | null> => {
    try {
        const result = await Vue.$socket.emitAndWait('server.database.get_item', { namespace: 'mainsail', key })

        return { value: result.value }
    } catch (error) {
        return isRecord(error) && error.code === NOT_FOUND ? { value: undefined } : null
    }
}

// A write is sent only while the socket is open: emit drops it silently otherwise. Layout actions check this before a write,
// after every await, so an offline write is refused and not lost.
export const isConnected = (): boolean => Vue.$socket.isConnected()

export const withStoredValues = <T>(defaults: T, stored: unknown): T => {
    setDataDeep(defaults, isRecord(stored) ? stored : {})

    return defaults
}

let pending: Promise<unknown> = Promise.resolve()

// One at a time: a read that is answered while an earlier change is still being written would undo it locally.
// A task must not call inOrder itself: it would wait for the task that is waiting for it.
export const inOrder = <T>(task: () => Promise<T>): Promise<T> => {
    const run = pending.then(task, task)
    pending = run.catch(() => undefined)

    return run
}

export const isSameSetting = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
