import Vue from 'vue'
import { isRecord, setDataDeep } from '@/plugins/helpers'
import { ReplyTimeoutError } from '@/plugins/replyTimeout'

const NOT_FOUND = 404

// What a layout action reports back. 'unavailable' means the stored copy could not be read, or a write was not acknowledged
// and every write of the action was put back, so nothing was changed. 'inconsistent' means a write was not acknowledged and
// putting it back was not acknowledged either: the stored layout may not match the screen, and the user must reload.
// 'unknown' means a write got no reply in time and the server could not be asked what it holds, so the write
// cannot be shown as saved. The writes that were acknowledged are put back. The user must reload to see what is stored.
export type LayoutSaveResult = 'saved' | 'stale' | 'invalid' | 'unavailable' | 'inconsistent' | 'unknown'
export type LayoutCreateResult =
    { id: string } | { refused: 'unavailable' | 'limit' | 'name' | 'inconsistent' | 'unknown' }

// What the writes need from the store they run in: a commit to apply a write locally, and the gui state the keys are read from.
export interface LayoutContext {
    commit: (type: string, payload?: unknown) => void
    state: unknown
}

const isNotFound = (error: unknown): boolean => isRecord(error) && error.code === NOT_FOUND

// How long a layout read or write waits for the server's reply. The server can drop a request on a socket that stays open, and
// the layout queue waits on every read and write, so a request without a reply in time fails rather than blocking the queue.
export const LAYOUT_REPLY_TIMEOUT = 5_000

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
        return isNotFound(error) ? { value: undefined } : null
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

const settingAt = (root: unknown, name: string): unknown =>
    name.split('.').reduce<unknown>((node, part) => (isRecord(node) ? node[part] : undefined), root)

const copyOf = (value: unknown): unknown => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)))

// A write that was not acknowledged: the socket was closed when it was sent, or the server answered with an error.
export class LayoutWriteError extends Error {}

// A write that got no reply in time. It may have been applied, so the server is asked for it before anything is decided.
export class LayoutUnconfirmedError extends LayoutWriteError {
    readonly key: string
    readonly value: unknown

    constructor(key: string, value: unknown) {
        super(key)
        this.key = key
        this.value = value
    }
}

// Whether the server holds no value for a key. A read that failed confirms nothing.
const confirmedAbsent = async (name: string): Promise<boolean> => {
    const stored = await readStoredSetting(name)

    return stored !== null && stored.value === undefined
}

// Sends one write and waits for the server's reply. A delete of a key the server does not hold is answered with 404, and that
// 404 is a success when the state the delete wants is already stored: for the rollback of a key that was absent before the
// operation, without a read; for any other delete, only when a read confirms the key is absent. Any other error is a failure.
const acknowledge = async (name: string, value: unknown, absentIsDone = false): Promise<void> => {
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
    } catch (error) {
        if (value === undefined && isNotFound(error) && (absentIsDone || (await confirmedAbsent(name)))) return
        if (error instanceof ReplyTimeoutError) throw new LayoutUnconfirmedError(name, value)

        throw new LayoutWriteError(name)
    }
}

// One operation's writes. Each write is sent and acknowledged by the server before the local copy changes, so a write that is
// not acknowledged never reaches the screen as saved. Every key a write was sent for is remembered with the value it had
// before, so the operation can put it back.
export class LayoutWrites {
    private readonly before = new Map<string, unknown>()

    constructor(private readonly context: LayoutContext) {}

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
                // A key that was absent before has only its absence to put back: a 404 on that delete is the state wanted.
                await acknowledge(name, value, value === undefined)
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

export type LayoutWritesOutcome<T> = { value: T } | { failed: 'unavailable' | 'inconsistent' | 'unknown' }

// Runs the writes of one operation so that they land together. When one of them is not acknowledged, or any other error is
// thrown after the first write, every key the operation was sent for is put back, newest first. A write with no reply in time
// is followed by a read of its key. The server answers requests in the order it received them, so the read comes after the lost
// write: whatever it holds (the new value when the write landed, the old one when it did not), the operation is put back with
// the rest and reported 'unavailable'. Only a read that fails leaves the write unknown: 'unknown'. 'inconsistent' is returned
// when a put-back was not acknowledged either.
export const writeTogether = async <T>(
    context: LayoutContext,
    writes: (log: LayoutWrites) => Promise<T>
): Promise<LayoutWritesOutcome<T>> => {
    const log = new LayoutWrites(context)
    try {
        return { value: await writes(log) }
    } catch (error) {
        const unconfirmed = error instanceof LayoutUnconfirmedError ? error : null
        const answered = unconfirmed === null || (await readStoredSetting(unconfirmed.key)) !== null

        const failed = await log.restore()
        if (failed.length > 0) {
            window.console.error(`Layout write not acknowledged and not restored: ${failed.join(', ')}`)

            return { failed: 'inconsistent' }
        }
        if (!answered) return { failed: 'unknown' }
        if (error instanceof LayoutWriteError) return { failed: 'unavailable' }

        throw error
    }
}

// One write of a planned edit: a key and the value it takes. An undefined value removes the key.
export interface PlannedWrite {
    name: string
    value?: unknown
}

// Runs the planned writes of one edit, in order, as one acknowledged operation. The caller holds the queue.
export const writePlan = async (context: LayoutContext, writes: PlannedWrite[]): Promise<LayoutSaveResult> => {
    const outcome = await writeTogether(context, async (log) => {
        for (const write of writes) await log.set(write.name, write.value)
    })

    return 'failed' in outcome ? outcome.failed : 'saved'
}
