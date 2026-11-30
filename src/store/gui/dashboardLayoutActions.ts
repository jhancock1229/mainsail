import { ActionContext, ActionTree } from 'vuex'
import { v4 as uuidv4 } from 'uuid'
import { GuiState, GuiStateLayoutoption } from '@/store/gui/types'
import { RootState } from '@/store/types'
import { getDefaultSnapshot } from './dashboardLayoutDefaults'
import { getDefaultState } from './index'
import {
    LayoutCreateResult,
    LayoutSaveResult,
    LayoutWrites,
    PlannedWrite,
    inOrder,
    isConnected,
    isSameSetting,
    readStoredSetting,
    withStoredValues,
    writePlan,
    writeTogether,
} from './layoutSync'
import {
    DashboardLayoutSnapshot,
    DashboardViewport,
    MAX_NAMED_LAYOUTS,
    NamedLayouts,
    PanelDensity,
    captureSnapshot,
    columnLimits,
    customLayoutStates,
    dashboardViewports,
    getAllColumnKeys,
    getStoredSnapshot,
    isDashboardViewport,
    isValidWidths,
    redistributeColumns,
    removePanelFromSnapshot,
    resolveColumns,
    resolveNamedLayouts,
    sanitizeLayoutName,
    uniqueLayoutName,
} from '@/plugins/dashboardNamedLayouts'

type Context = ActionContext<GuiState, RootState>

const ITEMS_KEY = 'dashboard.namedLayouts.items'

// Every action that takes a slot in the layout queue. An edit that dispatched one of them from inside the queue would
// wait for a slot that only it can free, so these are refused as edits.
const queuedActions = [
    'editDashboardLayout',
    'createDashboardLayout',
    'switchDashboardLayout',
    'renameDashboardLayout',
    'deleteDashboardLayout',
    'createHomeLayout',
    'switchHomeLayout',
    'renameHomeLayout',
    'deleteHomeLayout',
    'saveHomeEdit',
    'saveHomeActions',
    'resetHomeArrangement',
]

// The only actions an edit may name. Anything else is unknown and refused, not saved. saveSetting is not one of them:
// an edit that could write any key would bypass the checks of the named edits.
const editableActions = [
    'saveStateLayout',
    'resetStateLayout',
    'setDashboardColumnCount',
    'setDashboardColumnWidths',
    'setDashboardPanelDensity',
]

// Why an edit cannot name an action: a queued action would wait on the queue the edit is already in, and anything
// that is not an edit is unknown. Null when the edit may run.
export const editRefusal = (action: string): 'queued' | 'unknown' | null => {
    if (queuedActions.includes(action)) return 'queued'
    if (!editableActions.includes(action)) return 'unknown'

    return null
}

const isSame = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

// Every dashboard.* setting a snapshot holds, as the writes that store it.
const snapshotWrites = (snapshot: DashboardLayoutSnapshot): { name: string; value: unknown }[] => [
    ...Object.keys(snapshot.panels).map((key) => ({ name: `dashboard.${key}`, value: snapshot.panels[key] })),
    ...customLayoutStates.map((layoutState) => ({
        name: `dashboard.stateLayouts.${layoutState}`,
        value: snapshot.stateLayouts[layoutState],
    })),
    { name: 'dashboard.columns', value: snapshot.columns },
    { name: 'dashboard.panelDensity', value: snapshot.density },
]

// Every write goes through the log: each is acknowledged by the server before it is applied, in order.
const applySnapshot = async (log: LayoutWrites, snapshot: DashboardLayoutSnapshot): Promise<void> => {
    for (const { name, value } of snapshotWrites(snapshot)) await log.set(name, value)
}

// A dashboard that never had a second layout has no stored entry for its only layout.
const materializeActiveLayout = async (log: LayoutWrites, { state }: Context, named: NamedLayouts): Promise<void> => {
    if (state.dashboard.namedLayouts?.items?.[named.activeId] !== undefined) return

    const active = named.layouts.find((layout) => layout.id === named.activeId)
    await log.set(`${ITEMS_KEY}.${named.activeId}`, { name: active?.name ?? '', order: active?.order ?? 0 })
    await log.set('dashboard.namedLayouts.active', named.activeId)
}

// 'unavailable': the stored copy could not be read, so the caller must not write over it.
type SyncResult = 'unchanged' | 'updated' | 'active-changed' | 'unavailable'

