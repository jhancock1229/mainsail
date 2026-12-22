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
    // A reset is a state that showed the default instead.
    repairs: (HomeLayoutRepair & { layoutId: string })[]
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
    | { ok: true; name: string; layout: HomeLayout; repairs: HomeLayoutRepair[] }
    | { ok: false; error: HomeImportError; detail: string }

export const HOME_COLUMNS = 3
export const HOME_REFERENCE_WINDOW = { width: 1280, height: 720 }
export const HOME_TAB_BAR_HEIGHT = 58
export const HOME_SPLIT_GAP = 33
// The rail takes 208px; the columns share the rest 7:5:5 or 5:7:5, so a 5-part column is the narrowest.
export const HOME_RAIL_WIDTH = 208
export const HOME_NARROWEST_COLUMN_SHARE = 5 / 17
export const HOME_COLUMN_PADDING = 28
export const HOME_TAB_PADDING = 28
export const HOME_TAB_GAP = 4
// px, estimated for English 13px tab labels; HOME_LOCALE_MARGIN covers longer translations
export const HOME_TAB_CHAR_WIDTH = 8
export const HOME_LOCALE_MARGIN = 0.3
export const MAX_BLOCKS_PER_COLUMN = 5
export const WHILE_ACTION_COUNT = 4
export const MAX_HOME_LAYOUTS = 24
export const DEFAULT_HOME_LAYOUT_ID = 'default'
export const HOME_EXPORT_FORMAT = 'mainsail-home-layout'
export const HOME_EXPORT_VERSION = 1

const MAX_IMPORT_LENGTH = 100000
// length of the English labels (Shell.Home.Blocks in en.json)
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

