import { ActionContext, ActionTree } from 'vuex'
import { v4 as uuidv4 } from 'uuid'
import { GuiState } from '@/store/gui/types'
import { RootState } from '@/store/types'
import { getDefaultState } from './index'
import {
    LayoutCreateResult,
    LayoutSaveResult,
    LayoutWrites,
    inOrder,
    isConnected,
    isSameSetting,
    readStoredSetting,
    withStoredValues,
    writePlan,
    writeTogether,
} from './layoutSync'
import { isRecord } from '@/plugins/helpers'
import { sanitizeLayoutName, uniqueLayoutName } from '@/plugins/layoutNames'
import {
    HomeArrangement,
    HomeBlockId,
    HomeColumn,
    HomeColumnMode,
    HomeLayout,
    HomeLayoutEntry,
    HomeLayoutState,
    MAX_HOME_LAYOUTS,
    WhileActionId,
    addBlock,
    checkArrangement,
    defaultHomeArrangement,
    defaultWhileActions,
    homeLayoutStates,
    normalizeHomeLayout,
    normalizeWhileActions,
    removeBlock,
    repairArrangement,
    replaceBlock,
    reorderBlocks,
    resolveHomeLayouts,
    sameArrangement,
    setColumnMode,
} from '@/plugins/shellHomeLayout'

type Context = ActionContext<GuiState, RootState>

const ITEMS_KEY = 'shellHome.items'

// What one change touches. Only the states and actions it names are written. A state is written as its stored columns, with
// only the columns the edit changed replaced (storedStateWrite), so a column that was repaired when it was read is written
// again only when the user edits that column. The one exception is the whole-layout write (needsWholeLayout): a layout that
// is not an object, or whose states are not, cannot hold a single state, so all four states are written as they read,
// repaired and reset ones included.
interface HomeEdit {
    states?: Partial<Record<HomeLayoutState, HomeArrangement>>
    actions?: WhileActionId[]
}

export type HomeSaveResult = LayoutSaveResult

// A change to one state's arrangement, named by what it does. The store computes the arrangement from the layout as it is when
// the change reaches the front of the queue, so two changes made before the first is acknowledged both stay in effect.
export type HomeArrangementIntent =
    | { kind: 'add'; state: HomeLayoutState; index: number; id: HomeBlockId }
    | { kind: 'remove'; state: HomeLayoutState; index: number; id: HomeBlockId }
    | { kind: 'replace'; state: HomeLayoutState; index: number; from: HomeBlockId; to: HomeBlockId }
    | { kind: 'reorder'; state: HomeLayoutState; index: number; blocks: HomeBlockId[] }
    | { kind: 'mode'; state: HomeLayoutState; index: number; mode: HomeColumnMode }

export type HomeEditIntent = HomeArrangementIntent | { kind: 'action'; position: number; action: WhileActionId }

// Every Home edit names the layout it was made on. The edit is written to that layout only: when another layout is active by the
// time it reaches the front of the queue, the edit is refused as stale, and nothing is written to the layout that is active now.
export interface HomeLayoutEdit<T> {
    layoutId: string
    edit: T
}

type HomeSync = 'current' | 'changed-elsewhere' | 'unavailable'

// A failed read is not the same as an empty database: the caller must not write over a copy it could not see. Every Home
// change starts here, so the connection is checked here: before the read, and again after it, since the read waits on the
// socket. A write is refused, not lost, while the socket is closed.
const syncHome = async ({ commit, state }: Context): Promise<HomeSync> => {
    if (!isConnected()) return 'unavailable'

    const stored = await readStoredSetting('shellHome')
    if (stored === null || !isConnected()) return 'unavailable'

    const fresh = withStoredValues(getDefaultState().shellHome, stored.value)
    if (isSameSetting(fresh, state.shellHome)) return 'current'

    const activeBefore = resolveHomeLayouts(state.shellHome).activeId
    commit('replaceSetting', { name: 'shellHome', value: fresh })

    return resolveHomeLayouts(fresh).activeId === activeBefore ? 'current' : 'changed-elsewhere'
}

const isAbsent = (value: unknown): boolean => value === undefined || value === null

const isStored = (context: Context, id: string): boolean => !isAbsent(context.state.shellHome?.items?.[id])

// A stored item that is not an object is not a layout, so an edit is refused.
const isWritable = (context: Context, id: string): boolean => {
    const item: unknown = context.state.shellHome?.items?.[id]

    return isAbsent(item) || isRecord(item)
}

