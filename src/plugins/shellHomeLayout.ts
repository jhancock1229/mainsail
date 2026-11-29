import { sanitizeLayoutName } from './layoutNames'

export type HomeLayoutState = 'idle' | 'printing' | 'finished' | 'error'
export type HomeBlockId =
    'start' | 'ready' | 'last' | 'job' | 'problem' | 'camera' | 'console' | 'heat' | 'spool' | 'events' | 'macros'
export type HomeColumnMode = 'tabs' | 'split'
export type WhileActionId = 'nudge' | 'speed' | 'filament' | 'queue' | 'temperatures' | 'macros' | 'limits' | 'console'

export interface HomeBlock {
    id: HomeBlockId
    states: HomeLayoutState[]
    requiredIn: HomeLayoutState[]
    height: number
    grows: boolean
    scrolls: boolean
}

export interface HomeColumn {
    mode: HomeColumnMode
    blocks: HomeBlockId[]
}

export type HomeArrangement = HomeColumn[]

export interface HomeLayout {
    states: Record<HomeLayoutState, HomeArrangement>
    actions: WhileActionId[]
}

export interface HomeLayoutEntry {
    id: string
    name: string
    order: number
    layout: HomeLayout
}

export interface HomeLayouts {
    activeId: string
    layouts: HomeLayoutEntry[]
    // Every stored state that was changed to read it, per layout. A reset is one that showed the default instead.
    repairs: { layoutId: string; state: HomeLayoutState; reset: boolean }[]
}

export type HomeColumnProblem =
    | 'empty'
    | 'unknown-block'
    | 'not-in-state'
    | 'too-many'
    | 'too-tall'
    | 'tabs-too-wide'
    | 'required-in-tabs'
    | 'scrolls-with-others'
export type HomeArrangementProblem = HomeColumnProblem | 'column-count' | 'duplicate-block' | 'required-missing'

export type HomeImportError =
    | 'not-json'
    | 'too-large'
    | 'not-a-layout'
    | 'unsupported-version'
    | 'invalid-name'
    | 'invalid-structure'
    | 'invalid-arrangement'
    | 'invalid-actions'

export type HomeImportResult =
    { ok: true; name: string; layout: HomeLayout } | { ok: false; error: HomeImportError; detail: string }

export const HOME_COLUMNS = 3
export const HOME_REFERENCE_WINDOW = { width: 1280, height: 720 }
export const HOME_TAB_BAR_HEIGHT = 58
export const HOME_SPLIT_GAP = 33
// Width of the narrowest column at the reference window: the shell rail takes 208px of the screen and the
// columns share it 7:5:5 or 5:7:5, so a 5-part column is the narrowest one in both grids.
export const HOME_RAIL_WIDTH = 208
export const HOME_NARROWEST_COLUMN_SHARE = 5 / 17
export const HOME_COLUMN_PADDING = 28
export const HOME_TAB_PADDING = 28
export const HOME_TAB_GAP = 4
// Estimate for 13px tab labels. This is an English estimate: the widths come from the English labels, and the margin
// below is what keeps translations that are longer than English from overflowing the tab strip.
export const HOME_TAB_CHAR_WIDTH = 8
export const HOME_LOCALE_MARGIN = 0.3
export const MAX_BLOCKS_PER_COLUMN = 5
export const WHILE_ACTION_COUNT = 4
export const MAX_HOME_LAYOUTS = 24
export const DEFAULT_HOME_LAYOUT_ID = 'default'
export const HOME_EXPORT_FORMAT = 'mainsail-home-layout'
export const HOME_EXPORT_VERSION = 1

const MAX_IMPORT_LENGTH = 100000
// Length of each block's English label (Shell.Home.Blocks in en.json), used to estimate the tab strip width.
export const homeLabelLengths: Record<HomeBlockId, number> = {
    start: 13,
    ready: 9,
    last: 10,
    job: 10,
    problem: 15,
    camera: 6,
    console: 7,
    heat: 4,
    spool: 5,
    events: 13,
    macros: 6,
}
const COLUMN_HEIGHT_WITH_ACTION_ROW = 511
const COLUMN_HEIGHT = 600

export const homeLayoutStates: HomeLayoutState[] = ['idle', 'printing', 'finished', 'error']
export const homeColumnModes: HomeColumnMode[] = ['tabs', 'split']

