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

// Arrays are not records: a stored value that is an array is unusable wherever an object is expected.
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

// The structure a column must have, whether it is saved or read. The tab strip width is checked by checkColumn, and a
// stored column that fails it is changed when it is read (fitColumn), so no read returns a strip that cannot be saved.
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

// The check for a column, whether it is saved or read: its structure and a tab strip that fits the narrowest column.
export const checkColumn = (state: HomeLayoutState, column: HomeColumn): HomeColumnProblem | null => {
    const problem = checkStructure(state, column)
    if (problem !== null) return problem

    if (column.blocks.length > 1 && column.mode === 'tabs' && tabStripWidth(column.blocks) > HOME_TAB_CONTENT_WIDTH) {
        return 'tabs-too-wide'
    }

    return null
}

// The check for an arrangement, for saving it and for every arrangement that is read.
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

// A tab strip that is too wide becomes a split when the split fits. Otherwise the last blocks are dropped until the strip
// fits, which takes away the block that overflows the column. Only optional blocks are in a strip of two or more, so
// none of the dropped blocks is required.
const fitTabStrip = (state: HomeLayoutState, entry: HomeColumn): HomeColumn => {
    const split: HomeColumn = { mode: 'split', blocks: entry.blocks }
    if (checkColumn(state, split) === null) return split

    let blocks = entry.blocks
    while (blocks.length > 1 && tabStripWidth(blocks) > HOME_TAB_CONTENT_WIDTH) blocks = blocks.slice(0, -1)

    return { mode: blocks.length > 1 ? 'tabs' : 'split', blocks }
}

// Reads one stored column as a column that passes the check for saving it. A split that is too tall becomes tabs when
// the tabs pass. A tab strip that is too wide is fitted (fitTabStrip). Null when the column cannot be made to pass, and
// the caller repairs it.
const fitColumn = (state: HomeLayoutState, entry: HomeColumn): HomeColumn | null => {
    const problem = checkStructure(state, entry)
    if (problem === 'too-tall' && entry.mode === 'split') {
        const tabs: HomeColumn = { mode: 'tabs', blocks: entry.blocks }

        return checkColumn(state, tabs) === null ? tabs : null
    }
    if (problem !== null) return null
    if (checkColumn(state, entry) === null) return entry

    // The structure passed, so the only problem left is the width of a tab strip.
    return fitTabStrip(state, entry)
}

// A column that cannot be used is repaired on its own. A required block that no valid column shows is put in the
// repaired column alone, because a required block such as the problem cannot share a column. Otherwise the column
// gets the default blocks of its position that no other column shows, or else the first unused block of the state.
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

// Adds a required block to the first column that can take it as it is.
const placeInColumn = (state: HomeLayoutState, columns: HomeArrangement, id: HomeBlockId): HomeArrangement | null => {
    for (let index = 0; index < columns.length; index++) {
        const current = columns[index]
        const mode: HomeColumnMode = current.blocks.length < 2 ? 'split' : current.mode
        const placed: HomeColumn = { mode, blocks: [...current.blocks, id] }
        if (checkColumn(state, placed) === null) return replaceColumn(columns, index, placed)
    }

    return null
}

// The mode a column of these blocks is saved with: its own mode when that passes, else the other one. Null when neither.
const modeFor = (state: HomeLayoutState, blocks: HomeBlockId[], preferred: HomeColumnMode): HomeColumnMode | null => {
    if (blocks.length < 2) return checkColumn(state, { mode: 'split', blocks }) === null ? 'split' : null

    const other: HomeColumnMode = preferred === 'split' ? 'tabs' : 'split'
    const mode = [preferred, other].find((candidate) => checkColumn(state, { mode: candidate, blocks }) === null)

    return mode ?? null
}

