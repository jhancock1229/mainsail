import { isRecord, setDataDeep } from '@/plugins/helpers'
import { ReplyTimeoutError } from '@/plugins/replyTimeout'
import { getSocket } from '@/plugins/socket'

const NOT_FOUND = 404

// What a layout action reports back. 'unavailable' means the stored copy could not be read, or a write was not acknowledged
// and every write of the action was put back, so nothing was changed. 'inconsistent' means a write was not acknowledged and
// putting it back was not acknowledged either: the stored layout may not match the screen, and the user must reload.
// 'unknown' means a key could not be read back, so what the server holds for it cannot be said: it was not written. The user
// must reload to see what is stored. 'stale' means another device changed a key this action was about to write, and that key
// was left as the other device wrote it. 'queued' means a layout switch, creation or deletion that this device had queued
// earlier changed the layout before this edit ran, so this edit was not applied.
export type LayoutSaveResult = 'saved' | 'stale' | 'queued' | 'invalid' | 'unavailable' | 'inconsistent' | 'unknown'
export type LayoutCreateResult =
    { id: string } | { refused: 'unavailable' | 'limit' | 'name' | 'inconsistent' | 'unknown' | 'stale' }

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
        const result = await getSocket().emitAndWait(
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
export const isConnected = (): boolean => getSocket().isConnected()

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
            await getSocket().emitAndWait('server.database.delete_item', params, { timeout: LAYOUT_REPLY_TIMEOUT })
        } else {
            await getSocket().emitAndWait(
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
// before, and with every value the operation sent for it, so the operation can put it back and can tell what the server holds.
export class LayoutWrites {
    private readonly before = new Map<string, unknown>()
    private readonly sent = new Map<string, unknown[]>()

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
        // Remembered before the write is sent: a write with no reply may have been applied.
        this.sent.set(name, [...(this.sent.get(name) ?? []), copyOf(value)])

        await acknowledge(name, value)
        this.apply(name, value)
    }

    // Whether the server's value for a key is one this operation can account for: the value the key had before the operation,
    // or a value the operation sent for it. Any other value was written by another device.
    holds(name: string, value: unknown): boolean {
        return [this.before.get(name), ...(this.sent.get(name) ?? [])].some((known) => isSameSetting(known, value))
    }

    private apply(name: string, value: unknown): void {
        if (value === undefined) this.context.commit('deleteSetting', { name })
        else this.context.commit('replaceSetting', { name, value })
    }

    // Puts back every key the operation was sent for, newest first. Each key is read before it is written back, and it is
    // written only when the server holds a value the operation accounts for (see holds). A key that holds another value was
    // written by another device while this operation ran: it is not written, and the local copy takes the value the server holds.
    // A key that cannot be read is not written, since nothing is known of what the server holds: it is reported as unverified.
    // `foreign` is a key already read back by the caller with a value the operation cannot account for: it is left alone as well.
    // Every key is tried even when one of them is a programming error: that error is thrown after the loop.
    async restore(foreign: ForeignValue | null = null): Promise<RestoreResult> {
        const result: RestoreResult = { failed: [], stale: [], unverified: [] }
        const bugs: unknown[] = []
        const applyLocal = (name: string, value: unknown): void => {
            try {
                this.apply(name, value)
            } catch (error) {
                bugs.push(error)
            }
        }

        for (const name of [...this.before.keys()].reverse()) {
            if (foreign?.key === name) {
                result.stale.push(name)
                applyLocal(name, foreign.value)
                continue
            }

            const stored = await readStoredSetting(name)
            if (stored === null) {
                result.unverified.push(name)
                continue
            }
            if (!this.holds(name, stored.value)) {
                result.stale.push(name)
                applyLocal(name, stored.value)
                continue
            }

            const value = this.before.get(name)
            try {
                // A key that was absent before has only its absence to put back: a 404 on that delete is the state wanted.
                await acknowledge(name, value, value === undefined)
            } catch {
                result.failed.push(name)
            }
            applyLocal(name, value)
        }
        if (bugs.length > 0) throw bugs[0]

        return result
    }
}

// A key a write got no reply for, read back, with a value the operation cannot account for.
interface ForeignValue {
    key: string
    value: unknown
}

// The keys of a restore, by what became of them.
interface RestoreResult {
    failed: string[]
    stale: string[]
    unverified: string[]
}

export type LayoutWritesOutcome<T> = { value: T } | { failed: 'unavailable' | 'inconsistent' | 'unknown' | 'stale' }

// Runs the writes of one operation so that they land together. When one of them is not acknowledged, or any other error is
// thrown after the first write, the keys the operation was sent for are put back, newest first, each after it is read.
//
// A write with no reply in time is followed by a read of its key. The server answers the requests of a connection in the order
// it received them, and it runs the database requests one at a time in that order:
//   - database.py:748 and 782-790: one command queue, drained by one thread, which answers each request in turn;
//   - database.py:794-799: execute_db_function puts each request on that queue as it is handled;
//   - websockets.py:266-267 and eventloop.py:87-103: each message from a connection is handled in a task of its own, created in
//     the order the messages arrived;
//   - common.py:403-404 and 222-234: the handling runs to the database call without waiting, so the calls reach the queue in
//     that order.
// So the read sent after a lost write is answered after the write was applied, whether or not its reply arrived in time. The
// old value read back then proves the write did not land, and the new value that it did; both are rolled back and reported
// 'unavailable'. A third value belongs to another device: that key is left alone and the result is 'stale'. Only a read that
// fails leaves the key unknown, and then the key is not written: 'unknown'. 'inconsistent' is returned when a put-back was not
// acknowledged either.
export const writeTogether = async <T>(
    context: LayoutContext,
    writes: (log: LayoutWrites) => Promise<T>
): Promise<LayoutWritesOutcome<T>> => {
    const log = new LayoutWrites(context)
    try {
        return { value: await writes(log) }
    } catch (error) {
        const unconfirmed = error instanceof LayoutUnconfirmedError ? error : null
        const readBack = unconfirmed === null ? null : await readStoredSetting(unconfirmed.key)
        const foreign: ForeignValue | null =
            unconfirmed !== null && readBack !== null && !log.holds(unconfirmed.key, readBack.value)
                ? { key: unconfirmed.key, value: readBack.value }
                : null

        const restored = await log.restore(foreign)
        if (restored.failed.length > 0) {
            window.console.error(`Layout write not acknowledged and not restored: ${restored.failed.join(', ')}`)

            return { failed: 'inconsistent' }
        }
        if (!(error instanceof LayoutWriteError)) throw error
        if (foreign !== null || restored.stale.length > 0) return { failed: 'stale' }
        if (restored.unverified.length > 0) return { failed: 'unknown' }

        return { failed: 'unavailable' }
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