const everyState = homeLayoutStates
const afterStart: HomeLayoutState[] = ['printing', 'finished', 'error']

export const homeBlocks: HomeBlock[] = [
    {
        id: 'start',
        states: ['idle', 'finished'],
        requiredIn: [],
        height: 260,
        grows: true,
        scrolls: false,
    },
    {
        id: 'ready',
        states: ['idle', 'finished'],
        requiredIn: [],
        height: 440,
        grows: false,
        scrolls: false,
    },
    { id: 'last', states: ['idle'], requiredIn: [], height: 156, grows: false, scrolls: false },
    {
        id: 'job',
        states: ['printing', 'finished'],
        requiredIn: ['printing', 'finished'],
        height: 495,
        grows: true,
        scrolls: false,
    },
    {
        id: 'problem',
        states: ['error'],
        requiredIn: ['error'],
        height: 300,
        grows: true,
        scrolls: true,
    },
    { id: 'camera', states: everyState, requiredIn: [], height: 174, grows: true, scrolls: false },
    { id: 'console', states: everyState, requiredIn: [], height: 214, grows: true, scrolls: false },
    { id: 'heat', states: everyState, requiredIn: [], height: 156, grows: false, scrolls: false },
    { id: 'spool', states: everyState, requiredIn: [], height: 172, grows: false, scrolls: false },
    { id: 'events', states: afterStart, requiredIn: [], height: 96, grows: true, scrolls: false },
    { id: 'macros', states: everyState, requiredIn: [], height: 190, grows: true, scrolls: false },
]

export const whileActions: WhileActionId[] = [
    'nudge',
    'speed',
    'filament',
    'queue',
    'temperatures',
    'macros',
    'limits',
    'console',
]

export const defaultWhileActions: WhileActionId[] = ['nudge', 'speed', 'filament', 'queue']

export const whileActionTargets: Record<WhileActionId, { page: string; tab: string } | null> = {
    nudge: { page: 'tune', tab: 'move' },
    speed: null,
    filament: { page: 'tune', tab: 'extruder' },
    queue: { page: 'print', tab: 'files' },
    temperatures: { page: 'tune', tab: 'heater-tuning' },
    macros: { page: 'tune', tab: 'macros' },
    limits: { page: 'tune', tab: 'limits' },
    console: { page: 'fix', tab: 'console' },
}

