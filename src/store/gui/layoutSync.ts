import { isRecord, setDataDeep } from '@/plugins/helpers'
import { ReplyTimeoutError } from '@/plugins/replyTimeout'
import { getSocket } from '@/plugins/socket'

const NOT_FOUND = 404

// 'stale': another device changed a key, which was left as it is.
// 'queued': a layout switch, creation or deletion queued earlier on this device changed the layout first.
// 'unavailable': a read failed, or a write failed and every write was put back.
// 'inconsistent': putting a write back failed too. 'unknown': a key could not be read back. Both need a reload.
export type LayoutSaveResult = 'saved' | 'stale' | 'queued' | 'invalid' | 'unavailable' | 'inconsistent' | 'unknown'
export type LayoutCreateResult =
    { id: string } | { refused: 'unavailable' | 'limit' | 'name' | 'inconsistent' | 'unknown' | 'stale' }

export interface LayoutContext {
    commit: (type: string, payload?: unknown) => void
    state: unknown
}

const isNotFound = (error: unknown): boolean => isRecord(error) && error.code === NOT_FOUND

// ms. The server can drop a request on an open socket, which would block the layout queue.
export const LAYOUT_REPLY_TIMEOUT = 5_000

// Uses the websocket, so it is answered after the writes this session already sent. Returns null when the read failed
// for any reason other than "nothing stored yet" (404).
export const readStoredSetting = async (key: string): Promise<{ value: unknown } | null> => {
    try {
        const result = await getSocket().emitAndWait(
            'server.database.get_item',
            { namespace: 'mainsail', key },
            { timeout: LAYOUT_REPLY_TIMEOUT }
        )

        // a stored value is never undefined, so such an answer is malformed
        return result.value === undefined ? null : { value: result.value }
    } catch (error) {
        return isNotFound(error) ? { value: undefined } : null
    }
}

// emit drops a write silently while the socket is closed: check before a write, after every await.
export const isConnected = (): boolean => getSocket().isConnected()

export const withStoredValues = <T>(defaults: T, stored: unknown): T => {
    setDataDeep(defaults, isRecord(stored) ? stored : {})

    return defaults
}

let pending: Promise<unknown> = Promise.resolve()
let running = 0

export const isLayoutActionRunning = (): boolean => running > 0

// One at a time: a read answered while an earlier change is being written would undo it locally. A task must not call
// inOrder itself: it would wait for itself.
export const inOrder = <T>(task: () => Promise<T>): Promise<T> => {
    running += 1
    const run = pending.then(task, task).finally(() => (running -= 1))
    pending = run.catch(() => undefined)

    return run
}

export const isSameSetting = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

const settingAt = (root: unknown, name: string): unknown =>
    name.split('.').reduce<unknown>((node, part) => (isRecord(node) ? node[part] : undefined), root)

const copyOf = (value: unknown): unknown => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)))

// the socket was closed, or the server answered with an error
export class LayoutWriteError extends Error {}

// no reply in time: the write may have been applied, so the server is asked
export class LayoutUnconfirmedError extends LayoutWriteError {
    readonly key: string
    readonly value: unknown

    constructor(key: string, value: unknown) {
        super(key)
        this.key = key
        this.value = value
    }
}

// A read that failed confirms nothing.
const confirmedAbsent = async (name: string): Promise<boolean> => {
    const stored = await readStoredSetting(name)

    return stored !== null && stored.value === undefined
}

// The 404 of a delete is a success when the key is meant to be absent: with `absentIsDone` without a read, else only
// when a read confirms it.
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

// One operation's writes. The local copy changes only after the server's reply, so an unacknowledged write never shows
// as saved. Previous and sent values are remembered per key for the rollback.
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
        // a closed socket is refused here, and nothing has to be put back
        if (!isConnected()) throw new LayoutWriteError(name)
        if (!this.before.has(name)) this.before.set(name, copyOf(settingAt(this.context.state, name)))
        // before the write is sent: a write with no reply may have been applied
        this.sent.set(name, [...(this.sent.get(name) ?? []), copyOf(value)])

        await acknowledge(name, value)
        this.apply(name, value)
    }

    // False when another device wrote the value.
    holds(name: string, value: unknown): boolean {
        return [this.before.get(name), ...(this.sent.get(name) ?? [])].some((known) => isSameSetting(known, value))
    }

    private apply(name: string, value: unknown): void {
        if (value === undefined) this.context.commit('deleteSetting', { name })
        else this.context.commit('replaceSetting', { name, value })
    }

    // Puts keys back, newest first. Each is read first: a value from another device (or `foreign`) is kept and taken
    // over locally, and a key that cannot be read is not written but reported as unverified. A programming error is
    // thrown after the loop, so every key is tried.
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
                // absent before: a 404 on the delete is the state wanted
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

// a value read back that the operation cannot account for
interface ForeignValue {
    key: string
    value: unknown
}

interface RestoreResult {
    failed: string[]
    stale: string[]
    unverified: string[]
}

export type LayoutWritesOutcome<T> = { value: T } | { failed: 'unavailable' | 'inconsistent' | 'unknown' | 'stale' }

// Runs the writes of one operation so that they land together: on any failure the keys are put back.
//
// A write with no reply is followed by a read of its key. Moonraker handles a connection's database requests in order
// (one command queue in database.py, tasks created in arrival order in websockets.py), so the read shows whether the
// write landed. Either way it is rolled back ('unavailable'). A third value is another device's ('stale').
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

// undefined removes the key
export interface PlannedWrite {
    name: string
    value?: unknown
}

// The caller holds the queue.
export const writePlan = async (context: LayoutContext, writes: PlannedWrite[]): Promise<LayoutSaveResult> => {
    const outcome = await writeTogether(context, async (log) => {
        for (const write of writes) await log.set(write.name, write.value)
    })

    return 'failed' in outcome ? outcome.failed : 'saved'
}
