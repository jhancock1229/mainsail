import Vue from 'vue'
import { ActionContext, ActionTree } from 'vuex'
import { v4 as uuidv4 } from 'uuid'
import { GuiState, GuiStateLayoutoption } from '@/store/gui/types'
import { RootState } from '@/store/types'
import { getDefaultSnapshot } from './dashboardLayoutDefaults'
import { getDefaultState } from './index'
import {
    LayoutCreateResult,
    LayoutSaveResult,
    inOrder,
    isSameSetting,
    readStoredSetting,
    withStoredValues,
} from './layoutSync'
import {
    DashboardLayoutSnapshot,
    MAX_NAMED_LAYOUTS,
    NamedLayouts,
    PanelDensity,
    captureSnapshot,
    columnLimits,
    customLayoutStates,
    getAllColumnKeys,
    getStoredSnapshot,
    isDashboardViewport,
    isValidWidths,
    redistributeColumns,
    resolveColumns,
    resolveNamedLayouts,
    sanitizeLayoutName,
    uniqueLayoutName,
} from '@/plugins/dashboardNamedLayouts'

type Context = ActionContext<GuiState, RootState>

const ITEMS_KEY = 'dashboard.namedLayouts.items'

// A failed write to the socket. Only this failure is turned into a refusal by a create; any other error is a bug and
// surfaces. A plain class, not an Error: it is only ever caught here, and never needs a stack.
class SocketWriteError {
    constructor(readonly cause: unknown) {}
}

const isSocketWriteError = (error: unknown): error is SocketWriteError => error instanceof SocketWriteError

const emitWrite = (send: () => void): void => {
    try {
        send()
    } catch (error) {
        throw new SocketWriteError(error)
    }
}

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
    'saveHomeArrangement',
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

const applySnapshot = ({ dispatch }: Context, snapshot: DashboardLayoutSnapshot): void => {
    Object.keys(snapshot.panels).forEach((key) => {
        dispatch('replaceSetting', { name: `dashboard.${key}`, value: snapshot.panels[key] })
    })
    customLayoutStates.forEach((layoutState) => {
        dispatch('replaceSetting', {
            name: `dashboard.stateLayouts.${layoutState}`,
            value: snapshot.stateLayouts[layoutState],
        })
    })
    dispatch('replaceSetting', { name: 'dashboard.columns', value: snapshot.columns })
    dispatch('replaceSetting', { name: 'dashboard.panelDensity', value: snapshot.density })
}

// A dashboard that never had a second layout has no stored entry for its only layout.
const materializeActiveLayout = ({ dispatch, state }: Context, named: NamedLayouts): void => {
    if (state.dashboard.namedLayouts?.items?.[named.activeId] !== undefined) return

    const active = named.layouts.find((layout) => layout.id === named.activeId)
    dispatch('replaceSetting', {
        name: `${ITEMS_KEY}.${named.activeId}`,
        value: { name: active?.name ?? '', order: active?.order ?? 0 },
    })
    dispatch('replaceSetting', { name: 'dashboard.namedLayouts.active', value: named.activeId })
}

// 'unavailable': the stored copy could not be read, so the caller must not write over it.
type SyncResult = 'unchanged' | 'updated' | 'active-changed' | 'unavailable'

const syncDashboard = async ({ commit, state }: Context): Promise<SyncResult> => {
    const stored = await readStoredSetting('dashboard')
    if (stored === null) return 'unavailable'

    const fresh = withStoredValues(getDefaultState().dashboard, stored.value)
    if (isSameSetting(fresh, state.dashboard)) return 'unchanged'

    const activeBefore = resolveNamedLayouts(state.dashboard.namedLayouts).activeId
    commit('replaceSetting', { name: 'dashboard', value: fresh })

    return resolveNamedLayouts(fresh.namedLayouts).activeId === activeBefore ? 'updated' : 'active-changed'
}

const switchLayout = async (context: Context, id: string): Promise<LayoutSaveResult> => {
    if ((await syncDashboard(context)) === 'unavailable') return 'unavailable'

    const { dispatch, state } = context
    const named = resolveNamedLayouts(state.dashboard.namedLayouts)
    if (!named.layouts.some((layout) => layout.id === id)) return 'invalid'
    if (id === named.activeId) return 'saved'

    // Dashboard exception to the Home rule of writing only what changed: the dashboard keeps one snapshot object per
    // layout, so the outgoing layout is written whole, with captureSnapshot. Its stored copy is therefore rewritten in
    // full on a switch. Rename does not do this; it writes only the name.
    const fallback = getDefaultSnapshot()
    const outgoing = named.layouts.find((layout) => layout.id === named.activeId)
    dispatch('replaceSetting', {
        name: `${ITEMS_KEY}.${named.activeId}`,
        value: {
            name: outgoing?.name ?? '',
            order: outgoing?.order ?? 0,
            snapshot: captureSnapshot(state.dashboard, fallback),
        },
    })

    const incoming = getStoredSnapshot(state.dashboard.namedLayouts, id, fallback)
    dispatch('replaceSetting', { name: 'dashboard.namedLayouts.active', value: id })
    applySnapshot(context, incoming)

    return 'saved'
}