// A stored layout, or its states, that is not an object cannot take a state written into it, so the whole layout is
// written instead. Every state of such a layout was reset on read, so the layout is stored as it reads with the edit:
// this is the one write that stores the repaired or reset states that the edit does not touch.
const needsWholeLayout = (context: Context, id: string): boolean => {
    const item: unknown = context.state.shellHome?.items?.[id]
    if (!isRecord(item) || isAbsent(item.layout)) return false
    if (!isRecord(item.layout)) return true

    return !isAbsent(item.layout.states) && !isRecord(item.layout.states)
}

const editedLayout = (layout: HomeLayout, edit: HomeEdit): HomeLayout => ({
    states: { ...layout.states, ...edit.states },
    actions: edit.actions ?? layout.actions,
})

const itemKey = (id: string): string => `${ITEMS_KEY}.${id}`

// A layout that was never stored has only the default arrangement, so storing its name and order adds nothing else.
const storeItemIfMissing = async (log: LayoutWrites, context: Context, entry: HomeLayoutEntry): Promise<void> => {
    if (isStored(context, entry.id)) return

    await log.set(itemKey(entry.id), { name: entry.name, order: entry.order })
}

// The value stored for one state, as it is stored. Undefined when the layout or the state is not stored.
const storedState = (context: Context, id: string, state: HomeLayoutState): unknown => {
    const item: unknown = context.state.shellHome?.items?.[id]
    const layout = isRecord(item) ? item.layout : undefined
    const states = isRecord(layout) ? layout.states : undefined

    return isRecord(states) ? states[state] : undefined
}

// The value a state is written with. The columns the edit did not change keep their stored values, as they are stored, so a
// column that was repaired on read is not written in its repaired form. The columns that changed are the edit's. When the
// result would not read back as the edited arrangement, the edited arrangement is written whole instead, so the screen never
// shows something other than what was saved; the columns that the edit did not change are then written as they read.
const storedStateWrite = (
    state: HomeLayoutState,
    shown: HomeArrangement,
    stored: unknown,
    edited: HomeArrangement
): HomeArrangement => {
    if (!Array.isArray(stored)) return edited

    const merged = edited.map((column, index) => {
        if (!sameArrangement([column], [shown[index]])) return column
        if (index < stored.length) return stored[index] as HomeColumn

        return shown[index]
    })
    const written = sameArrangement(repairArrangement(state, merged).columns, edited) ? merged : edited

    // A stored column past the screen's columns is neither shown nor edited, so it is kept as it is stored, not dropped.
    return [...written, ...(stored.slice(edited.length) as HomeColumn[])]
}

const writeEdit = async (
    log: LayoutWrites,
    context: Context,
    entry: HomeLayoutEntry,
    edit: HomeEdit
): Promise<void> => {
    await storeItemIfMissing(log, context, entry)

    if (needsWholeLayout(context, entry.id)) {
        await log.set(`${itemKey(entry.id)}.layout`, editedLayout(entry.layout, edit))

        return
    }

    for (const state of homeLayoutStates) {
        const columns = edit.states?.[state]
        if (columns === undefined) continue

        const value = storedStateWrite(
            state,
            entry.layout.states[state],
            storedState(context, entry.id, state),
            columns
        )
        await log.set(`${itemKey(entry.id)}.layout.states.${state}`, value)
    }
    if (edit.actions !== undefined) {
        await log.set(`${itemKey(entry.id)}.layout.actions`, edit.actions)
    }
}

const stateEdit = (state: HomeLayoutState, columns: HomeArrangement): HomeEdit => {
    const states: HomeEdit['states'] = {}
    states[state] = columns

    return { states }
}

// The edit is planned from the layout it was made on, as it is read after the sync, so it is never planned from a copy made earlier.
type EditPlan = (layout: HomeLayout) => HomeEdit | null

// The layout switches, creations and deletions this device has run. The queue runs one action at a time, so a change that
// finished after an edit was queued was queued before that edit: an edit that then finds its layout changed was refused
// because of this device's own change, and not because another device made one.
let ownLayoutChanges = 0

const ownLayoutChange = <T>(task: () => Promise<T>): Promise<T> =>
    inOrder(async () => {
        try {
            return await task()
        } finally {
            ownLayoutChanges += 1
        }
    })

const saveLayoutEdit = (context: Context, layoutId: string, plan: EditPlan): Promise<HomeSaveResult> => {
    const seen = ownLayoutChanges

    return inOrder(() => changeLayout(context, layoutId, plan, seen))
}