// arrays are not records
const isRecord = (value: unknown): value is Record<string, unknown> => {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isMissing = (value: unknown): boolean => value === undefined || value === null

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

export const tabStripWidth = (blocks: HomeBlockId[]): number => {
    const tabs = blocks.reduce(
        (sum, id) => sum + homeLabelLengths[id] * HOME_TAB_CHAR_WIDTH * (1 + HOME_LOCALE_MARGIN) + HOME_TAB_PADDING,
        0
    )

    return tabs + HOME_TAB_GAP * Math.max(0, blocks.length - 1)
}

// A heading in the same row takes space too and is not counted.
export const HOME_TAB_CONTENT_WIDTH = Math.floor(
    (HOME_REFERENCE_WINDOW.width - HOME_RAIL_WIDTH) * HOME_NARROWEST_COLUMN_SHARE - 2 * HOME_COLUMN_PADDING
)

// Structure only: checkColumn adds the tab strip width.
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

export const checkColumn = (state: HomeLayoutState, column: HomeColumn): HomeColumnProblem | null => {
    const problem = checkStructure(state, column)
    if (problem !== null) return problem

    if (column.blocks.length > 1 && column.mode === 'tabs' && tabStripWidth(column.blocks) > HOME_TAB_CONTENT_WIDTH) {
        return 'tabs-too-wide'
    }

    return null
}

export const checkArrangement = (state: HomeLayoutState, columns: HomeArrangement): HomeArrangementProblem | null => {
    if (columns.length !== HOME_COLUMNS) return 'column-count'

    for (const column of columns) {
        const problem = checkColumn(state, column)
        if (problem !== null) return problem
    }

    const used = columns.flatMap((column) => column.blocks)
    if (new Set(used).size !== used.length) return 'duplicate-block'
    if (!requiredBlocks(state).every((id) => used.includes(id))) return 'required-missing'

    return null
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

const readColumn = (raw: unknown): HomeColumn => {
    const record = isRecord(raw) ? raw : {}
    const blocks = Array.isArray(record.blocks) ? record.blocks.filter(isHomeBlockId) : []

    return { mode: record.mode === 'tabs' ? 'tabs' : 'split', blocks: [...new Set(blocks)] }
}

const replaceColumn = (columns: HomeArrangement, index: number, entry: HomeColumn): HomeArrangement => {
    return columns.map((current, position) => (position === index ? entry : current))
}

// A tab strip that is too wide becomes a split when that fits, else its last blocks are dropped. Only optional blocks
// share a strip, so no required block is lost.
const fitTabStrip = (state: HomeLayoutState, entry: HomeColumn): HomeColumn => {
    const split: HomeColumn = { mode: 'split', blocks: entry.blocks }
    if (checkColumn(state, split) === null) return split

    let blocks = entry.blocks
    while (blocks.length > 1 && tabStripWidth(blocks) > HOME_TAB_CONTENT_WIDTH) blocks = blocks.slice(0, -1)

    return { mode: blocks.length > 1 ? 'tabs' : 'split', blocks }
}

// Changes a stored column's mode or strip until it passes the check for saving. Null when it cannot.
const fitColumn = (state: HomeLayoutState, entry: HomeColumn): HomeColumn | null => {
    const problem = checkStructure(state, entry)
    if (problem === 'too-tall' && entry.mode === 'split') {
        const tabs: HomeColumn = { mode: 'tabs', blocks: entry.blocks }

        return checkColumn(state, tabs) === null ? tabs : null
    }
    if (problem !== null) return null
    if (checkColumn(state, entry) === null) return entry

    // the structure passed, so only the width of a tab strip is left
    return fitTabStrip(state, entry)
}

// A missing required block gets the repaired column alone. Otherwise the column gets the unused default blocks of its
// position, or else the first unused block of the state.
const repairColumn = (state: HomeLayoutState, index: number, used: Set<HomeBlockId>): HomeColumn => {
    const required = requiredBlocks(state).find((id) => !used.has(id))
    if (required !== undefined) return { mode: 'split', blocks: [required] }

    const fallback = defaultHomeArrangement(state)[index]
    const defaults = fallback.blocks.filter((id) => !used.has(id))
    const candidate: HomeColumn = { mode: fallback.mode, blocks: defaults }
    if (defaults.length > 0 && checkColumn(state, candidate) === null) return candidate

    const first = blocksForState(state).find((block) => !used.has(block.id))

    return { mode: 'split', blocks: first ? [first.id] : [] }
}

const placeInColumn = (state: HomeLayoutState, columns: HomeArrangement, id: HomeBlockId): HomeArrangement | null => {
    for (let index = 0; index < columns.length; index++) {
        const current = columns[index]
        const mode: HomeColumnMode = current.blocks.length < 2 ? 'split' : current.mode
        const placed: HomeColumn = { mode, blocks: [...current.blocks, id] }
        if (checkColumn(state, placed) === null) return replaceColumn(columns, index, placed)
    }

    return null
}

// The preferred mode when it passes, else the other one, else null.
const modeFor = (state: HomeLayoutState, blocks: HomeBlockId[], preferred: HomeColumnMode): HomeColumnMode | null => {
    if (blocks.length < 2) return checkColumn(state, { mode: 'split', blocks }) === null ? 'split' : null

    const other: HomeColumnMode = preferred === 'split' ? 'tabs' : 'split'
    const mode = [preferred, other].find((candidate) => checkColumn(state, { mode: candidate, blocks }) === null)

    return mode ?? null
}

// Places the required block and all others in any columns that pass the check, moving the fewest blocks. Null when no
// placement keeps every block.
const searchPlacement = (state: HomeLayoutState, columns: HomeArrangement, id: HomeBlockId): HomeArrangement | null => {
    const items: { block: HomeBlockId; home: number }[] = [
        ...columns.flatMap((entry, index) => entry.blocks.map((block) => ({ block, home: index }))),
        { block: id, home: -1 },
    ]
    const indexes = columns.map((_, index) => index)

    // Adding a block never makes a failing column pass, so a partial column that fails is cut off.
    const partlyFits = (blocks: HomeBlockId[]): boolean => {
        return (['split', 'tabs'] as HomeColumnMode[]).some((mode) => checkColumn(state, { mode, blocks }) === null)
    }

    const finish = (placed: HomeBlockId[][]): HomeArrangement | null => {
        const result: HomeArrangement = []
        for (const [index, blocks] of placed.entries()) {
            const mode = modeFor(state, blocks, columns[index].mode)
            if (mode === null) return null

            result.push({ mode, blocks })
        }

        return checkArrangement(state, result) === null ? result : null
    }

    let best: HomeArrangement | null = null
    let bestMoves = Infinity
    const search = (position: number, placed: HomeBlockId[][], moves: number): void => {
        if (moves >= bestMoves) return
        if (position === items.length) {
            const result = finish(placed)
            if (result === null) return

            best = result
            bestMoves = moves

            return
        }

        const { block, home } = items[position]
        // own column first, so a tie keeps the blocks where they are
        const order = [...indexes].sort((a, b) => Number(b === home) - Number(a === home) || a - b)
        for (const index of order) {
            const blocks = [...placed[index], block]
            if (!partlyFits(blocks)) continue

            const moved = home >= 0 && index !== home ? 1 : 0
            search(
                position + 1,
                placed.map((entry, column) => (column === index ? blocks : entry)),
                moves + moved
            )
        }
    }

    search(
        0,
        indexes.map(() => []),
        0
    )

    return best
}

// The exhaustive search would run on every read, several times per edit, so results are cached (oldest entry goes
// first). The key holds everything the result depends on, the mutable block catalogue included.
const PLACEMENT_CACHE_SIZE = 256
const placementCache = new Map<string, HomeArrangement | null>()
let placementSearches = 0

const placementConfig = {
    tabContentWidth: HOME_TAB_CONTENT_WIDTH,
    tabCharWidth: HOME_TAB_CHAR_WIDTH,
    localeMargin: HOME_LOCALE_MARGIN,
    tabPadding: HOME_TAB_PADDING,
    tabGap: HOME_TAB_GAP,
    labelLengths: homeLabelLengths,
}

// cache hits are not counted
export const placementSearchCount = (): number => placementSearches

export const clearPlacementCache = (): void => {
    placementCache.clear()
    placementSearches = 0
}

const copyArrangement = (columns: HomeArrangement): HomeArrangement => {
    return columns.map((entry) => ({ mode: entry.mode, blocks: [...entry.blocks] }))
}

const catalogueFingerprint = (): unknown[] => {
    return homeBlocks.map((block) => [block.id, block.height, block.states, block.requiredIn, block.scrolls])
}

const placeEverything = (state: HomeLayoutState, columns: HomeArrangement, id: HomeBlockId): HomeArrangement | null => {
    const key = JSON.stringify([state, columns, id, placementConfig, catalogueFingerprint()])
    if (placementCache.has(key)) {
        const hit = placementCache.get(key) ?? null
        // moved to the end: the least recently used entry goes first
        placementCache.delete(key)
        placementCache.set(key, hit)

        return hit === null ? null : copyArrangement(hit)
    }

    placementSearches += 1
    const found = searchPlacement(state, columns, id)
    placementCache.set(key, found === null ? null : copyArrangement(found))
    if (placementCache.size > PLACEMENT_CACHE_SIZE) {
        const oldest = placementCache.keys().next().value as string
        placementCache.delete(oldest)
    }

    return found
}

// Drops nothing: null when no placement keeps every block.
const placeRequired = (state: HomeLayoutState, columns: HomeArrangement, id: HomeBlockId): HomeArrangement | null => {
    return placeInColumn(state, columns, id) ?? placeEverything(state, columns, id)
}

export interface HomeArrangementRepair {
    columns: HomeArrangement
    // A stored column past the screen's three is not a repair, and neither is a state that was never stored.
    repaired: boolean
    // the default is shown because nothing usable was stored
    reset: boolean
    // indexes 0 to 2
    changed: number[]
    // an optional block dropped to make room for a required one, and its column (0 to 2)
    dropped?: { column: number; id: HomeBlockId }
}

const resetArrangement = (state: HomeLayoutState): HomeArrangementRepair => ({
    columns: defaultHomeArrangement(state),
    repaired: true,
    reset: true,
    changed: [],
})

const readsAsStored = (raw: unknown, column: HomeColumn): boolean => {
    if (!isRecord(raw) || !Array.isArray(raw.blocks)) return false

    const stored: unknown[] = raw.blocks

    return (
        raw.mode === column.mode &&
        stored.length === column.blocks.length &&
        column.blocks.every((id, index) => stored[index] === id)
    )
}

// In the order a repair drops them: last block of the last column first, the likeliest to have been added last.
const dropCandidates = (state: HomeLayoutState, columns: HomeArrangement): { column: number; id: HomeBlockId }[] => {
    const required = requiredBlocks(state)
    const candidates: { column: number; id: HomeBlockId }[] = []
    columns.forEach((entry, column) => {
        entry.blocks.forEach((id) => {
            if (!required.includes(id)) candidates.push({ column, id })
        })
    })

    return candidates.reverse()
}

// Keeps every stored column that is valid, repairs the others, and resets the state only when that fails. The result
// always passes checkArrangement, so an edit can be saved to it.
export const repairArrangement = (state: HomeLayoutState, raw: unknown): HomeArrangementRepair => {
    if (isMissing(raw)) {
        return { columns: defaultHomeArrangement(state), repaired: false, reset: false, changed: [] }
    }
    if (!Array.isArray(raw)) return resetArrangement(state)

    const used = new Set<HomeBlockId>()
    // The edit path keeps a stored column past the three as it is.
    const kept = Array.from({ length: HOME_COLUMNS }, (_, index): HomeColumn | null => {
        const parsed = readColumn(raw[index])
        const blocks = parsed.blocks.filter((id) => !used.has(id) && getHomeBlock(id).states.includes(state))
        const fitted = fitColumn(state, { mode: parsed.mode, blocks })
        if (fitted === null) return null

        fitted.blocks.forEach((id) => used.add(id))

        return fitted
    })

    const columns = kept.map((column, index) => {
        if (column !== null) return column

        const repaired = repairColumn(state, index, used)
        repaired.blocks.forEach((id) => used.add(id))

        return repaired
    })

    const placeAllRequired = (current: HomeArrangement): HomeArrangement | null => {
        return requiredBlocks(state).reduce<HomeArrangement | null>((arrangement, id) => {
            if (arrangement === null || arrangement.some((entry) => entry.blocks.includes(id))) return arrangement

            return placeRequired(state, arrangement, id)
        }, current)
    }

    let placed = placeAllRequired(columns)
    let dropped: { column: number; id: HomeBlockId } | null = null
    // Drops one optional block, the first that lets the required blocks in, else resets. A second drop is not tried,
    // even though it could rarely save a state: a single drop is predictable and always reported.
    if (placed === null) {
        // defensive: the final check below decides
        for (const { column, id } of dropCandidates(state, columns)) {
            const blocks = columns[column].blocks.filter((block) => block !== id)
            const mode: HomeColumnMode = blocks.length < 2 ? 'split' : columns[column].mode
            const attempt = placeAllRequired(replaceColumn(columns, column, { mode, blocks }))
            if (attempt !== null && checkArrangement(state, attempt) === null) {
                placed = attempt
                dropped = { column, id }
                break
            }
        }
    }

    // backstop: an invalid result is reset, whichever step produced it
    if (placed === null || checkArrangement(state, placed) !== null) return resetArrangement(state)

    const changed = placed.flatMap((entry, index) => (readsAsStored(raw[index], entry) ? [] : [index]))

    return {
        columns: placed,
        repaired: changed.length > 0,
        reset: false,
        changed,
        ...(dropped === null ? {} : { dropped }),
    }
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
    // the default is shown because nothing usable was stored
    reset: boolean
    // screen columns 1 to 3; empty for a reset, an extra stored column or the action row
    columns: number[]
    // the dropped optional block, and its screen column (1 to 3)
    dropped?: { column: number; id: HomeBlockId }
    // a repair of the action row (printing only)
    actions?: boolean
    // of the stored state or action row, so a new breakage is said again
    fingerprint?: string
    // per changed screen column (1 to 3)
    fingerprints?: Record<number, string>
}

// not a security measure, so a fast hash is enough
export const storedFingerprint = (value: unknown): string => {
    const text = String(JSON.stringify(value))
    let hash = 0x811c9dc5
    for (let index = 0; index < text.length; index++) {
        hash ^= text.charCodeAt(index)
        hash = Math.imul(hash, 0x01000193)
    }

    return (hash >>> 0).toString(36)
}

// A repaired action row is reported under printing, the only state that shows it.
export const normalizeHomeLayoutReport = (raw: unknown): { layout: HomeLayout; repairs: HomeLayoutRepair[] } => {
    const record = isRecord(raw) ? raw : {}
    const states = record.states
    // nothing can be read: every state is reset
    const unusable = (!isMissing(raw) && !isRecord(raw)) || (!isMissing(states) && !isRecord(states))
    const repairs: HomeLayoutRepair[] = []

    const arrangement = (state: HomeLayoutState): HomeArrangement => {
        const stored: unknown = unusable ? raw : isRecord(states) ? states[state] : undefined
        const repair = unusable
            ? resetArrangement(state)
            : repairArrangement(state, isRecord(states) ? states[state] : undefined)
        if (repair.reset) {
            repairs.push({ state, reset: true, columns: [], fingerprint: storedFingerprint(stored) })
        } else if (repair.repaired) {
            const fingerprints: Record<number, string> = {}
            repair.changed.forEach((index) => {
                const column = Array.isArray(stored) ? stored[index] : undefined
                fingerprints[index + 1] = storedFingerprint(column)
            })
            repairs.push({
                state,
                reset: false,
                columns: repair.changed.map((index) => index + 1),
                fingerprints,
                ...(repair.dropped === undefined
                    ? {}
                    : { dropped: { column: repair.dropped.column + 1, id: repair.dropped.id } }),
            })
        }

        return repair.columns
    }

    const layout: HomeLayout = {
        states: {
            idle: arrangement('idle'),
            printing: arrangement('printing'),
            finished: arrangement('finished'),
            error: arrangement('error'),
        },
        actions: normalizeWhileActions(record.actions),
    }

    const storedActions = record.actions
    const actionsRepaired =
        !isMissing(storedActions) &&
        (!Array.isArray(storedActions) || normalizeWhileActions(storedActions).join() !== storedActions.join())
    if (actionsRepaired) {
        repairs.push({
            state: 'printing',
            reset: false,
            columns: [],
            actions: true,
            fingerprint: storedFingerprint(storedActions),
        })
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

// Reads an import as the screen reads a stored layout: repairs are kept, a layout that would be reset is refused.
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
    const repairs: HomeLayoutRepair[] = []
    for (const state of homeLayoutStates) {
        // null means not stored: the default is used without a refusal
        const repair = repairArrangement(state, layout.states[state])
        if (repair.reset) return fail('invalid-arrangement', `${state}: not-usable`)

        states[state] = repair.columns
        if (repair.repaired) repairs.push({ state, reset: false, columns: repair.changed.map((index) => index + 1) })
        // an import has no stored copy to keep an extra column in, so it is dropped and reported
        else if (Array.isArray(layout.states[state]) && layout.states[state].length > HOME_COLUMNS) {
            repairs.push({ state, reset: false, columns: [] })
        }
    }

    const actions = normalizeWhileActions(layout.actions)
    if (!Array.isArray(layout.actions) || actions.join() !== layout.actions.join()) return fail('invalid-actions')

    return { ok: true, name, layout: { states, actions }, repairs }
}