const syncDashboard = async ({ commit, state }: Pick<Context, 'commit' | 'state'>): Promise<SyncResult> => {
    const stored = await readStoredSetting('dashboard')
    if (stored === null) return 'unavailable'

    const fresh = withStoredValues(getDefaultState().dashboard, stored.value)
    if (isSameSetting(fresh, state.dashboard)) return 'unchanged'

    const activeBefore = resolveNamedLayouts(state.dashboard.namedLayouts).activeId
    commit('replaceSetting', { name: 'dashboard', value: fresh })

    return resolveNamedLayouts(fresh.namedLayouts).activeId === activeBefore ? 'updated' : 'active-changed'
}

// The writes of a switch to a stored layout: the outgoing layout is written whole, with its panels as they are now, then the
// active pointer, then the incoming snapshot. Dashboard exception to the Home rule of writing only what changed: the dashboard
// keeps one snapshot object per layout, so the outgoing layout's stored copy is rewritten in full on a switch.
const writeSwitch = async (log: LayoutWrites, context: Context, named: NamedLayouts, id: string): Promise<void> => {
    const { state } = context
    const fallback = getDefaultSnapshot()
    const outgoing = named.layouts.find((layout) => layout.id === named.activeId)
    const previous = captureSnapshot(state.dashboard, fallback)

    await log.set(`${ITEMS_KEY}.${named.activeId}`, {
        name: outgoing?.name ?? '',
        order: outgoing?.order ?? 0,
        snapshot: previous,
    })

    const incoming = getStoredSnapshot(state.dashboard.namedLayouts, id, fallback)
    await log.set('dashboard.namedLayouts.active', id)
    await applySnapshot(log, incoming)
}

const switchLayout = async (context: Context, id: string): Promise<LayoutSaveResult> => {
    if (!isConnected()) return 'unavailable'
    if ((await syncDashboard(context)) === 'unavailable') return 'unavailable'
    // The sync waits on the socket, which may have closed since the check above: checked again before the first write.
    if (!isConnected()) return 'unavailable'

    const named = resolveNamedLayouts(context.state.dashboard.namedLayouts)
    if (!named.layouts.some((layout) => layout.id === id)) return 'invalid'
    if (id === named.activeId) return 'saved'

    const outcome = await writeTogether(context, (log) => writeSwitch(log, context, named, id))

    return 'failed' in outcome ? outcome.failed : 'saved'
}

// What a create writes, and what a failure puts back: the new layout's entry under items.<id>, and, when this dashboard never
// had a stored layout, the entry and the active pointer of its only layout. When it is activated, the switch writes follow.
// A refused create that wrote nothing returns before any write. A failure after the first write puts every write back, so
// the new entry is removed by an acknowledged delete, and the pointer and panels return to what they were.
const createLayout = async (
    context: Context,
    payload: { name: string; snapshot?: DashboardLayoutSnapshot; sourceId?: string; activate?: boolean }
): Promise<LayoutCreateResult> => {
    if (!isConnected()) return { refused: 'unavailable' }
    if ((await syncDashboard(context)) === 'unavailable') return { refused: 'unavailable' }

    const { state } = context
    const named = resolveNamedLayouts(state.dashboard.namedLayouts)
    const requestedName = sanitizeLayoutName(payload.name)
    if (requestedName === '') return { refused: 'name' }
    if (named.layouts.length >= MAX_NAMED_LAYOUTS) return { refused: 'limit' }

    // When the new layout is also to be made active, the stored copy is read before anything is written. A failed read
    // refuses the create with nothing written.
    const activate = payload.activate ?? true
    if (activate && (await readStoredSetting('dashboard')) === null) return { refused: 'unavailable' }
    // The awaits above wait on the socket, which may have closed since the check at the top: checked before the first write.
    if (!isConnected()) return { refused: 'unavailable' }

    const fallback = getDefaultSnapshot()
    const copiesStored = payload.sourceId !== undefined && payload.sourceId !== named.activeId
    const snapshot =
        payload.snapshot ??
        (copiesStored
            ? getStoredSnapshot(state.dashboard.namedLayouts, payload.sourceId ?? '', fallback)
            : captureSnapshot(state.dashboard, fallback))
    const name = uniqueLayoutName(
        requestedName,
        named.layouts.map((layout) => layout.name)
    )
    const order = Math.max(...named.layouts.map((layout) => layout.order)) + 1
    const id = uuidv4()

    const outcome = await writeTogether(context, async (log) => {
        await materializeActiveLayout(log, context, named)
        await log.set(`${ITEMS_KEY}.${id}`, { name, order, snapshot })
        if (activate) await writeSwitch(log, context, named, id)
    })

    return 'failed' in outcome ? { refused: outcome.failed } : { id }
}