const isRecord = (value: unknown): value is Record<string, unknown> => {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isHomeBlockId = (value: unknown): value is HomeBlockId => homeBlocks.some((block) => block.id === value)

export const isHomeLayoutState = (value: unknown): value is HomeLayoutState => {
    return (homeLayoutStates as unknown[]).includes(value)
}

export const getHomeBlock = (id: HomeBlockId): HomeBlock => {
    return homeBlocks.find((block) => block.id === id) ?? homeBlocks[0]
}

export const homeLayoutStateFor = (shellHomeState: string): HomeLayoutState => {
    if (shellHomeState === 'paused') return 'printing'

    return isHomeLayoutState(shellHomeState) ? shellHomeState : 'idle'
}

export const blocksForState = (state: HomeLayoutState): HomeBlock[] => {
    return homeBlocks.filter((block) => block.states.includes(state))
}

export const requiredBlocks = (state: HomeLayoutState): HomeBlockId[] => {
    return homeBlocks.filter((block) => block.requiredIn.includes(state)).map((block) => block.id)
}

export const columnBudget = (state: HomeLayoutState): number => {
    return state === 'printing' ? COLUMN_HEIGHT_WITH_ACTION_ROW : COLUMN_HEIGHT
}

export const columnHeight = (column: HomeColumn): number => {
    const heights = column.blocks.map((id) => getHomeBlock(id).height)
    if (heights.length === 0) return 0
    if (heights.length === 1) return heights[0]
    if (column.mode === 'tabs') return HOME_TAB_BAR_HEIGHT + Math.max(...heights)

    return heights.reduce((sum, height) => sum + height, 0) + HOME_SPLIT_GAP * (heights.length - 1)
}

// Estimated from the English labels with HOME_LOCALE_MARGIN added to each label for longer translations.
export const tabStripWidth = (blocks: HomeBlockId[]): number => {
    const tabs = blocks.reduce(
        (sum, id) => sum + homeLabelLengths[id] * HOME_TAB_CHAR_WIDTH * (1 + HOME_LOCALE_MARGIN) + HOME_TAB_PADDING,
        0
    )

    return tabs + HOME_TAB_GAP * Math.max(0, blocks.length - 1)
}

// Room for a tab strip in the narrowest column; a heading in the same row takes space too and is not counted.
export const HOME_TAB_CONTENT_WIDTH = Math.floor(
    (HOME_REFERENCE_WINDOW.width - HOME_RAIL_WIDTH) * HOME_NARROWEST_COLUMN_SHARE - 2 * HOME_COLUMN_PADDING
)

// The checks a stored column must pass to be read. The tab strip width is not one of them: it is checked only when an
// arrangement is saved (checkColumn), so a strip that was saved before a longer translation or label change still reads
// back as it was stored.
export const checkStructure = (state: HomeLayoutState, column: HomeColumn): HomeColumnProblem | null => {
    if (column.blocks.length === 0) return 'empty'
    if (column.blocks.length > MAX_BLOCKS_PER_COLUMN) return 'too-many'
    if (!column.blocks.every(isHomeBlockId)) return 'unknown-block'

    const blocks = column.blocks.map(getHomeBlock)
    if (!blocks.every((block) => block.states.includes(state))) return 'not-in-state'
    if (blocks.length > 1 && blocks.some((block) => block.scrolls)) return 'scrolls-with-others'
    if (blocks.length > 1 && column.mode === 'tabs' && blocks.some((block) => block.requiredIn.includes(state))) {
        return 'required-in-tabs'
    }
    if (columnHeight(column) > columnBudget(state)) return 'too-tall'

    return null
}

// The checks for saving a column: its structure and a tab strip that fits the narrowest column with the locale margin.
export const checkColumn = (state: HomeLayoutState, column: HomeColumn): HomeColumnProblem | null => {
    const problem = checkStructure(state, column)
    if (problem !== null) return problem

    if (column.blocks.length > 1 && column.mode === 'tabs' && tabStripWidth(column.blocks) > HOME_TAB_CONTENT_WIDTH) {
        return 'tabs-too-wide'
    }

    return null
}

const arrangementProblem = (
    state: HomeLayoutState,
    columns: HomeArrangement,
    check: (state: HomeLayoutState, column: HomeColumn) => HomeColumnProblem | null
): HomeArrangementProblem | null => {
    if (columns.length !== HOME_COLUMNS) return 'column-count'

    for (const column of columns) {
        const problem = check(state, column)
        if (problem !== null) return problem
    }

    const used = columns.flatMap((column) => column.blocks)
    if (new Set(used).size !== used.length) return 'duplicate-block'
    if (!requiredBlocks(state).every((id) => used.includes(id))) return 'required-missing'

    return null
}

// The check for saving an arrangement.
export const checkArrangement = (state: HomeLayoutState, columns: HomeArrangement): HomeArrangementProblem | null => {
    return arrangementProblem(state, columns, checkColumn)
}

// The check for reading a stored arrangement: the same structure, without the tab strip width.
export const checkStoredArrangement = (
    state: HomeLayoutState,
    columns: HomeArrangement
): HomeArrangementProblem | null => {
    return arrangementProblem(state, columns, checkStructure)
}

const column = (mode: HomeColumnMode, ...blocks: HomeBlockId[]): HomeColumn => ({ mode, blocks })

export const defaultHomeArrangement = (state: HomeLayoutState): HomeArrangement => {
    if (state === 'idle')
        return [column('split', 'start'), column('split', 'ready'), column('split', 'camera', 'spool', 'last')]
    if (state === 'error') {
        return [column('split', 'problem'), column('tabs', 'console', 'camera'), column('split', 'heat', 'events')]
    }

    return [column('split', 'job'), column('tabs', 'camera', 'console'), column('split', 'heat', 'spool', 'events')]
}

export const defaultHomeLayout = (): HomeLayout => ({
    states: {
        idle: defaultHomeArrangement('idle'),
        printing: defaultHomeArrangement('printing'),
        finished: defaultHomeArrangement('finished'),
        error: defaultHomeArrangement('error'),
    },
    actions: [...defaultWhileActions],
})

const sameColumn = (a: HomeColumn, b: HomeColumn): boolean => {
    const modeMatters = a.blocks.length > 1

    return a.blocks.join() === b.blocks.join() && (!modeMatters || a.mode === b.mode)
}

export const sameArrangement = (a: HomeArrangement, b: HomeArrangement): boolean => {
    return a.length === b.length && a.every((entry, index) => sameColumn(entry, b[index]))
}

export const isDefaultArrangement = (state: HomeLayoutState, columns: HomeArrangement): boolean => {
    return sameArrangement(columns, defaultHomeArrangement(state))
}

export const isDefaultWhileActions = (actions: WhileActionId[]): boolean => {
    return actions.join() === defaultWhileActions.join()
}

// A split that is too tall becomes tabs. A tab strip is never changed on read, even when it is too wide to save again.
const fitColumn = (state: HomeLayoutState, entry: HomeColumn): HomeColumn => {
    if (entry.mode === 'split' && checkStructure(state, entry) === 'too-tall') return { ...entry, mode: 'tabs' }

    return entry
}

const readColumn = (raw: unknown): HomeColumn => {
    const record = isRecord(raw) ? raw : {}
    const blocks = Array.isArray(record.blocks) ? record.blocks.filter(isHomeBlockId) : []

    return { mode: record.mode === 'tabs' ? 'tabs' : 'split', blocks: [...new Set(blocks)] }
}

// A column that cannot be used is repaired on its own. A required block that no valid column shows is put in the
// repaired column alone, because a required block such as the problem cannot share a column. Otherwise the column
// gets the default blocks of its position that no other column shows, or else the first unused block of the state.
const repairColumn = (state: HomeLayoutState, index: number, used: Set<HomeBlockId>): HomeColumn => {
    const required = requiredBlocks(state).find((id) => !used.has(id))
    if (required !== undefined) return { mode: 'split', blocks: [required] }

    const fallback = defaultHomeArrangement(state)[index]
    const defaults = fallback.blocks.filter((id) => !used.has(id))
    const candidate = { mode: fallback.mode, blocks: defaults }
    if (defaults.length > 0 && checkStructure(state, candidate) === null) return candidate

    const first = blocksForState(state).find((block) => !used.has(block.id))

    return { mode: 'split', blocks: first ? [first.id] : [] }
}

// Adds a required block to the first column that can take it as it is.
const placeInColumn = (state: HomeLayoutState, columns: HomeArrangement, id: HomeBlockId): HomeArrangement | null => {
    for (let index = 0; index < columns.length; index++) {
        const current = columns[index]
        const mode: HomeColumnMode = current.blocks.length < 2 ? 'split' : current.mode
        const placed = columns.map((entry, position) =>
            position === index ? { mode, blocks: [...current.blocks, id] } : entry
        )
        if (checkStoredArrangement(state, placed) === null) return placed
    }

    return null
}

// No column can take the required block as it is, so one optional block is moved out of its column into another
// column. The column it leaves gets the required block when that makes the arrangement pass.
const makeRoomFor = (state: HomeLayoutState, columns: HomeArrangement, id: HomeBlockId): HomeArrangement | null => {
    for (let from = 0; from < columns.length; from++) {
        for (const block of columns[from].blocks) {
            if (getHomeBlock(block).requiredIn.includes(state)) continue

            for (let to = 0; to < columns.length; to++) {
                if (to === from) continue

                const target = columns[to]
                const targetMode: HomeColumnMode = target.blocks.length < 2 ? 'split' : target.mode
                const moved = columns.map((entry, position) => {
                    if (position === from) return { ...entry, blocks: entry.blocks.filter((other) => other !== block) }
                    if (position === to) return { mode: targetMode, blocks: [...target.blocks, block] }

                    return entry
                })

                const placed = placeInColumn(state, moved, id)
                if (placed !== null) return placed
            }
        }
    }

    return null
}

// A required block that every column already shows is placed by the repair; this adds one, moving an optional block
// out of its way when no column has room for it.
const placeRequired = (state: HomeLayoutState, columns: HomeArrangement, id: HomeBlockId): HomeArrangement | null => {
    return placeInColumn(state, columns, id) ?? makeRoomFor(state, columns, id)
}

export interface HomeArrangementRepair {
    columns: HomeArrangement
    // True when the stored value was changed to read the arrangement: a column was repaired, dropped or moved, or the
    // stored columns did not match the three columns of the screen. False for a state that was never stored.
    repaired: boolean
    // True when nothing usable was stored for this state and the default arrangement is used instead.
    reset: boolean
}

// Whether the stored columns read back exactly as they were stored.
const readsAsStored = (raw: unknown, columns: HomeArrangement): boolean => {
    return (
        Array.isArray(raw) &&
        raw.length === columns.length &&
        columns.every((column, index) => {
            const stored = raw[index]

            return (
                isRecord(stored) &&
                stored.mode === column.mode &&
                Array.isArray(stored.blocks) &&
                stored.blocks.join() === column.blocks.join()
            )
        })
    )
}

// Keeps every stored column that is valid as it is, repairs only the columns that are not, and resets the whole state
// only when no valid arrangement can be made from what was stored. A state that was never stored (undefined or null)
// is neither repaired nor reset.
export const repairArrangement = (state: HomeLayoutState, raw: unknown): HomeArrangementRepair => {
    if (raw === undefined || raw === null)
        return { columns: defaultHomeArrangement(state), repaired: false, reset: false }

    const defaults = { columns: defaultHomeArrangement(state), repaired: true, reset: true }
    if (!Array.isArray(raw)) return defaults

    const used = new Set<HomeBlockId>()
    // Only the three columns of the screen are read; a stored column past them is dropped and reported as a repair.
    const kept = Array.from({ length: HOME_COLUMNS }, (_, index): HomeColumn | null => {
        const parsed = readColumn(raw[index])
        const blocks = parsed.blocks.filter((id) => !used.has(id) && getHomeBlock(id).states.includes(state))
        const fitted = fitColumn(state, { mode: parsed.mode, blocks })
        if (checkStructure(state, fitted) !== null) return null

        fitted.blocks.forEach((id) => used.add(id))

        return fitted
    })

    const columns = kept.map((column, index) => {
        if (column !== null) return column

        const repaired = repairColumn(state, index, used)
        repaired.blocks.forEach((id) => used.add(id))

        return repaired
    })

    const placed = requiredBlocks(state).reduce<HomeArrangement | null>((current, id) => {
        if (current === null || current.some((entry) => entry.blocks.includes(id))) return current

        return placeRequired(state, current, id)
    }, columns)

    if (placed === null || checkStoredArrangement(state, placed) !== null) return defaults

    return { columns: placed, repaired: !readsAsStored(raw, placed), reset: false }
}

export const normalizeArrangement = (state: HomeLayoutState, raw: unknown): HomeArrangement => {
    return repairArrangement(state, raw).columns
}

export const normalizeWhileActions = (raw: unknown): WhileActionId[] => {
    if (!Array.isArray(raw) || raw.length !== WHILE_ACTION_COUNT) return [...defaultWhileActions]

    const actions = raw.filter((entry): entry is WhileActionId => (whileActions as unknown[]).includes(entry))
    if (actions.length !== WHILE_ACTION_COUNT || new Set(actions).size !== WHILE_ACTION_COUNT) {
        return [...defaultWhileActions]
    }

    return actions
}

export interface HomeLayoutRepair {
    state: HomeLayoutState
    // True when nothing usable was stored for the state, so its default is shown.
    reset: boolean
}

// Reads a stored layout and reports every state whose stored value was changed to read it. The action row is shown
// while printing, so a repaired action row is reported under printing.
export const normalizeHomeLayoutReport = (raw: unknown): { layout: HomeLayout; repairs: HomeLayoutRepair[] } => {
    const repairs: HomeLayoutRepair[] = []

    // A stored layout that is not an object is unusable as a whole, so every state of it is reset.
    const storedState = (state: HomeLayoutState): unknown => {
        if (raw === undefined || raw === null) return undefined
        if (!isRecord(raw)) return raw

        const states = raw.states
        if (states === undefined || states === null) return undefined

        return isRecord(states) ? states[state] : states
    }

    const arrangement = (state: HomeLayoutState): HomeArrangement => {
        const repair = repairArrangement(state, storedState(state))
        if (repair.repaired) repairs.push({ state, reset: repair.reset })

        return repair.columns
    }

    const record = isRecord(raw) ? raw : {}
    const storedActions = record.actions
    const actionsRepaired =
        storedActions !== undefined &&
        storedActions !== null &&
        (!Array.isArray(storedActions) || normalizeWhileActions(storedActions).join() !== storedActions.join())
    if (actionsRepaired && !repairs.some((repair) => repair.state === 'printing')) {
        repairs.push({ state: 'printing', reset: false })
    }

    const layout: HomeLayout = {
        states: {
            idle: arrangement('idle'),
            printing: arrangement('printing'),
            finished: arrangement('finished'),
            error: arrangement('error'),
        },
        actions: normalizeWhileActions(storedActions),
    }

    return { layout, repairs }
}

export const normalizeHomeLayout = (raw: unknown): HomeLayout => normalizeHomeLayoutReport(raw).layout

export const unusedBlocks = (state: HomeLayoutState, columns: HomeArrangement): HomeBlockId[] => {
    const used = columns.flatMap((entry) => entry.blocks)

    return blocksForState(state)
        .map((block) => block.id)
        .filter((id) => !used.includes(id))
}

const replaceColumn = (columns: HomeArrangement, index: number, entry: HomeColumn): HomeArrangement => {
    return columns.map((current, position) => (position === index ? entry : current))
}

const accept = (state: HomeLayoutState, columns: HomeArrangement): HomeArrangement | null => {
    return checkArrangement(state, columns) === null ? columns : null
}

export const addBlock = (
    state: HomeLayoutState,
    columns: HomeArrangement,
    index: number,
    id: HomeBlockId
): HomeArrangement | null => {
    const current = columns[index]
    if (current === undefined) return null

    const blocks = [...current.blocks, id]
    const mode: HomeColumnMode = current.blocks.length < 2 ? 'split' : current.mode
    const added = replaceColumn(columns, index, { mode, blocks })

    return accept(state, added) ?? accept(state, replaceColumn(columns, index, { mode: 'tabs', blocks }))
}

export const removeBlock = (
    state: HomeLayoutState,
    columns: HomeArrangement,
    index: number,
    id: HomeBlockId
): HomeArrangement | null => {
    const current = columns[index]
    if (current === undefined) return null

    return accept(
        state,
        replaceColumn(columns, index, { ...current, blocks: current.blocks.filter((block) => block !== id) })
    )
}

export const replaceBlock = (
    state: HomeLayoutState,
    columns: HomeArrangement,
    index: number,
    from: HomeBlockId,
    to: HomeBlockId
): HomeArrangement | null => {
    const current = columns[index]
    if (current === undefined) return null

    const blocks = current.blocks.map((block) => (block === from ? to : block))
    const replaced = replaceColumn(columns, index, { ...current, blocks })

    return accept(state, replaced) ?? accept(state, replaceColumn(columns, index, { mode: 'tabs', blocks }))
}

export const reorderBlocks = (
    state: HomeLayoutState,
    columns: HomeArrangement,
    index: number,
    blocks: HomeBlockId[]
): HomeArrangement | null => {
    const current = columns[index]
    if (current === undefined) return null
    if ([...blocks].sort().join() !== [...current.blocks].sort().join()) return null

    return accept(state, replaceColumn(columns, index, { ...current, blocks }))
}

export const setColumnMode = (
    state: HomeLayoutState,
    columns: HomeArrangement,
    index: number,
    mode: HomeColumnMode
): HomeArrangement | null => {
    const current = columns[index]
    if (current === undefined) return null

    return accept(state, replaceColumn(columns, index, { ...current, mode }))
}

const subsets = <T>(items: T[], min: number, max: number): T[][] => {
    const result: T[][] = []
    const walk = (start: number, picked: T[]): void => {
        if (picked.length >= min) result.push(picked)
        if (picked.length === max) return
        for (let index = start; index < items.length; index++) walk(index + 1, [...picked, items[index]])
    }
    walk(0, [])

    return result
}

export const listColumnChoices = (state: HomeLayoutState, mode: HomeColumnMode): HomeBlockId[][] => {
    const ids = blocksForState(state).map((block) => block.id)

    return subsets(ids, 2, MAX_BLOCKS_PER_COLUMN).filter((blocks) => checkColumn(state, { mode, blocks }) === null)
}

const isValidLayoutId = (id: string): boolean => /^[A-Za-z0-9_-]{1,64}$/.test(id)

export const resolveHomeLayouts = (stored: unknown): HomeLayouts => {
    const source = isRecord(stored) ? stored : {}
    const items = isRecord(source.items) ? source.items : {}

    const repairs: HomeLayouts['repairs'] = []
    const layouts: HomeLayoutEntry[] = Object.keys(items)
        .filter((id) => isValidLayoutId(id) && isRecord(items[id]))
        .map((id) => {
            const item = items[id] as Record<string, unknown>
            const report = normalizeHomeLayoutReport(item.layout)
            report.repairs.forEach((repair) => repairs.push({ layoutId: id, ...repair }))

            return {
                id,
                name: sanitizeLayoutName(item.name),
                order: typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : 0,
                layout: report.layout,
            }
        })
        .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
        .slice(0, MAX_HOME_LAYOUTS)

    if (layouts.length === 0) {
        layouts.push({ id: DEFAULT_HOME_LAYOUT_ID, name: '', order: 0, layout: defaultHomeLayout() })
    }

    const activeId = layouts.find((layout) => layout.id === source.active)?.id ?? layouts[0].id
    const shown = repairs.filter((repair) => layouts.some((layout) => layout.id === repair.layoutId))

    return { activeId, layouts, repairs: shown }
}

export const serializeHomeLayout = (name: string, layout: HomeLayout): string => {
    return JSON.stringify({ format: HOME_EXPORT_FORMAT, version: HOME_EXPORT_VERSION, name, layout }, null, 2)
}

export const homeLayoutFilename = (name: string): string => {
    const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')

    return `mainsail-home-${slug || 'layout'}.json`
}

const hasExactKeys = (value: unknown, keys: string[]): value is Record<string, unknown> => {
    return isRecord(value) && Object.keys(value).sort().join() === [...keys].sort().join()
}

const fail = (error: HomeImportError, detail = ''): HomeImportResult => ({ ok: false, error, detail })

const readStrictArrangement = (state: HomeLayoutState, raw: unknown): HomeArrangement | string => {
    if (!Array.isArray(raw)) return 'column-count'

    const columns: HomeArrangement = []
    for (const entry of raw) {
        if (!hasExactKeys(entry, ['mode', 'blocks'])) return 'unknown-block'
        if (!(homeColumnModes as unknown[]).includes(entry.mode) || !Array.isArray(entry.blocks)) return 'unknown-block'
        if (!entry.blocks.every(isHomeBlockId)) return 'unknown-block'

        columns.push({ mode: entry.mode as HomeColumnMode, blocks: [...entry.blocks] })
    }

    return checkArrangement(state, columns) ?? columns
}

export const parseHomeLayoutImport = (text: string): HomeImportResult => {
    if (text.length > MAX_IMPORT_LENGTH) return fail('too-large')

    let data: unknown
    try {
        data = JSON.parse(text)
    } catch {
        return fail('not-json')
    }

    if (!isRecord(data) || data.format !== HOME_EXPORT_FORMAT) return fail('not-a-layout')
    if (data.version !== HOME_EXPORT_VERSION) return fail('unsupported-version', String(data.version))
    if (!hasExactKeys(data, ['format', 'version', 'name', 'layout'])) return fail('invalid-structure', 'file')

    const name = sanitizeLayoutName(data.name)
    if (name === '') return fail('invalid-name')

    const layout = data.layout
    if (!hasExactKeys(layout, ['states', 'actions'])) return fail('invalid-structure', 'layout')
    if (!hasExactKeys(layout.states, homeLayoutStates)) return fail('invalid-structure', 'layout.states')

    const states = {} as Record<HomeLayoutState, HomeArrangement>
    for (const state of homeLayoutStates) {
        const columns = readStrictArrangement(state, layout.states[state])
        if (typeof columns === 'string') return fail('invalid-arrangement', `${state}: ${columns}`)

        states[state] = columns
    }

    const actions = normalizeWhileActions(layout.actions)
    if (!Array.isArray(layout.actions) || actions.join() !== layout.actions.join()) return fail('invalid-actions')

    return { ok: true, name, layout: { states, actions } }
}