const fixedEdit =
    (edit: HomeEdit): EditPlan =>
    () =>
        edit

const arrangementFor = (intent: HomeArrangementIntent, columns: HomeArrangement): HomeArrangement | null => {
    switch (intent.kind) {
        case 'add':
            return addBlock(intent.state, columns, intent.index, intent.id)
        case 'remove':
            return removeBlock(intent.state, columns, intent.index, intent.id)
        case 'replace':
            return replaceBlock(intent.state, columns, intent.index, intent.from, intent.to)
        case 'reorder':
            return reorderBlocks(intent.state, columns, intent.index, intent.blocks)
        case 'mode':
            return setColumnMode(intent.state, columns, intent.index, intent.mode)
    }
}

// The same swap the editor used to make: the action moves to the position, and the one that was there takes its place.
const swappedActions = (current: WhileActionId[], position: number, action: WhileActionId): WhileActionId[] => {
    const actions = [...current]
    const swapWith = actions.indexOf(action)
    if (swapWith !== -1) actions[swapWith] = actions[position]
    actions[position] = action

    return actions
}

const editFor = (intent: HomeEditIntent): EditPlan => {
    return (layout) => {
        if (intent.kind === 'action') {
            const actions = swappedActions(layout.actions, intent.position, intent.action)

            return normalizeWhileActions(actions).join() === actions.join() ? { actions } : null
        }

        const next = arrangementFor(intent, layout.states[intent.state])
        if (next === null || checkArrangement(intent.state, next) !== null) return null

        return stateEdit(intent.state, next)
    }
}

// `seen` is the count of this device's layout changes when the edit was queued (see ownLayoutChanges).
const changeLayout = async (
    context: Context,
    layoutId: string,
    plan: EditPlan,
    seen: number
): Promise<HomeSaveResult> => {
    const sync = await syncHome(context)
    if (sync === 'unavailable') return 'unavailable'
    if (sync === 'changed-elsewhere') return 'stale'

    // The edit is written to the layout it was made on, and only while that layout is the active one.
    const home = resolveHomeLayouts(context.state.shellHome)
    const active = home.layouts.find((entry) => entry.id === layoutId)
    if (home.activeId !== layoutId || active === undefined) return ownLayoutChanges === seen ? 'stale' : 'queued'
    if (!isWritable(context, active.id)) return 'invalid'

    const edit = plan(active.layout)
    if (edit === null) return 'invalid'

    const outcome = await writeTogether(context, async (log) => {
        await writeEdit(log, context, active, edit)
        if (context.state.shellHome?.active !== active.id) await log.set('shellHome.active', active.id)
    })

    return 'failed' in outcome ? outcome.failed : 'saved'
}

export const shellHomeActions: ActionTree<GuiState, RootState> = {
    // The editor's changes. Each one is applied to the layout it was made on, as that layout is when it reaches the front of the queue.
    saveHomeEdit(context, payload: HomeLayoutEdit<HomeEditIntent>): Promise<HomeSaveResult> {
        return saveLayoutEdit(context, payload.layoutId, editFor(payload.edit))
    },

    saveHomeActions(context, payload: HomeLayoutEdit<WhileActionId[]>): Promise<HomeSaveResult> {
        const actions = payload.edit
        if (normalizeWhileActions(actions).join() !== actions.join()) return Promise.resolve('invalid')

        return saveLayoutEdit(context, payload.layoutId, fixedEdit({ actions: [...actions] }))
    },

    resetHomeArrangement(context, payload: HomeLayoutEdit<HomeLayoutState>): Promise<HomeSaveResult> {
        const state = payload.edit
        const edit = stateEdit(state, defaultHomeArrangement(state))
        if (state === 'printing') edit.actions = [...defaultWhileActions]

        return saveLayoutEdit(context, payload.layoutId, fixedEdit(edit))
    },

    createHomeLayout(
        context,
        payload: { name: string; layout?: HomeLayout; sourceId?: string; activate?: boolean }
    ): Promise<LayoutCreateResult> {
        return ownLayoutChange(() => createLayout(context, payload))
    },

    switchHomeLayout(context, id: string): Promise<HomeSaveResult> {
        return ownLayoutChange(() => switchLayout(context, id))
    },

    renameHomeLayout(context, payload: { id: string; name: string }): Promise<HomeSaveResult> {
        return inOrder(() => renameLayout(context, payload))
    },

    deleteHomeLayout(context, id: string): Promise<HomeSaveResult> {
        return ownLayoutChange(() => deleteLayout(context, id))
    },

    // Whether the layout menu is shown on the Home page. A plain setting, written and acknowledged like a layout change.
    setHomeMenuVisible(context, visible: boolean): Promise<HomeSaveResult> {
        if (typeof visible !== 'boolean') return Promise.resolve('invalid')

        return inOrder(() => writePlan(context, [{ name: 'shellHome.showMenu', value: visible }]))
    },
}