const renameLayout = async (context: Context, payload: { id: string; name: string }): Promise<LayoutSaveResult> => {
    if (!isConnected()) return 'unavailable'
    if ((await syncDashboard(context)) === 'unavailable') return 'unavailable'
    if (!isConnected()) return 'unavailable'

    const named = resolveNamedLayouts(context.state.dashboard.namedLayouts)
    const requestedName = sanitizeLayoutName(payload.name)
    if (requestedName === '') return 'invalid'
    if (!named.layouts.some((layout) => layout.id === payload.id)) return 'saved'

    const otherNames = named.layouts.filter((layout) => layout.id !== payload.id).map((layout) => layout.name)
    const name = uniqueLayoutName(requestedName, otherNames)

    const outcome = await writeTogether(context, async (log) => {
        await materializeActiveLayout(log, context, named)
        await log.set(`${ITEMS_KEY}.${payload.id}.name`, name)
    })

    return 'failed' in outcome ? outcome.failed : 'saved'
}

const deleteLayout = async (context: Context, id: string): Promise<LayoutSaveResult> => {
    if (!isConnected()) return 'unavailable'
    if ((await syncDashboard(context)) === 'unavailable') return 'unavailable'
    if (!isConnected()) return 'unavailable'

    const named = resolveNamedLayouts(context.state.dashboard.namedLayouts)
    const index = named.layouts.findIndex((layout) => layout.id === id)
    if (index === -1 || named.layouts.length < 2) return 'saved'

    const outcome = await writeTogether(context, async (log) => {
        // A deleted active layout is switched away from first, so the pointer never names a layout that is removed.
        if (id === named.activeId) {
            const next = named.layouts[index + 1] ?? named.layouts[index - 1]
            await writeSwitch(log, context, named, next.id)
        }
        await log.remove(`${ITEMS_KEY}.${id}`)
    })

    return 'failed' in outcome ? outcome.failed : 'saved'
}

// The writes that set the columns of a viewport to count. Every column the count changes is planned from the state read here.
export const columnCountWrites = (state: GuiState, viewport: DashboardViewport, count: number): PlannedWrite[] => {
    const writes: PlannedWrite[] = []
    const keys = getAllColumnKeys(viewport)
    const redistribute = (source: Record<string, unknown>): GuiStateLayoutoption[][] => {
        const columns = keys.map((key) => (Array.isArray(source[key]) ? source[key] : []))

        return redistributeColumns(columns, count)
    }

    const idle = state.dashboard as unknown as Record<string, unknown>
    const idleColumns = redistribute(idle)
    keys.forEach((key, index) => {
        const value = idleColumns[index] ?? []
        if (!isSame(idle[key] ?? [], value)) writes.push({ name: `dashboard.${key}`, value })
    })

    customLayoutStates.forEach((layoutState) => {
        const custom = (state.dashboard.stateLayouts?.[layoutState] ?? {}) as Record<string, unknown>
        if (!keys.some((key) => Array.isArray(custom[key]))) return

        const customColumns = redistribute(custom)
        keys.forEach((key, index) => {
            const name = `dashboard.stateLayouts.${layoutState}.${key}`
            if (index < count) writes.push({ name, value: customColumns[index] })
            else if (custom[key] !== undefined) writes.push({ name })
        })
    })

    writes.push({ name: `dashboard.columns.${viewport}`, value: resolveColumns(viewport, { count }) })

    return writes
}

// The writes that remove one panel from every dashboard layout that holds it: the columns, the printer state layouts, its
// density and each named layout's snapshot. Planned from the state read here, so a removal is one acknowledged operation.
export const panelRemovalWrites = (state: GuiState, panelName: string): PlannedWrite[] => {
    const writes: PlannedWrite[] = []
    const layouts = dashboardViewports.flatMap((viewport) => getAllColumnKeys(viewport))
    const without = (list: GuiStateLayoutoption[]): GuiStateLayoutoption[] =>
        list.filter((layoutPos) => layoutPos.name !== panelName)
    const columns = state.dashboard as unknown as Record<string, unknown>

    layouts.forEach((layoutname) => {
        const layoutArray = columns[layoutname]
        if (!Array.isArray(layoutArray)) return
        if (!layoutArray.some((layoutPos: GuiStateLayoutoption) => layoutPos.name === panelName)) return

        writes.push({ name: `dashboard.${layoutname}`, value: without(layoutArray) })
    })

    customLayoutStates.forEach((layoutState) => {
        const stateColumns = (state.dashboard.stateLayouts?.[layoutState] ?? {}) as Record<string, unknown>
        layouts.forEach((layoutname) => {
            const layoutArray = stateColumns[layoutname]
            if (!Array.isArray(layoutArray)) return
            if (!layoutArray.some((layoutPos: GuiStateLayoutoption) => layoutPos.name === panelName)) return

            writes.push({ name: `dashboard.stateLayouts.${layoutState}.${layoutname}`, value: without(layoutArray) })
        })
    })

    if (state.dashboard.panelDensity?.[panelName] !== undefined) {
        writes.push({ name: `dashboard.panelDensity.${panelName}` })
    }

    const items = state.dashboard.namedLayouts?.items ?? {}
    Object.keys(items).forEach((layoutId) => {
        const snapshot = removePanelFromSnapshot(items[layoutId]?.snapshot, panelName)
        if (snapshot === null) return

        writes.push({ name: `dashboard.namedLayouts.items.${layoutId}`, value: { ...items[layoutId], snapshot } })
    })

    return writes
}