// Puts the active pointer back to the previous layout when the failed switch had moved it to the new one, then removes the
// new entry. The removal runs even when the restore write fails: a pointer that names a removed layout is worse than a
// pointer that is restored later. The removal is an unacknowledged socket message: a server that fails to delete it
// leaves the entry stored but not active, and it is listed again on the next read.
const removeFailedCreate = ({ dispatch, state }: Context, id: string, previousActive: string): void => {
    try {
        if (resolveNamedLayouts(state.dashboard.namedLayouts).activeId === id) {
            dispatch('replaceSetting', { name: 'dashboard.namedLayouts.active', value: previousActive })
        }
    } finally {
        dispatch('deleteSettingKey', `${ITEMS_KEY}.${id}`)
    }
}

// What a create writes, and what a failed create removes. Always: the new layout's entry under items.<id>, and, when this
// dashboard never had a stored layout, the entry and the active pointer of its only layout (materializeActiveLayout). When
// it is activated, the switch also writes the outgoing layout's whole snapshot, the active pointer and the incoming
// snapshot's settings. A refused create that wrote nothing returns before any write. A create that fails after it wrote
// removes the new entry under items.<id>, and first puts the active pointer back to the previous layout when the switch
// had already pointed it at the new one, so the pointer never names a layout that was removed.
const createLayout = async (
    context: Context,
    payload: { name: string; snapshot?: DashboardLayoutSnapshot; sourceId?: string; activate?: boolean }
): Promise<LayoutCreateResult> => {
    if ((await syncDashboard(context)) === 'unavailable') return { refused: 'unavailable' }

    const { dispatch, state } = context
    const named = resolveNamedLayouts(state.dashboard.namedLayouts)
    const requestedName = sanitizeLayoutName(payload.name)
    if (requestedName === '') return { refused: 'name' }
    if (named.layouts.length >= MAX_NAMED_LAYOUTS) return { refused: 'limit' }

    // When the new layout is also to be made active, the stored copy is read before anything is written. A failed read
    // refuses the create with nothing written.
    const activate = payload.activate ?? true
    if (activate && (await readStoredSetting('dashboard')) === null) return { refused: 'unavailable' }

    const previousActive = named.activeId
    materializeActiveLayout(context, named)

    const fallback = getDefaultSnapshot()
    const copiesStored = payload.sourceId !== undefined && payload.sourceId !== named.activeId
    const snapshot =
        payload.snapshot ??
        (copiesStored
            ? getStoredSnapshot(state.dashboard.namedLayouts, payload.sourceId ?? '', fallback)
            : captureSnapshot(state.dashboard, fallback))

    const id = uuidv4()
    dispatch('replaceSetting', {
        name: `${ITEMS_KEY}.${id}`,
        value: {
            name: uniqueLayoutName(
                requestedName,
                named.layouts.map((layout) => layout.name)
            ),
            order: Math.max(...named.layouts.map((layout) => layout.order)) + 1,
            snapshot,
        },
    })

    if (activate) {
        // The switch reads the stored copy again. Its result is 'saved' only after it has written the active pointer, so
        // the switch is judged by its result alone. When it is refused, the switch wrote nothing, and the writes of
        // materializeActiveLayout still describe the active layout, so they are kept. When a socket write fails inside
        // it, the pointer may already name the new layout, which is why the rollback below checks it. Any other error is
        // not expected and is not caught here.
        let switched: LayoutSaveResult
        try {
            switched = await switchLayout(context, id)
        } catch (error) {
            if (!isSocketWriteError(error)) throw error
            switched = 'unavailable'
        }
        if (switched === 'saved') return { id }

        try {
            removeFailedCreate(context, id, previousActive)
        } catch (error) {
            if (!isSocketWriteError(error)) throw error
        }

        return { refused: 'unavailable' }
    }

    return { id }
}

const renameLayout = async (context: Context, payload: { id: string; name: string }): Promise<LayoutSaveResult> => {
    if ((await syncDashboard(context)) === 'unavailable') return 'unavailable'

    const { dispatch, state } = context
    const named = resolveNamedLayouts(state.dashboard.namedLayouts)
    const requestedName = sanitizeLayoutName(payload.name)
    if (requestedName === '') return 'invalid'
    if (!named.layouts.some((layout) => layout.id === payload.id)) return 'saved'

    const otherNames = named.layouts.filter((layout) => layout.id !== payload.id).map((layout) => layout.name)

    materializeActiveLayout(context, named)
    dispatch('saveSetting', {
        name: `${ITEMS_KEY}.${payload.id}.name`,
        value: uniqueLayoutName(requestedName, otherNames),
    })

    return 'saved'
}