// A copy of what is stored for a layout, so the copy reads back exactly as the original did.
const storedLayoutCopy = (context: Context, id: string): unknown => {
    const item = context.state.shellHome?.items?.[id]
    const layout = isRecord(item) ? item.layout : undefined

    return layout === undefined ? undefined : JSON.parse(JSON.stringify(layout))
}

const createLayout = async (
    context: Context,
    payload: { name: string; layout?: HomeLayout; sourceId?: string; activate?: boolean }
): Promise<LayoutCreateResult> => {
    if ((await syncHome(context)) === 'unavailable') return { refused: 'unavailable' }

    const { state } = context
    const home = resolveHomeLayouts(state.shellHome)
    const requestedName = sanitizeLayoutName(payload.name)
    if (requestedName === '') return { refused: 'name' }
    if (home.layouts.length >= MAX_HOME_LAYOUTS) return { refused: 'limit' }

    const source = home.layouts.find((entry) => entry.id === (payload.sourceId ?? home.activeId)) ?? home.layouts[0]
    const layout =
        payload.layout !== undefined ? normalizeHomeLayout(payload.layout) : storedLayoutCopy(context, source.id)
    const name = uniqueLayoutName(
        requestedName,
        home.layouts.map((entry) => entry.name)
    )
    const order = Math.max(...home.layouts.map((entry) => entry.order)) + 1
    const id = uuidv4()

    const outcome = await writeTogether(context, async (log) => {
        for (const entry of home.layouts) await storeItemIfMissing(log, context, entry)
        await log.set(itemKey(id), { name, order, ...(layout === undefined ? {} : { layout }) })
        await log.set('shellHome.active', (payload.activate ?? true) ? id : home.activeId)
    })

    return 'failed' in outcome ? { refused: outcome.failed } : { id }
}

const switchLayout = async (context: Context, id: string): Promise<HomeSaveResult> => {
    if ((await syncHome(context)) === 'unavailable') return 'unavailable'

    const home = resolveHomeLayouts(context.state.shellHome)
    if (!home.layouts.some((entry) => entry.id === id)) return 'invalid'
    if (id === home.activeId) return 'saved'

    const outcome = await writeTogether(context, (log) => log.set('shellHome.active', id))

    return 'failed' in outcome ? outcome.failed : 'saved'
}

const renameLayout = async (context: Context, payload: { id: string; name: string }): Promise<HomeSaveResult> => {
    if ((await syncHome(context)) === 'unavailable') return 'unavailable'

    const home = resolveHomeLayouts(context.state.shellHome)
    const entry = home.layouts.find((layout) => layout.id === payload.id)
    const requestedName = sanitizeLayoutName(payload.name)
    if (entry === undefined || requestedName === '') return 'invalid'

    const otherNames = home.layouts.filter((layout) => layout.id !== payload.id).map((layout) => layout.name)
    const name = uniqueLayoutName(requestedName, otherNames)

    // Only the name is written. The arrangement stays exactly as it is stored, whatever it reads back as.
    const outcome = await writeTogether(context, (log) =>
        isStored(context, entry.id)
            ? log.set(`${itemKey(entry.id)}.name`, name)
            : log.set(itemKey(entry.id), { name, order: entry.order })
    )

    return 'failed' in outcome ? outcome.failed : 'saved'
}

const deleteLayout = async (context: Context, id: string): Promise<HomeSaveResult> => {
    if ((await syncHome(context)) === 'unavailable') return 'unavailable'

    const home = resolveHomeLayouts(context.state.shellHome)
    const index = home.layouts.findIndex((entry) => entry.id === id)
    if (index === -1) return 'invalid'
    if (home.layouts.length < 2) return 'saved'

    const outcome = await writeTogether(context, async (log) => {
        // A deleted active layout is switched away from first, so the pointer never names a layout that is removed.
        if (id === home.activeId) {
            const next = home.layouts[index + 1] ?? home.layouts[index - 1]
            await log.set('shellHome.active', next.id)
        }
        await log.remove(itemKey(id))
    })

    return 'failed' in outcome ? outcome.failed : 'saved'
}
