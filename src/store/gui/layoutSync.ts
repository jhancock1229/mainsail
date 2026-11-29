import Vue from 'vue'
import type { ActionContext } from 'vuex'
import { isRecord, setDataDeep } from '@/plugins/helpers'
import type { GuiState } from '@/store/gui/types'
import type { RootState } from '@/store/types'

const NOT_FOUND = 404

// What a layout action reports back. 'unavailable' means the stored copy could not be read, or a write was not acknowledged
// and every write of the action was put back, so nothing was changed. 'inconsistent' means a write was not acknowledged and
// putting it back was not acknowledged either: the stored layout may not match the screen, and the user must reload.
export type LayoutSaveResult = 'saved' | 'stale' | 'invalid' | 'unavailable' | 'inconsistent'
export type LayoutCreateResult = { id: string } | { refused: 'unavailable' | 'limit' | 'name' | 'inconsistent' }

// Read through the websocket: the request is answered after the writes this session already sent.
// Returns null when the read failed for any reason other than "nothing stored yet" (404).
export const readStoredSetting = async (key: string): Promise<{ value: unknown } | null> => {
    try {
        const result = await Vue.$socket.emitAndWait(
            'server.database.get_item',
            { namespace: 'mainsail', key },
            { timeout: LAYOUT_REPLY_TIMEOUT }
        )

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

// How long a layout read or write waits for the server's reply. The server can drop a request on a socket that stays open, and
// the layout queue waits on every read and write, so a request without a reply in time fails rather than blocking the queue.
// A write without a reply may still have been stored, so it is put back with the others.
export const LAYOUT_REPLY_TIMEOUT = 5_000

type Context = Pick<ActionContext<GuiState, RootState>, 'commit' | 'state'>

// A write that was not acknowledged: the socket was closed when it was sent, or no reply came in time.
export class LayoutWriteError extends Error {}

const settingAt = (root: unknown, name: string): unknown =>
    name.split('.').reduce<unknown>((node, part) => (isRecord(node) ? node[part] : undefined), root)

const copyOf = (value: unknown): unknown => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)))

// One operation's writes. Each write is sent and acknowledged by the server before the local copy changes, so a write that is
// not acknowledged never reaches the screen as saved. Every key a write was sent for is remembered with the value it had
// before, so the operation can put it back.
export class LayoutWrites {
    private readonly before = new Map<string, unknown>()

    constructor(private readonly context: Context) {}

    set(name: string, value: unknown): Promise<void> {
        return this.send(name, value)
    }

    remove(name: string): Promise<void> {
        return this.send(name, undefined)
    }

    private async send(name: string, value: unknown): Promise<void> {
        // Checked before the first write is sent: a closed socket is refused here, and nothing has to be put back.
        if (!isConnected()) throw new LayoutWriteError(name)
        if (!this.before.has(name)) this.before.set(name, copyOf(settingAt(this.context.state, name)))

        await acknowledge(name, value)
        this.apply(name, value)
    }

    private apply(name: string, value: unknown): void {
        if (value === undefined) this.context.commit('deleteSetting', { name })
        else this.context.commit('replaceSetting', { name, value })
    }

    // Puts back every key the operation was sent for, newest first, with an acknowledged write each. The local copy is set to
    // the earlier value in every case, and every key is tried even when one of them is a programming error: that error is
    // thrown after the loop. Returns the keys whose put-back was not acknowledged.
    async restore(): Promise<string[]> {
        const failed: string[] = []
        let bug: { error: unknown } | null = null
        const keys = [...this.before.keys()].reverse()
        for (const name of keys) {
            const value = this.before.get(name)
            try {
                await acknowledge(name, value)
            } catch {
                failed.push(name)
            }
            try {
                this.apply(name, value)
            } catch (error) {
                bug ??= { error }
            }
        }
        if (bug !== null) throw bug.error

        return failed
    }
}

const acknowledge = async (name: string, value: unknown): Promise<void> => {
    if (!isConnected()) throw new LayoutWriteError(name)

    const params = { namespace: 'mainsail', key: name }
    try {
        if (value === undefined) {
            await Vue.$socket.emitAndWait('server.database.delete_item', params, { timeout: LAYOUT_REPLY_TIMEOUT })
        } else {
            await Vue.$socket.emitAndWait(
                'server.database.post_item',
                { ...params, value },
                { timeout: LAYOUT_REPLY_TIMEOUT }
            )
        }
    } catch {
        throw new LayoutWriteError(name)
    }
}

export type LayoutWritesOutcome<T> = { value: T } | { failed: 'unavailable' | 'inconsistent' }

// Runs the writes of one operation so that they land together. When one of them is not acknowledged, or any other error is
// thrown after the first write, every key the operation was sent for is put back, newest first. The outcome is 'unavailable'
// when all of them were put back, and 'inconsistent' when one put-back was not acknowledged too: the failed keys are logged.
export const writeTogether = async <T>(
    context: Context,
    writes: (log: LayoutWrites) => Promise<T>
): Promise<LayoutWritesOutcome<T>> => {
    const log = new LayoutWrites(context)
    try {
        return { value: await writes(log) }
    } catch (error) {
        const failed = await log.restore()
        if (failed.length > 0) {
            window.console.error(`Layout write not acknowledged and not restored: ${failed.join(', ')}`)

            return { failed: 'inconsistent' }
        }
        if (error instanceof LayoutWriteError) return { failed: 'unavailable' }

        throw error
    }
}
