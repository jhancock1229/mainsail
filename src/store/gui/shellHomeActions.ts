import { ActionContext, ActionTree } from 'vuex'
import { v4 as uuidv4 } from 'uuid'
import { GuiState } from '@/store/gui/types'
import { RootState } from '@/store/types'
import { getDefaultState } from './index'
import {
    LayoutCreateResult,
    LayoutSaveResult,
    inOrder,
    isSameSetting,
    readStoredSetting,
    withStoredValues,
} from './layoutSync'
import { isRecord } from '@/plugins/helpers'
import { sanitizeLayoutName, uniqueLayoutName } from '@/plugins/layoutNames'
import {
    HomeArrangement,
    HomeLayout,
    HomeLayoutEntry,
    HomeLayoutState,
    MAX_HOME_LAYOUTS,
    WhileActionId,
    checkArrangement,
    defaultHomeArrangement,
    defaultWhileActions,
    homeLayoutStates,
    normalizeHomeLayout,
    normalizeWhileActions,
    resolveHomeLayouts,
} from '@/plugins/shellHomeLayout'

type Context = ActionContext<GuiState, RootState>

const ITEMS_KEY = 'shellHome.items'

// What one change touches. Only the states and actions it names are written; everything else stays as it was stored,
// including states that were repaired when they were read.
interface HomeEdit {
    states?: Partial<Record<HomeLayoutState, HomeArrangement>>
    actions?: WhileActionId[]
}

export type HomeSaveResult = LayoutSaveResult

type HomeSync = 'current' | 'changed-elsewhere' | 'unavailable'