const deleteLayout = async (context: Context, id: string): Promise<LayoutSaveResult> => {
    if ((await syncDashboard(context)) === 'unavailable') return 'unavailable'

    const { dispatch, state } = context
    const named = resolveNamedLayouts(state.dashboard.namedLayouts)
    const index = named.layouts.findIndex((layout) => layout.id === id)
    if (index === -1 || named.layouts.length < 2) return 'saved'

    if (id === named.activeId) {
        const next = named.layouts[index + 1] ?? named.layouts[index - 1]
        const switched = await switchLayout(context, next.id)
        if (switched !== 'saved') return switched
    }

    dispatch('deleteSettingKey', `${ITEMS_KEY}.${id}`)

    return 'saved'
}

export const dashboardLayoutActions: ActionTree<GuiState, RootState> = {
    editDashboardLayout(context, edit: { action: string; payload: unknown }): Promise<LayoutSaveResult> {
        if (editRefusal(edit.action) !== null) return Promise.resolve('invalid')

        return inOrder(async (): Promise<LayoutSaveResult> => {
            const sync = await syncDashboard(context)
            if (sync === 'unavailable') return 'unavailable'
            if (sync === 'active-changed') return 'stale'

            const outcome = await context.dispatch(edit.action, edit.payload)

            return outcome === 'invalid' ? 'invalid' : 'saved'
        })
    },

    replaceSetting({ commit }, payload: { name: string; value: unknown }) {
        commit('replaceSetting', payload)
        emitWrite(() =>
            Vue.$socket.emit('server.database.post_item', {
                namespace: 'mainsail',
                key: payload.name,
                value: payload.value,
            })
        )
    },

    deleteSettingKey({ commit }, name: string) {
        commit('deleteSetting', { name })
        emitWrite(() => Vue.$socket.emit('server.database.delete_item', { namespace: 'mainsail', key: name }))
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

    setDashboardColumnCount({ dispatch, state }, payload: { viewport: string; count: number }): LayoutSaveResult {
        const viewport = payload.viewport
        if (!isDashboardViewport(viewport)) return 'invalid'

        const limits = columnLimits[viewport]
        const requested = payload.count
        if (!Number.isInteger(requested) || requested < limits.min || requested > limits.max) return 'invalid'

        const current = resolveColumns(viewport, state.dashboard.columns?.[viewport])
        const count = resolveColumns(viewport, { count: requested }).count
        if (count === current.count) return 'saved'

        const keys = getAllColumnKeys(viewport)
        const redistribute = (source: Record<string, unknown>): GuiStateLayoutoption[][] => {
            const columns = keys.map((key) => (Array.isArray(source[key]) ? source[key] : []))

            return redistributeColumns(columns, count)
        }

        const idle = state.dashboard as unknown as Record<string, unknown>
        const idleColumns = redistribute(idle)
        keys.forEach((key, index) => {
            const value = idleColumns[index] ?? []
            if (!isSame(idle[key] ?? [], value)) dispatch('replaceSetting', { name: `dashboard.${key}`, value })
        })

        customLayoutStates.forEach((layoutState) => {
            const custom = (state.dashboard.stateLayouts?.[layoutState] ?? {}) as Record<string, unknown>
            if (!keys.some((key) => Array.isArray(custom[key]))) return

            const customColumns = redistribute(custom)
            keys.forEach((key, index) => {
                const name = `dashboard.stateLayouts.${layoutState}.${key}`
                if (index < count) dispatch('replaceSetting', { name, value: customColumns[index] })
                else if (custom[key] !== undefined) dispatch('deleteSettingKey', name)
            })
        })

        dispatch('replaceSetting', {
            name: `dashboard.columns.${viewport}`,
            value: resolveColumns(viewport, { count }),
        })

        return 'saved'
    },

    // Widths that are not valid are refused, not replaced: the caller shows the refusal.
    setDashboardColumnWidths({ dispatch, state }, payload: { viewport: string; widths: number[] }) {
        const viewport = payload.viewport
        if (!isDashboardViewport(viewport)) return 'invalid'

        const current = resolveColumns(viewport, state.dashboard.columns?.[viewport])
        if (!isValidWidths(payload.widths, current.count)) return 'invalid'

        const next = resolveColumns(viewport, { count: current.count, widths: payload.widths })
        if (isSame(current, next)) return 'saved'

        dispatch('replaceSetting', { name: `dashboard.columns.${viewport}`, value: next })

        return 'saved'
    },

    setDashboardPanelDensity({ dispatch }, payload: { name: string; density: PanelDensity }) {
        dispatch('saveSetting', { name: `dashboard.panelDensity.${payload.name}`, value: payload.density })
    },
}