// Runs a plan of writes in the queue, for an action outside the dashboard edits (a macro group's removal). The dashboard is
// synced first, and `plan` is called after the sync, so the writes are planned from the state as it is then: never from a copy
// read before an earlier edit in the queue was acknowledged.
export const planInOrder = (
    context: { commit: Context['commit']; state: GuiState },
    plan: (state: GuiState) => PlannedWrite[]
): Promise<LayoutSaveResult> =>
    inOrder(async (): Promise<LayoutSaveResult> => {
        if ((await syncDashboard(context)) === 'unavailable') return 'unavailable'

        return writePlan(context, plan(context.state))
    })

export const dashboardLayoutActions: ActionTree<GuiState, RootState> = {
    // Every edit runs in the queue. Its writes are acknowledged one by one; the outcome is the one the edit reports, so a
    // dropped write is a failure here and not 'saved'.
    editDashboardLayout(context, edit: { action: string; payload: unknown }): Promise<LayoutSaveResult> {
        if (editRefusal(edit.action) !== null) return Promise.resolve('invalid')

        return inOrder(async (): Promise<LayoutSaveResult> => {
            const sync = await syncDashboard(context)
            if (sync === 'unavailable') return 'unavailable'
            if (sync === 'active-changed') return 'stale'

            return (await context.dispatch(edit.action, edit.payload)) as LayoutSaveResult
        })
    },

    switchDashboardLayout(context, id: string): Promise<LayoutSaveResult> {
        return inOrder(() => switchLayout(context, id))
    },

    createDashboardLayout(
        context,
        payload: { name: string; snapshot?: DashboardLayoutSnapshot; sourceId?: string; activate?: boolean }
    ): Promise<LayoutCreateResult> {
        return inOrder(() => createLayout(context, payload))
    },

    renameDashboardLayout(context, payload: { id: string; name: string }): Promise<LayoutSaveResult> {
        return inOrder(() => renameLayout(context, payload))
    },

    deleteDashboardLayout(context, id: string): Promise<LayoutSaveResult> {
        return inOrder(() => deleteLayout(context, id))
    },

    setDashboardColumnCount(context, payload: { viewport: string; count: number }): Promise<LayoutSaveResult> {
        const viewport = payload.viewport
        if (!isDashboardViewport(viewport)) return Promise.resolve('invalid')

        const limits = columnLimits[viewport]
        const requested = payload.count
        if (!Number.isInteger(requested) || requested < limits.min || requested > limits.max) {
            return Promise.resolve('invalid')
        }

        const current = resolveColumns(viewport, context.state.dashboard.columns?.[viewport])
        const count = resolveColumns(viewport, { count: requested }).count
        if (count === current.count) return Promise.resolve('saved')

        return writePlan(context, columnCountWrites(context.state, viewport, count))
    },

    // Widths that are not valid are refused, not replaced: the caller shows the refusal.
    setDashboardColumnWidths(context, payload: { viewport: string; widths: number[] }): Promise<LayoutSaveResult> {
        const viewport = payload.viewport
        if (!isDashboardViewport(viewport)) return Promise.resolve('invalid')

        const current = resolveColumns(viewport, context.state.dashboard.columns?.[viewport])
        if (!isValidWidths(payload.widths, current.count)) return Promise.resolve('invalid')

        const next = resolveColumns(viewport, { count: current.count, widths: payload.widths })
        if (isSame(current, next)) return Promise.resolve('saved')

        return writePlan(context, [{ name: `dashboard.columns.${viewport}`, value: next }])
    },

    setDashboardPanelDensity(context, payload: { name: string; density: PanelDensity }): Promise<LayoutSaveResult> {
        return writePlan(context, [{ name: `dashboard.panelDensity.${payload.name}`, value: payload.density }])
    },
}