// Places the required block and every block of the columns, in any columns, so that each column passes the check. Of the
// placements that keep every block, the one that moves the fewest blocks out of their columns is used, and the first one
// found wins a tie. Null means no placement keeps every block.
const searchPlacement = (state: HomeLayoutState, columns: HomeArrangement, id: HomeBlockId): HomeArrangement | null => {
    const items: { block: HomeBlockId; home: number }[] = [
        ...columns.flatMap((entry, index) => entry.blocks.map((block) => ({ block, home: index }))),
        { block: id, home: -1 },
    ]
    const indexes = columns.map((_, index) => index)

    // Adding a block never makes a column that fails for every mode pass, so a partial column that fails is cut off.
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
        // A block in its own column first, so that a tie keeps the blocks where they are.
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

// The search is exhaustive, so a stored arrangement that needs it is searched again on every read of the Home layouts,
// several times per edit. The result depends only on the state, the columns, the block and the tab-width constants, so
// it is kept under a key made from exactly those, and the cache is bounded: the oldest entry goes first. The block
// catalogue is part of the key too, read on every call: homeBlocks is a mutable export, and a change to a block's id,
// height, states, required states or scrolling changes the search.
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

// How many exhaustive placement searches have run since the cache was cleared. A cache hit does not add to it.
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
        // Moved to the end, so that the entries used most recently are the last to go.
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

// A required block that every column already shows is placed by the repair. This adds one: into a column that has room
// as it is, else by moving blocks between the columns, and only when no placement keeps every block, nothing is placed.
const placeRequired = (state: HomeLayoutState, columns: HomeArrangement, id: HomeBlockId): HomeArrangement | null => {
    return placeInColumn(state, columns, id) ?? placeEverything(state, columns, id)
}

export interface HomeArrangementRepair {
    columns: HomeArrangement
    // True when the stored value was changed to read the arrangement: a column of the screen was repaired, dropped or
    // moved. A stored column past the screen's three columns is not part of the arrangement and is not a repair. False
    // for a state that was never stored.
    repaired: boolean
    // True when nothing usable was stored for this state and the default arrangement is used instead.
    reset: boolean
    // The indexes (0 to 2) of the columns that were changed to read them.
    changed: number[]
    // Set only when an optional block was dropped to make room for a required one: the block, and its column (0 to 2).
    dropped?: { column: number; id: HomeBlockId }
}

const resetArrangement = (state: HomeLayoutState): HomeArrangementRepair => ({
    columns: defaultHomeArrangement(state),
    repaired: true,
    reset: true,
    changed: [],
})

// Whether a stored column reads back exactly as it was stored.
const readsAsStored = (raw: unknown, column: HomeColumn): boolean => {
    if (!isRecord(raw) || !Array.isArray(raw.blocks)) return false

    const stored: unknown[] = raw.blocks

    return (
        raw.mode === column.mode &&
        stored.length === column.blocks.length &&
        column.blocks.every((id, index) => stored[index] === id)
    )
}

// The optional blocks of a stored arrangement, in the order a repair drops them to make room for a missing required block:
// the last block of the last column first. The stored data keeps no order of placement, but addBlock appends a block to
// its column, so the last block in reading order is the likeliest to have been placed last.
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

// Keeps every stored column that can be saved as it is, repairs only the columns that cannot, and resets the whole state
// only when no valid arrangement can be made from what was stored. A state that was never stored (undefined or null)
// is neither repaired nor reset. The arrangement returned always passes checkArrangement, so an edit can be saved to it.
export const repairArrangement = (state: HomeLayoutState, raw: unknown): HomeArrangementRepair => {
    if (isMissing(raw)) {
        return { columns: defaultHomeArrangement(state), repaired: false, reset: false, changed: [] }
    }
    if (!Array.isArray(raw)) return resetArrangement(state)

    const used = new Set<HomeBlockId>()
    // Only the three columns of the screen are read. A stored column past them is not returned here; the edit path keeps
    // it as it is stored, and it is not reported as a repair.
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
    // Only when no placement keeps every block: one optional block is dropped to make room, the first drop that lets the
    // required blocks in is taken, and the column it was in is reported as changed. Reset only when no drop works.
    // A second drop is not attempted, even when dropping two optional blocks would keep the rest of the state. The fuzz
    // in tests/plugins/shellHomeLayout.spec.ts found that case in 10 of 60,000 arrangements. The single-drop rule is kept
    // because it is predictable and every drop is reported to the user, so a reset is the only other outcome.
    if (placed === null) {
        // The check of each drop is defensive. It only chooses between candidates, and the final check below decides what is
        // returned. Over 1.28 million random stored arrangements it never rejected a drop, so those results do not depend on
        // it. It is kept so that a drop is never taken on an arrangement that fails checkArrangement.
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

    // checkArrangement is the single source of truth for validity. The placed arrangement is checked against it here, as
    // the last assertion, so an invalid result is reset and never returned, whichever step produced it. This is a backstop,
    // not a path that inputs reach: the kept and repaired columns already pass checkColumn, and the duplicate and required
    // rules hold by construction. No input found by a fuzz of 1.28 million random stored arrangements reached it. It stays
    // so that a later change to one of the steps cannot save an invalid arrangement.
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
    // True when nothing usable was stored for the state, so its default is shown.
    reset: boolean
    // The screen columns (1 to 3) that were changed to read. Empty for a reset, and for a repair that changed no column:
    // an extra stored column, or the action row.
    columns: number[]
    // Set when an optional block was dropped to read the state: the block, and the screen column (1 to 3) it was in.
    dropped?: { column: number; id: HomeBlockId }
    // Set for a repair of the action row (printing only). It is a repair of its own, never the same notice as a column's.
    actions?: boolean
    // A short fingerprint of what was stored: the stored state for a reset, the stored row for an action row. A notice
    // is keyed by it, so the same breakage stored in a new way is said again.
    fingerprint?: string
    // A short fingerprint of what was stored in each changed column, keyed by the screen column (1 to 3).
    fingerprints?: Record<number, string>
}

// A short hash of a stored value, for a notice key. Two different values only need to differ; this is not a security
// measure, so a fast hash is enough.
export const storedFingerprint = (value: unknown): string => {
    const text = String(JSON.stringify(value))
    let hash = 0x811c9dc5
    for (let index = 0; index < text.length; index++) {
        hash ^= text.charCodeAt(index)
        hash = Math.imul(hash, 0x01000193)
    }

    return (hash >>> 0).toString(36)
}

// Reads a stored layout and reports every state whose stored value was changed to read it. The action row is shown
// while printing, so a repaired action row is reported under printing, as a repair of its own.
export const normalizeHomeLayoutReport = (raw: unknown): { layout: HomeLayout; repairs: HomeLayoutRepair[] } => {
    const record = isRecord(raw) ? raw : {}
    const states = record.states
    // A stored layout that is not an object, or whose states are not an object, cannot be read: every state is reset.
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

// An imported arrangement is read exactly as the screen reads a stored one, so an import accepts what the screen
// would accept after repair, and the repaired arrangement is what is kept. One the screen would reset is refused.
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
        // A state stored as null is not stored: the screen shows its default, so the import does the same, without a refusal.
        const repair = repairArrangement(state, layout.states[state])
        if (repair.reset) return fail('invalid-arrangement', `${state}: not-usable`)

        states[state] = repair.columns
        if (repair.repaired) repairs.push({ state, reset: false, columns: repair.changed.map((index) => index + 1) })
        // An import has no stored copy to keep an extra column in, so a column past the screen's three is dropped here, and
        // that is said, as a repair that names no column.
        else if (Array.isArray(layout.states[state]) && layout.states[state].length > HOME_COLUMNS) {
            repairs.push({ state, reset: false, columns: [] })
        }
    }

    const actions = normalizeWhileActions(layout.actions)
    if (!Array.isArray(layout.actions) || actions.join() !== layout.actions.join()) return fail('invalid-actions')

    return { ok: true, name, layout: { states, actions }, repairs }
}