// A failed read is not the same as an empty database: the caller must not write over a copy it could not see.
const syncHome = async ({ commit, state }: Context): Promise<HomeSync> => {
    const stored = await readStoredSetting('shellHome')
    if (stored === null) return 'unavailable'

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
// written instead. Every state of such a layout was reset on read, so the layout is stored as it reads with the edit.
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
const storeItemIfMissing = (context: Context, entry: HomeLayoutEntry): void => {
    if (isStored(context, entry.id)) return

    context.dispatch('replaceSetting', {
        name: itemKey(entry.id),
        value: { name: entry.name, order: entry.order },
    })
}

const writeEdit = (context: Context, entry: HomeLayoutEntry, edit: HomeEdit): void => {
    const { dispatch } = context
    storeItemIfMissing(context, entry)

    if (needsWholeLayout(context, entry.id)) {
        dispatch('replaceSetting', { name: `${itemKey(entry.id)}.layout`, value: editedLayout(entry.layout, edit) })

        return
    }

    homeLayoutStates.forEach((state) => {
        const columns = edit.states?.[state]
        if (columns !== undefined) {
            dispatch('replaceSetting', { name: `${itemKey(entry.id)}.layout.states.${state}`, value: columns })
        }
    })
    if (edit.actions !== undefined) {
        dispatch('replaceSetting', { name: `${itemKey(entry.id)}.layout.actions`, value: edit.actions })
    }
}

const stateEdit = (state: HomeLayoutState, columns: HomeArrangement): HomeEdit => {
    const states: HomeEdit['states'] = {}
    states[state] = columns

    return { states }
}

const saveActiveLayout = (context: Context, edit: HomeEdit): Promise<HomeSaveResult> => {
    return inOrder(() => changeActiveLayout(context, edit))
}

const changeActiveLayout = async (context: Context, edit: HomeEdit): Promise<HomeSaveResult> => {
    const sync = await syncHome(context)
    if (sync === 'unavailable') return 'unavailable'
    if (sync === 'changed-elsewhere') return 'stale'

    const home = resolveHomeLayouts(context.state.shellHome)
    const active = home.layouts.find((entry) => entry.id === home.activeId) ?? home.layouts[0]
    if (!isWritable(context, active.id)) return 'invalid'

    writeEdit(context, active, edit)
    if (context.state.shellHome?.active !== active.id) {
        context.dispatch('replaceSetting', { name: 'shellHome.active', value: active.id })
    }

    return 'saved'
}

export const shellHomeActions: ActionTree<GuiState, RootState> = {
    saveHomeArrangement(
        context,
        payload: { state: HomeLayoutState; columns: HomeArrangement }
    ): Promise<HomeSaveResult> {
        if (checkArrangement(payload.state, payload.columns) !== null) return Promise.resolve('invalid')

        return saveActiveLayout(context, stateEdit(payload.state, payload.columns))
    },

    saveHomeActions(context, actions: WhileActionId[]): Promise<HomeSaveResult> {
        if (normalizeWhileActions(actions).join() !== actions.join()) return Promise.resolve('invalid')

        return saveActiveLayout(context, { actions: [...actions] })
    },

    resetHomeArrangement(context, state: HomeLayoutState): Promise<HomeSaveResult> {
        const edit = stateEdit(state, defaultHomeArrangement(state))
        if (state === 'printing') edit.actions = [...defaultWhileActions]

        return saveActiveLayout(context, edit)
    },

    createHomeLayout(
        context,
        payload: { name: string; layout?: HomeLayout; sourceId?: string; activate?: boolean }
    ): Promise<LayoutCreateResult> {
        return inOrder(() => createLayout(context, payload))
    },

    switchHomeLayout(context, id: string): Promise<HomeSaveResult> {
        return inOrder(() => switchLayout(context, id))
    },

    renameHomeLayout(context, payload: { id: string; name: string }): Promise<HomeSaveResult> {
        return inOrder(() => renameLayout(context, payload))
    },

    deleteHomeLayout(context, id: string): Promise<HomeSaveResult> {
        return inOrder(() => deleteLayout(context, id))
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

    const { dispatch, state } = context
    const home = resolveHomeLayouts(state.shellHome)
    const requestedName = sanitizeLayoutName(payload.name)
    if (requestedName === '') return { refused: 'name' }
    if (home.layouts.length >= MAX_HOME_LAYOUTS) return { refused: 'limit' }

    home.layouts.forEach((entry) => storeItemIfMissing(context, entry))

    const source = home.layouts.find((entry) => entry.id === (payload.sourceId ?? home.activeId)) ?? home.layouts[0]
    const layout =
        payload.layout !== undefined ? normalizeHomeLayout(payload.layout) : storedLayoutCopy(context, source.id)
    const id = uuidv4()
    dispatch('replaceSetting', {
        name: itemKey(id),
        value: {
            name: uniqueLayoutName(
                requestedName,
                home.layouts.map((entry) => entry.name)
            ),
            order: Math.max(...home.layouts.map((entry) => entry.order)) + 1,
            ...(layout === undefined ? {} : { layout }),
        },
    })
    dispatch('replaceSetting', {
        name: 'shellHome.active',
        value: (payload.activate ?? true) ? id : home.activeId,
    })

    return { id }
}

const switchLayout = async (context: Context, id: string): Promise<HomeSaveResult> => {
    if ((await syncHome(context)) === 'unavailable') return 'unavailable'

    const { dispatch, state } = context
    const home = resolveHomeLayouts(state.shellHome)
    if (!home.layouts.some((entry) => entry.id === id)) return 'invalid'
    if (id === home.activeId) return 'saved'

    dispatch('replaceSetting', { name: 'shellHome.active', value: id })

    return 'saved'
}

const renameLayout = async (context: Context, payload: { id: string; name: string }): Promise<HomeSaveResult> => {
    if ((await syncHome(context)) === 'unavailable') return 'unavailable'

    const { dispatch, state } = context
    const home = resolveHomeLayouts(state.shellHome)
    const entry = home.layouts.find((layout) => layout.id === payload.id)
    const requestedName = sanitizeLayoutName(payload.name)
    if (entry === undefined || requestedName === '') return 'invalid'

    const otherNames = home.layouts.filter((layout) => layout.id !== payload.id).map((layout) => layout.name)
    const name = uniqueLayoutName(requestedName, otherNames)

    // Only the name is written. The arrangement stays exactly as it is stored, whatever it reads back as.
    if (isStored(context, entry.id)) {
        dispatch('replaceSetting', { name: `${itemKey(entry.id)}.name`, value: name })
    } else {
        dispatch('replaceSetting', { name: itemKey(entry.id), value: { name, order: entry.order } })
    }

    return 'saved'
}

const deleteLayout = async (context: Context, id: string): Promise<HomeSaveResult> => {
    if ((await syncHome(context)) === 'unavailable') return 'unavailable'

    const { dispatch, state } = context
    const home = resolveHomeLayouts(state.shellHome)
    const index = home.layouts.findIndex((entry) => entry.id === id)
    if (index === -1) return 'invalid'
    if (home.layouts.length < 2) return 'saved'

    if (id === home.activeId) {
        const next = home.layouts[index + 1] ?? home.layouts[index - 1]
        dispatch('replaceSetting', { name: 'shellHome.active', value: next.id })
    }

    dispatch('deleteSettingKey', itemKey(id))

    return 'saved'
}
