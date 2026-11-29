import { beforeEach, describe, expect, it } from 'vitest'
import en from '../../src/locales/en.json'
import {
    HOME_LOCALE_MARGIN,
    HOME_SPLIT_GAP,
    HOME_TAB_BAR_HEIGHT,
    HOME_TAB_CHAR_WIDTH,
    HOME_TAB_CONTENT_WIDTH,
    HOME_TAB_GAP,
    HOME_TAB_PADDING,
    HomeArrangement,
    HomeBlockId,
    HomeLayoutState,
    addBlock,
    blocksForState,
    checkArrangement,
    checkColumn,
    clearPlacementCache,
    columnBudget,
    columnHeight,
    defaultHomeArrangement,
    defaultHomeLayout,
    defaultWhileActions,
    getHomeBlock,
    homeBlocks,
    homeLabelLengths,
    homeLayoutFilename,
    homeLayoutStateFor,
    homeLayoutStates,
    isDefaultArrangement,
    listColumnChoices,
    normalizeArrangement,
    normalizeHomeLayout,
    normalizeHomeLayoutReport,
    normalizeWhileActions,
    parseHomeLayoutImport,
    placementSearchCount,
    removeBlock,
    repairArrangement,
    reorderBlocks,
    replaceBlock,
    requiredBlocks,
    resolveHomeLayouts,
    serializeHomeLayout,
    setColumnMode,
    tabStripWidth,
    unusedBlocks,
    whileActionTargets,
    whileActions,
} from '@/plugins/shellHomeLayout'
import {
    MAX_FEATURE_CLICKS,
    featureClicks,
    featurePath,
    findShellFeature,
    getShellPage,
    settingsTabNames,
    shellOnlySettingsTabNames,
    shellPages,
} from '@/plugins/shellNavigation'
import { buildShellSettingsTabs } from '@/components/shell/settingsTabs'

const names = (columns: HomeArrangement | null): HomeBlockId[][] => (columns ?? []).map((column) => column.blocks)

// mulberry32: a small seeded generator, so a randomised test is the same on every run.
const mulberry32 = (seed: number) => (): number => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

describe('the approved default Home', () => {
    it('shows what the shell showed before Home could be arranged', () => {
        expect(defaultHomeArrangement('idle')).toEqual([
            { mode: 'split', blocks: ['start'] },
            { mode: 'split', blocks: ['ready'] },
            { mode: 'split', blocks: ['camera', 'spool', 'last'] },
        ])
        expect(defaultHomeArrangement('printing')).toEqual([
            { mode: 'split', blocks: ['job'] },
            { mode: 'tabs', blocks: ['camera', 'console'] },
            { mode: 'split', blocks: ['heat', 'spool', 'events'] },
        ])
        expect(defaultHomeArrangement('finished')).toEqual(defaultHomeArrangement('printing'))
        expect(defaultHomeArrangement('error')).toEqual([
            { mode: 'split', blocks: ['problem'] },
            { mode: 'tabs', blocks: ['console', 'camera'] },
            { mode: 'split', blocks: ['heat', 'events'] },
        ])
        expect(defaultWhileActions).toEqual(['nudge', 'speed', 'filament', 'queue'])
    })

    it('is valid in every state and fits without scrolling', () => {
        homeLayoutStates.forEach((state) => {
            expect(checkArrangement(state, defaultHomeArrangement(state)), state).toBeNull()
            expect(isDefaultArrangement(state, defaultHomeArrangement(state))).toBe(true)
        })
    })

    it('uses the printing arrangement while the print is paused', () => {
        expect(homeLayoutStateFor('paused')).toBe('printing')
        expect(homeLayoutStateFor('finished')).toBe('finished')
        expect(homeLayoutStateFor('nonsense')).toBe('idle')
    })
})

describe('the block catalogue', () => {
    it('offers every block in at least one state and none that is taller than a column', () => {
        homeBlocks.forEach((block) => {
            expect(block.states.length, block.id).toBeGreaterThan(0)
            block.states.forEach((state) => expect(block.height, block.id).toBeLessThanOrEqual(columnBudget(state)))
        })
    })

    it('keeps the controls a state cannot do without', () => {
        expect(requiredBlocks('printing')).toEqual(['job'])
        expect(requiredBlocks('finished')).toEqual(['job'])
        expect(requiredBlocks('error')).toEqual(['problem'])
        expect(requiredBlocks('idle')).toEqual([])
    })

    it('only offers a block where it has something to show', () => {
        const ids = (state: HomeLayoutState) => blocksForState(state).map((block) => block.id)

        expect(ids('idle')).not.toContain('job')
        expect(ids('printing')).not.toContain('start')
        expect(ids('error')).toContain('problem')
        expect(ids('idle')).toEqual(expect.arrayContaining(['camera', 'console', 'heat', 'spool', 'macros']))
    })
})

describe('the height of a column', () => {
    it('is the height of its only block', () => {
        expect(columnHeight({ mode: 'split', blocks: ['heat'] })).toBe(getHomeBlock('heat').height)
        expect(columnHeight({ mode: 'tabs', blocks: ['heat'] })).toBe(getHomeBlock('heat').height)
    })

    it('adds up the blocks of a split and the rules between them', () => {
        expect(columnHeight({ mode: 'split', blocks: ['heat', 'spool'] })).toBe(
            getHomeBlock('heat').height + getHomeBlock('spool').height + HOME_SPLIT_GAP
        )
    })

    it('is the tallest tab plus the tab bar', () => {
        expect(columnHeight({ mode: 'tabs', blocks: ['heat', 'console', 'events'] })).toBe(
            HOME_TAB_BAR_HEIGHT + getHomeBlock('console').height
        )
    })

    it('has less room while the action row is shown', () => {
        expect(columnBudget('printing')).toBeLessThan(columnBudget('idle'))
        expect(columnBudget('finished')).toBe(columnBudget('idle'))
    })
})

describe('checkColumn', () => {
    it('rejects a split that cannot fit at 1280x720', () => {
        expect(checkColumn('idle', { mode: 'split', blocks: ['ready', 'spool'] })).toBe('too-tall')
        expect(checkColumn('idle', { mode: 'tabs', blocks: ['ready', 'spool'] })).toBeNull()
    })

    it('judges the same split by the room of the state', () => {
        const blocks: HomeBlockId[] = ['camera', 'heat', 'spool']

        expect(checkColumn('idle', { mode: 'split', blocks })).toBeNull()
        expect(checkColumn('printing', { mode: 'split', blocks })).toBe('too-tall')
    })

    it('rejects empty, overfull and unknown columns', () => {
        expect(checkColumn('idle', { mode: 'split', blocks: [] })).toBe('empty')
        expect(
            checkColumn('idle', { mode: 'tabs', blocks: ['camera', 'console', 'heat', 'spool', 'macros', 'last'] })
        ).toBe('too-many')
        expect(checkColumn('idle', { mode: 'tabs', blocks: ['webcam' as HomeBlockId] })).toBe('unknown-block')
        expect(checkColumn('idle', { mode: 'split', blocks: ['job'] })).toBe('not-in-state')
    })

    it('never hides the controls of a print or of an error behind a tab', () => {
        expect(checkColumn('finished', { mode: 'tabs', blocks: ['job', 'camera'] })).toBe('required-in-tabs')
        expect(checkColumn('printing', { mode: 'split', blocks: ['job'] })).toBeNull()
        expect(checkColumn('error', { mode: 'tabs', blocks: ['problem', 'console'] })).toBe('scrolls-with-others')
    })
})

describe('checkArrangement', () => {
    it('needs three columns, each block once and the required blocks', () => {
        const idle = defaultHomeArrangement('idle')

        expect(checkArrangement('idle', idle.slice(0, 2))).toBe('column-count')
        expect(checkArrangement('idle', [idle[0], idle[1], { mode: 'split', blocks: ['start'] }])).toBe(
            'duplicate-block'
        )
        expect(
            checkArrangement('printing', [
                { mode: 'split', blocks: ['camera'] },
                { mode: 'split', blocks: ['console'] },
                { mode: 'split', blocks: ['heat'] },
            ])
        ).toBe('required-missing')
    })
})

describe('normalizeArrangement', () => {
    it('falls back to the default for missing and broken data', () => {
        expect(normalizeArrangement('idle', undefined)).toEqual(defaultHomeArrangement('idle'))
        expect(normalizeArrangement('idle', 'broken')).toEqual(defaultHomeArrangement('idle'))
        expect(normalizeArrangement('idle', [{ blocks: ['start'] }])).toEqual(defaultHomeArrangement('idle'))
        // a repeated block is dropped and the empty columns take the default blocks of their positions
        expect(normalizeArrangement('printing', [{ blocks: ['job'] }, { blocks: ['job'] }, {}])).toEqual(
            defaultHomeArrangement('printing')
        )
    })

    it('keeps the valid columns when the one that is bad holds a required block', () => {
        // the example from review: problem is required in error and cannot share a column, so column 1 becomes problem alone
        const result = repairArrangement('error', [
            { mode: 'split', blocks: ['heat'] },
            { mode: 'tabs', blocks: ['problem', 'console'] },
            { mode: 'split', blocks: ['events'] },
        ])

        expect(result.reset).toBe(false)
        expect(result.columns).toEqual([
            { mode: 'split', blocks: ['heat'] },
            { mode: 'split', blocks: ['problem'] },
            { mode: 'split', blocks: ['events'] },
        ])
    })

    it('puts a missing required block into a column that has room, and keeps the rest', () => {
        const result = repairArrangement('printing', [
            { mode: 'split', blocks: ['camera'] },
            { mode: 'split', blocks: ['heat'] },
            { mode: 'split', blocks: [] },
        ])

        expect(result.reset).toBe(false)
        expect(result.columns).toEqual([
            { mode: 'split', blocks: ['camera'] },
            { mode: 'split', blocks: ['heat'] },
            { mode: 'split', blocks: ['job'] },
        ])
    })

    it('keeps two valid stored columns when the arrangement has two columns, and repairs the third', () => {
        const result = repairArrangement('idle', [
            { mode: 'split', blocks: ['start'] },
            { mode: 'split', blocks: ['ready'] },
        ])

        expect(result.reset).toBe(false)
        expect(result.repaired).toBe(true)
        expect(names(result.columns)).toEqual([['start'], ['ready'], ['camera', 'spool', 'last']])
    })

    it('keeps the first three stored columns when there are four, and reports the repair', () => {
        const result = repairArrangement('idle', [
            { mode: 'split', blocks: ['ready'] },
            { mode: 'split', blocks: ['start'] },
            { mode: 'split', blocks: ['camera'] },
            { mode: 'split', blocks: ['heat'] },
        ])

        expect(result).toEqual({
            columns: [
                { mode: 'split', blocks: ['ready'] },
                { mode: 'split', blocks: ['start'] },
                { mode: 'split', blocks: ['camera'] },
            ],
            repaired: false,
            reset: false,
            changed: [],
        })
    })

    it('resets a state only when what is stored is not usable as an arrangement at all', () => {
        const idle = defaultHomeArrangement('idle')

        expect(repairArrangement('idle', 'broken')).toEqual({ columns: idle, repaired: true, reset: true, changed: [] })
        expect(repairArrangement('idle', { columns: 3 })).toEqual({
            columns: idle,
            repaired: true,
            reset: true,
            changed: [],
        })
    })

    it('does not count a state that was never stored, or stored as null, as a repair or a reset', () => {
        const idle = defaultHomeArrangement('idle')

        expect(repairArrangement('idle', undefined)).toEqual({
            columns: idle,
            repaired: false,
            reset: false,
            changed: [],
        })
        expect(repairArrangement('idle', null)).toEqual({ columns: idle, repaired: false, reset: false, changed: [] })
        expect(normalizeHomeLayoutReport({ states: { idle: null, printing: null } }).repairs).toEqual([])
    })

    it('reports every stored state that was changed to read, with its columns, and says which were reset', () => {
        const report = normalizeHomeLayoutReport({
            states: {
                idle: [{ mode: 'split', blocks: ['start'] }],
                printing: { not: 'an array' },
            },
        })

        // idle keeps its first column; the second and third were missing and are filled in
        expect(report.repairs).toEqual([
            {
                state: 'idle',
                reset: false,
                columns: [2, 3],
                fingerprints: { 2: expect.any(String), 3: expect.any(String) },
            },
            { state: 'printing', reset: true, columns: [], fingerprint: expect.any(String) },
        ])
        expect(normalizeHomeLayoutReport(undefined).repairs).toEqual([])
    })

    it('reports a stored layout that is not an object as every state reset', () => {
        expect(normalizeHomeLayoutReport('broken').repairs).toEqual(
            homeLayoutStates.map((state) => ({ state, reset: true, columns: [], fingerprint: expect.any(String) }))
        )
    })

    it('reports a stored action row that is repaired under printing, and one that is not stored as nothing', () => {
        expect(normalizeHomeLayoutReport({ actions: ['macros', 'macros'] }).repairs).toEqual([
            { state: 'printing', reset: false, columns: [], actions: true, fingerprint: expect.any(String) },
        ])
        expect(normalizeHomeLayoutReport({ actions: ['macros', 'speed', 'console', 'limits'] }).repairs).toEqual([])
        expect(normalizeHomeLayoutReport({}).repairs).toEqual([])
    })

    it('does not report a stored column past the screen as a repair, and still reports a column of the screen that is broken', () => {
        const start = { mode: 'split', blocks: ['start'] }
        const valid = [
            start,
            { mode: 'split', blocks: ['ready'] },
            { mode: 'split', blocks: ['camera', 'spool', 'last'] },
            { mode: 'split', blocks: ['heat'] },
        ]
        expect(normalizeHomeLayoutReport({ states: { idle: valid } }).repairs).toEqual([])

        const broken = [start, { mode: 'split', blocks: ['start', 'ready'] }, valid[2], valid[3]]
        expect(normalizeHomeLayoutReport({ states: { idle: broken } }).repairs).toEqual([
            { state: 'idle', reset: false, columns: [2], fingerprints: { 2: expect.any(String) } },
        ])
    })

    it('reports the action row and a column of the same state as two repairs, so neither hides the other', () => {
        const report = normalizeHomeLayoutReport({
            states: {
                printing: [
                    { mode: 'split', blocks: ['job'] },
                    { mode: 'split', blocks: ['camera', 'console'] },
                    { mode: 'split', blocks: ['junk'] },
                ],
            },
            actions: ['macros', 'macros'],
        })

        expect(report.repairs).toEqual([
            { state: 'printing', reset: false, columns: [3], fingerprints: { 3: expect.any(String) } },
            { state: 'printing', reset: false, columns: [], actions: true, fingerprint: expect.any(String) },
        ])
    })

    it('fingerprints what was stored, so the same column stored in another way has another fingerprint', () => {
        const stored = (block: string) =>
            normalizeHomeLayoutReport({
                states: {
                    idle: [
                        { mode: 'split', blocks: ['start'] },
                        { mode: 'split', blocks: ['ready'] },
                        { mode: 'split', blocks: [block] },
                    ],
                },
            }).repairs[0].fingerprints?.[3]

        expect(stored('junk')).toEqual(expect.any(String))
        expect(stored('junk')).toBe(stored('junk'))
        expect(stored('junk')).not.toBe(stored('nonsense'))
    })

    it('places a required block by moving an optional block out of the way when no column has room', () => {
        // Every column is valid, but problem scrolls and cannot share a column, so none can take it as it is. One block
        // moves, the fewest possible: camera joins heat, and the column it leaves becomes problem alone.
        const result = repairArrangement('error', [
            { mode: 'split', blocks: ['heat'] },
            { mode: 'split', blocks: ['events'] },
            { mode: 'split', blocks: ['camera'] },
        ])

        expect(result.reset).toBe(false)
        expect(result.repaired).toBe(true)
        expect(result.columns).toEqual([
            { mode: 'split', blocks: ['heat', 'camera'] },
            { mode: 'split', blocks: ['events'] },
            { mode: 'split', blocks: ['problem'] },
        ])
        expect(result.changed).toEqual([0, 2])
    })

    it('keeps every default arrangement as stored: reading it repairs nothing', () => {
        homeLayoutStates.forEach((state) => {
            const result = repairArrangement(state, defaultHomeArrangement(state))

            expect(result.repaired, state).toBe(false)
            expect(result.columns, state).toEqual(defaultHomeArrangement(state))
        })
    })

    it('every default arrangement passes the check for saving it', () => {
        homeLayoutStates.forEach((state) => {
            expect(checkArrangement(state, defaultHomeArrangement(state)), state).toBeNull()
        })
    })

    it('keeps a valid arrangement', () => {
        const custom = [
            { mode: 'split', blocks: ['ready'] },
            { mode: 'tabs', blocks: ['start', 'macros'] },
            { mode: 'split', blocks: ['camera', 'heat'] },
        ]

        expect(normalizeArrangement('idle', custom)).toEqual(custom)
    })

    it('repairs one bad column and keeps the other columns as stored', () => {
        const result = normalizeArrangement('idle', [
            { mode: 'split', blocks: ['ready'] },
            { mode: 'split', blocks: [] },
            { mode: 'split', blocks: ['camera', 'spool', 'last'] },
        ])

        expect(names(result)).toEqual([['ready'], ['start'], ['camera', 'spool', 'last']])
    })

    it('drops a block the state does not show from its own column only', () => {
        const result = normalizeArrangement('idle', [
            { mode: 'split', blocks: ['start'] },
            { mode: 'tabs', blocks: ['job', 'ready'] },
            { mode: 'split', blocks: ['camera'] },
        ])

        expect(result).toEqual([
            { mode: 'split', blocks: ['start'] },
            { mode: 'tabs', blocks: ['ready'] },
            { mode: 'split', blocks: ['camera'] },
        ])
    })

    it('fits a stored tab strip that is too wide for its column: a split when the split fits', () => {
        // events, console and heat are too wide as tabs in the narrowest column, and fit as a split of the error screen
        const stored: HomeArrangement = [
            { mode: 'tabs', blocks: ['events', 'console', 'heat'] },
            { mode: 'split', blocks: ['problem'] },
            { mode: 'split', blocks: ['camera', 'spool'] },
        ]
        const result = repairArrangement('error', stored)

        expect(checkArrangement('error', stored)).toBe('tabs-too-wide')
        expect(result).toEqual({
            columns: [
                { mode: 'split', blocks: ['events', 'console', 'heat'] },
                { mode: 'split', blocks: ['problem'] },
                { mode: 'split', blocks: ['camera', 'spool'] },
            ],
            repaired: true,
            reset: false,
            changed: [0],
        })
        expect(checkArrangement('error', result.columns)).toBeNull()
    })

    it('drops the block that overflows a stored tab strip that cannot be a split, and keeps the rest', () => {
        // start and ready are too tall as a split and too wide as tabs, so ready, which overflows, is dropped
        const strip: HomeArrangement = [
            { mode: 'split', blocks: ['last'] },
            { mode: 'tabs', blocks: ['start', 'ready'] },
            { mode: 'split', blocks: ['camera'] },
        ]

        expect(checkArrangement('idle', strip)).toBe('tabs-too-wide')
        expect(repairArrangement('idle', strip)).toEqual({
            columns: [
                { mode: 'split', blocks: ['last'] },
                { mode: 'split', blocks: ['start'] },
                { mode: 'split', blocks: ['camera'] },
            ],
            repaired: true,
            reset: false,
            changed: [1],
        })
    })

    it('drops blocks from the end of a tab strip until it fits when one drop is not enough', () => {
        const strip: HomeArrangement = [
            { mode: 'tabs', blocks: ['start', 'ready', 'last'] },
            { mode: 'split', blocks: ['camera'] },
            { mode: 'split', blocks: ['heat'] },
        ]

        expect(repairArrangement('idle', strip).columns[0]).toEqual({ mode: 'split', blocks: ['start'] })
        expect(checkArrangement('idle', repairArrangement('idle', strip).columns)).toBeNull()
    })

    it('reads a split that is too tall and cannot be tabs as a column that can be saved, so a later edit succeeds', () => {
        // The example from review: start and ready are too tall as a split and too wide as tabs. The column is repaired,
        // and the state then accepts an edit to another column.
        const stored: HomeArrangement = [
            { mode: 'split', blocks: ['start', 'ready'] },
            { mode: 'split', blocks: ['camera'] },
            { mode: 'split', blocks: ['heat'] },
        ]
        const result = repairArrangement('idle', stored)

        expect(result.reset).toBe(false)
        expect(result.changed).toEqual([0])
        expect(result.columns).toEqual([
            { mode: 'split', blocks: ['start'] },
            { mode: 'split', blocks: ['camera'] },
            { mode: 'split', blocks: ['heat'] },
        ])
        expect(checkArrangement('idle', result.columns)).toBeNull()
        expect(addBlock('idle', result.columns, 1, 'spool')).toEqual([
            { mode: 'split', blocks: ['start'] },
            { mode: 'split', blocks: ['camera', 'spool'] },
            { mode: 'split', blocks: ['heat'] },
        ])
    })

    it('never reads an arrangement that the save check would refuse, and reading it again changes nothing', () => {
        // A seeded generator, so that every run reads the same random stored values, in every state.
        const random = mulberry32(20260612)
        const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]
        const allIds: string[] = [...homeBlocks.map((block) => block.id), 'nonsense']
        const randomColumn = (): unknown => {
            const roll = random()
            if (roll < 0.05) return null
            if (roll < 0.08) return 'junk'
            const blocks = Array.from({ length: Math.floor(random() * 7) }, () => pick(allIds))

            return { mode: pick(['split', 'tabs', 'other']), blocks }
        }
        const randomStored = (): unknown => {
            const roll = random()
            if (roll < 0.03) return undefined
            if (roll < 0.06) return pick(['broken', null, 7])

            return Array.from({ length: Math.floor(random() * 5) }, randomColumn)
        }

        const cases = 2000
        for (let index = 0; index < cases; index++) {
            for (const state of homeLayoutStates) {
                const stored = randomStored()
                const first = repairArrangement(state, stored)
                const label = JSON.stringify({ index, state, stored })

                expect(checkArrangement(state, first.columns), label).toBeNull()

                const again = repairArrangement(state, first.columns)
                expect(again.columns, label).toEqual(first.columns)
                expect(again.repaired, label).toBe(false)
                expect(again.reset, label).toBe(false)
            }
        }
    })

    it('turns a split that does not fit into tabs instead of letting the column scroll', () => {
        const result = normalizeArrangement('idle', [
            { mode: 'split', blocks: ['start'] },
            { mode: 'split', blocks: ['ready', 'spool'] },
            { mode: 'split', blocks: ['camera'] },
        ])

        expect(result[1]).toEqual({ mode: 'tabs', blocks: ['ready', 'spool'] })
    })

    it('drops unknown blocks and blocks listed twice in a column', () => {
        const result = normalizeArrangement('idle', [
            { mode: 'split', blocks: ['start', 'nonsense', 'start'] },
            { mode: 'split', blocks: ['ready'] },
            { mode: 'split', blocks: ['camera'] },
        ])

        expect(names(result)).toEqual([['start'], ['ready'], ['camera']])
    })
})

describe('making room for a required block on read', () => {
    const blocksOf = (columns: HomeArrangement): HomeBlockId[] => columns.flatMap((column) => column.blocks).sort()

    it('places the job of a print by moving blocks, and keeps every block the user placed', () => {
        const result = repairArrangement('printing', [
            { mode: 'split', blocks: ['heat', 'console'] },
            { mode: 'split', blocks: ['camera'] },
            { mode: 'split', blocks: ['spool'] },
        ])

        expect(result.reset).toBe(false)
        expect(checkArrangement('printing', result.columns)).toBeNull()
        expect(blocksOf(result.columns)).toEqual(['camera', 'console', 'heat', 'job', 'spool'])
    })

    it('keeps all six blocks of a finished layout that lacks its job, instead of resetting it', () => {
        const result = repairArrangement('finished', [
            { mode: 'split', blocks: ['camera', 'console'] },
            { mode: 'split', blocks: ['heat', 'spool'] },
            { mode: 'split', blocks: ['macros', 'events'] },
        ])

        expect(result.reset).toBe(false)
        expect(checkArrangement('finished', result.columns)).toBeNull()
        expect(blocksOf(result.columns)).toEqual(['camera', 'console', 'events', 'heat', 'job', 'macros', 'spool'])
    })

    const review: HomeArrangement = [
        { mode: 'split', blocks: ['camera', 'console'] },
        { mode: 'split', blocks: ['heat', 'spool'] },
        { mode: 'split', blocks: ['macros', 'events'] },
    ]

    it('keeps the six blocks of a review print that lacks its job by dropping one optional block, and names its column', () => {
        // The job cannot share a column with any other block, and no placement of all seven keeps them. The last optional
        // block in reading order, events in column 3, is dropped, and the repair reports the columns that changed.
        const result = repairArrangement('printing', review)

        expect(result.reset).toBe(false)
        expect(result.columns).toEqual([
            { mode: 'split', blocks: ['camera', 'console'] },
            { mode: 'tabs', blocks: ['heat', 'spool', 'macros'] },
            { mode: 'split', blocks: ['job'] },
        ])
        expect(checkArrangement('printing', result.columns)).toBeNull()
        expect(result.changed).toEqual([1, 2])
        expect(normalizeHomeLayoutReport({ states: { printing: review } }).repairs).toEqual([
            {
                state: 'printing',
                reset: false,
                columns: [2, 3],
                fingerprints: { 2: expect.any(String), 3: expect.any(String) },
                dropped: { column: 3, id: 'events' },
            },
        ])
    })
})

describe('the placement search', () => {
    const review: HomeArrangement = [
        { mode: 'split', blocks: ['camera', 'console'] },
        { mode: 'split', blocks: ['heat', 'spool'] },
        { mode: 'split', blocks: ['macros', 'events'] },
    ]

    beforeEach(() => clearPlacementCache())

    it('is not searched again for an input it has already placed, and reads the same result', () => {
        const first = repairArrangement('printing', review)
        const searches = placementSearchCount()
        expect(searches).toBeGreaterThan(0)

        const second = repairArrangement('printing', review)
        expect(placementSearchCount()).toBe(searches)
        expect(second).toEqual(first)
    })

    it('searches again for an input that differs, even by one block', () => {
        repairArrangement('printing', review)
        const searches = placementSearchCount()

        repairArrangement('printing', [
            { mode: 'split', blocks: ['camera', 'console'] },
            { mode: 'split', blocks: ['heat'] },
            { mode: 'split', blocks: ['macros', 'events'] },
        ])
        expect(placementSearchCount()).toBeGreaterThan(searches)
    })

    it('hands out a copy, so changing a result does not change what is cached', () => {
        const first = repairArrangement('printing', review)
        first.columns[0].blocks.push('heat')

        expect(repairArrangement('printing', review).columns[0].blocks).toEqual(['camera', 'console'])
    })

    it('searches again when the block catalogue changes, so a cached result is not read for a different catalogue', () => {
        const first = repairArrangement('printing', review)
        const job = homeBlocks.find((block) => block.id === 'job')
        if (job === undefined) throw new Error('no job block in the catalogue')
        const height = job.height
        const searches = placementSearchCount()

        try {
            job.height = height * 4
            const second = repairArrangement('printing', review)

            expect(placementSearchCount()).toBeGreaterThan(searches)
            expect(second).not.toEqual(first)
        } finally {
            job.height = height
        }

        // The catalogue is back as it was, and the same input reads the same result as before the change.
        expect(repairArrangement('printing', review)).toEqual(first)
    })
})

describe('a stored value that is an array where an object is expected', () => {
    const everyReset = homeLayoutStates.map((state) => ({
        state,
        reset: true,
        columns: [],
        fingerprint: expect.any(String),
    }))

    it('resets every state of a layout that is an array', () => {
        const report = normalizeHomeLayoutReport([])

        expect(report.repairs).toEqual(everyReset)
        expect(report.layout).toEqual(defaultHomeLayout())
    })

    it('resets every state when the states are an array, and does not read the list as each arrangement', () => {
        const report = normalizeHomeLayoutReport({ states: defaultHomeArrangement('idle') })

        expect(report.repairs).toEqual(everyReset)
        expect(report.layout.states.printing).toEqual(defaultHomeArrangement('printing'))
    })
})

describe('editing an arrangement', () => {
    const idle = defaultHomeArrangement('idle')

    it('lists the blocks that are not on Home yet', () => {
        expect(unusedBlocks('idle', idle)).toEqual(['console', 'heat', 'macros'])
        expect(unusedBlocks('error', defaultHomeArrangement('error'))).toEqual(['spool', 'macros'])
    })

    it('adds a block as a split when it fits and as tabs when it does not', () => {
        expect(addBlock('idle', idle, 0, 'heat')?.[0]).toEqual({ mode: 'split', blocks: ['start', 'heat'] })
        expect(addBlock('idle', idle, 1, 'heat')?.[1]).toEqual({ mode: 'tabs', blocks: ['ready', 'heat'] })
        // four tabs do not fit the narrowest column, and a split of them would be too tall
        expect(addBlock('idle', idle, 2, 'heat')).toBeNull()
    })

    it('refuses a block that is already used, unknown here or cannot fit at all', () => {
        expect(addBlock('idle', idle, 0, 'camera')).toBeNull()
        expect(addBlock('idle', idle, 0, 'job')).toBeNull()
        expect(addBlock('printing', defaultHomeArrangement('printing'), 0, 'macros')).toBeNull()
        expect(addBlock('idle', idle, 7, 'heat')).toBeNull()
    })

    it('removes a block but never the last one of a column or a required one', () => {
        expect(names(removeBlock('idle', idle, 2, 'spool'))[2]).toEqual(['camera', 'last'])
        expect(removeBlock('idle', idle, 0, 'start')).toBeNull()
        expect(removeBlock('printing', defaultHomeArrangement('printing'), 0, 'job')).toBeNull()
    })

    it('swaps one block for another', () => {
        expect(names(replaceBlock('idle', idle, 1, 'ready', 'macros'))[1]).toEqual(['macros'])
        expect(replaceBlock('idle', idle, 1, 'ready', 'start')).toBeNull()
        expect(replaceBlock('printing', defaultHomeArrangement('printing'), 0, 'job', 'macros')).toBeNull()
    })

    it('reorders the blocks of a column and nothing else', () => {
        expect(names(reorderBlocks('idle', idle, 2, ['last', 'camera', 'spool']))[2]).toEqual([
            'last',
            'camera',
            'spool',
        ])
        expect(reorderBlocks('idle', idle, 2, ['last', 'camera'])).toBeNull()
        expect(reorderBlocks('idle', idle, 2, ['last', 'camera', 'heat'])).toBeNull()
    })

    it('switches between tabs and split only when the split fits', () => {
        const printing = defaultHomeArrangement('printing')

        expect(setColumnMode('printing', printing, 1, 'split')?.[1].mode).toBe('split')
        expect(setColumnMode('printing', printing, 1, 'tabs')?.[1].mode).toBe('tabs')
        // heat, spool and events as tabs are about 270px wide, more than the narrowest column has
        expect(setColumnMode('printing', printing, 2, 'tabs')).toBeNull()

        const crowded: HomeArrangement = [
            { mode: 'split', blocks: ['start'] },
            { mode: 'split', blocks: ['ready'] },
            { mode: 'tabs', blocks: ['camera', 'console', 'spool'] },
        ]
        expect(setColumnMode('idle', crowded, 2, 'split')).toBeNull()
    })

    it('never produces an arrangement that fails the check', () => {
        homeLayoutStates.forEach((state) => {
            let columns = defaultHomeArrangement(state)
            unusedBlocks(state, columns).forEach((id, index) => {
                columns = addBlock(state, columns, index % 3, id) ?? columns
                expect(checkArrangement(state, columns), `${state} ${id}`).toBeNull()
            })
        })
    })
})

describe('listColumnChoices', () => {
    it('lists only combinations that pass the check', () => {
        homeLayoutStates.forEach((state) => {
            const splits = listColumnChoices(state, 'split')
            const tabs = listColumnChoices(state, 'tabs')

            expect(splits.length, state).toBeGreaterThan(3)
            expect(tabs.length, state).toBeGreaterThan(0)
            splits.forEach((blocks) => expect(checkColumn(state, { mode: 'split', blocks })).toBeNull())
            tabs.forEach((blocks) => expect(checkColumn(state, { mode: 'tabs', blocks })).toBeNull())
        })
    })

    it('offers the tab strips that fit the narrowest column, and not the ones that do not', () => {
        // camera and console: 6 + 7 letters. 13 x 8px x 1.3 = 135.2px, plus 2 x 28px of padding and a 4px gap = 195.2px
        // start and ready: 13 + 9 letters. 22 x 8px x 1.3 = 228.8px, plus 2 x 28px and a 4px gap = 288.8px, over 259px
        const offered = listColumnChoices('idle', 'tabs').map((blocks) => [...blocks].sort().join())

        expect(offered).toContain('camera,console')
        expect(offered).not.toContain('ready,start')
        expect(offered).not.toContain(['start', 'ready', 'last'].sort().join())
    })

    it('measures each tab label from the English strings', () => {
        // the label lengths are the ones in en.json, so a label that changes there is noticed here
        homeBlocks.forEach((block) => {
            const label = en.Shell.Home.Blocks[block.id as keyof typeof en.Shell.Home.Blocks]
            expect(homeLabelLengths[block.id], block.id).toBe(label.length)
        })
    })

    it('gives the narrowest column 259px for a tab strip', () => {
        // (1280 - 208) x 5/17 - 2 x 28, rounded down
        expect(HOME_TAB_CONTENT_WIDTH).toBe(259)
    })

    it('adds a 30% margin to the English label widths for longer translations', () => {
        expect(HOME_LOCALE_MARGIN).toBe(0.3)
        expect(tabStripWidth(['camera'])).toBeCloseTo(6 * HOME_TAB_CHAR_WIDTH * 1.3 + HOME_TAB_PADDING)
    })

    it('rejects a tab strip whose English labels fit without the margin but not with it', () => {
        const start = en.Shell.Home.Blocks.start.length
        const ready = en.Shell.Home.Blocks.ready.length
        // without the margin: 22 x 8 + 2 x 28 + 4 = 236px, which would fit in 259px
        expect((start + ready) * HOME_TAB_CHAR_WIDTH + 2 * HOME_TAB_PADDING + HOME_TAB_GAP).toBeLessThanOrEqual(
            HOME_TAB_CONTENT_WIDTH
        )

        expect(checkColumn('idle', { mode: 'tabs', blocks: ['start', 'ready'] })).toBe('tabs-too-wide')
    })

    it('keeps every default tab strip inside the narrowest column with the margin', () => {
        homeLayoutStates.forEach((state) => {
            defaultHomeArrangement(state)
                .filter((column) => column.mode === 'tabs')
                .forEach((column) => {
                    expect(tabStripWidth(column.blocks), `${state} ${column.blocks.join()}`).toBeLessThanOrEqual(
                        HOME_TAB_CONTENT_WIDTH
                    )
                })
        })
    })

    it('contains the splits of the default Home', () => {
        expect(listColumnChoices('idle', 'split').map((blocks) => [...blocks].sort().join())).toContain(
            'camera,last,spool'
        )
        expect(listColumnChoices('printing', 'split').map((blocks) => [...blocks].sort().join())).toContain(
            'events,heat,spool'
        )
    })
})

describe('the action row', () => {
    it('needs exactly four different known actions', () => {
        expect(normalizeWhileActions(['macros', 'speed', 'console', 'limits'])).toEqual([
            'macros',
            'speed',
            'console',
            'limits',
        ])
        expect(normalizeWhileActions(['macros', 'speed', 'console'])).toEqual(defaultWhileActions)
        expect(normalizeWhileActions(['macros', 'macros', 'console', 'limits'])).toEqual(defaultWhileActions)
        expect(normalizeWhileActions(['macros', 'speed', 'console', 'explode'])).toEqual(defaultWhileActions)
        expect(normalizeWhileActions('nudge')).toEqual(defaultWhileActions)
    })
})

describe('resolveHomeLayouts', () => {
    it('has the default layout when nothing is stored', () => {
        const expected = {
            activeId: 'default',
            layouts: [{ id: 'default', name: '', order: 0, layout: defaultHomeLayout() }],
            repairs: [],
        }

        expect(resolveHomeLayouts(undefined)).toEqual(expected)
        expect(resolveHomeLayouts({ active: 'gone', items: {} })).toEqual(expected)
        expect(resolveHomeLayouts('broken')).toEqual(expected)
    })

    it('lists stored layouts in order and repairs broken ones', () => {
        const result = resolveHomeLayouts({
            active: 'b',
            items: {
                b: { name: 'Calibration', order: 2, layout: 'broken' },
                a: { name: 'Everyday', order: 1, layout: { actions: ['macros', 'speed', 'console', 'limits'] } },
                junk: 4,
            },
        })

        expect(result.activeId).toBe('b')
        expect(result.layouts.map((layout) => layout.name)).toEqual(['Everyday', 'Calibration'])
        expect(result.layouts[1].layout).toEqual(defaultHomeLayout())
        expect(result.layouts[0].layout.actions).toEqual(['macros', 'speed', 'console', 'limits'])
        expect(result.layouts[0].layout.states.idle).toEqual(defaultHomeArrangement('idle'))
    })

    it('falls back to the first layout when the active one is missing', () => {
        expect(resolveHomeLayouts({ active: 'gone', items: { a: { name: 'A', order: 1 } } }).activeId).toBe('a')
    })
})

describe('export and import', () => {
    const layout = normalizeHomeLayout({
        states: {
            idle: [
                { mode: 'split', blocks: ['ready'] },
                { mode: 'tabs', blocks: ['start', 'macros'] },
                { mode: 'split', blocks: ['camera', 'heat'] },
            ],
        },
        actions: ['macros', 'speed', 'console', 'limits'],
    })
    const exported = () => JSON.parse(serializeHomeLayout('Calibration', layout))
    const importOf = (data: unknown) => parseHomeLayoutImport(JSON.stringify(data))

    it('round-trips a layout', () => {
        expect(parseHomeLayoutImport(serializeHomeLayout('Calibration', layout))).toEqual({
            ok: true,
            name: 'Calibration',
            layout,
            repairs: [],
        })
    })

    it('imports its own export of every stored layout, repaired ones included', () => {
        const stored = resolveHomeLayouts({
            items: {
                a: { name: 'Repaired', layout: { states: { idle: 'broken', printing: [] }, actions: 7 } },
                b: {
                    name: 'Too tall',
                    layout: {
                        states: {
                            idle: [
                                { mode: 'split', blocks: ['start'] },
                                { mode: 'split', blocks: ['ready', 'heat', 'unknown'] },
                                { mode: 'split', blocks: ['camera'] },
                            ],
                        },
                    },
                },
            },
        })

        stored.layouts.forEach((entry) => {
            expect(parseHomeLayoutImport(serializeHomeLayout(entry.name, entry.layout))).toEqual({
                ok: true,
                name: entry.name,
                layout: entry.layout,
                repairs: [],
            })
        })
    })

    it('exports a layout that was repaired on read, and imports it back as the same repaired layout', () => {
        // idle's second column is a tab strip that is too wide and too tall as a split, so it is repaired on read
        const stored = resolveHomeLayouts({
            items: {
                a: {
                    name: 'Wide',
                    layout: {
                        states: {
                            idle: [
                                { mode: 'split', blocks: ['last'] },
                                { mode: 'tabs', blocks: ['start', 'ready'] },
                                { mode: 'split', blocks: ['camera'] },
                            ],
                        },
                    },
                },
            },
        })
        const repaired = stored.layouts[0].layout

        expect(repaired.states.idle[1]).toEqual({ mode: 'split', blocks: ['start'] })
        expect(parseHomeLayoutImport(serializeHomeLayout('Wide', repaired))).toEqual({
            ok: true,
            name: 'Wide',
            layout: repaired,
            repairs: [],
        })
    })

    it('imports a hand-made file with a too-wide tab strip the way the screen reads it, and reports the change', () => {
        const data = exported()
        data.layout.states.idle = [
            { mode: 'split', blocks: ['last'] },
            { mode: 'tabs', blocks: ['start', 'ready'] },
            { mode: 'split', blocks: ['camera'] },
        ]

        const result = importOf(data)

        // The tab strip of start and ready is too wide, and a split of them is too tall, so column 2 keeps its first block.
        expect(result).toEqual({
            ok: true,
            name: 'Calibration',
            layout: expect.any(Object),
            repairs: [{ state: 'idle', reset: false, columns: [2] }],
        })
        expect(result.ok && result.layout.states.idle).toEqual([
            { mode: 'split', blocks: ['last'] },
            { mode: 'split', blocks: ['start'] },
            { mode: 'split', blocks: ['camera'] },
        ])
        expect(result.ok && checkArrangement('idle', result.layout.states.idle)).toBeNull()
    })

    it('builds a safe file name', () => {
        expect(homeLayoutFilename('Farm glance!')).toBe('mainsail-home-farm-glance.json')
        expect(homeLayoutFilename('../..')).toBe('mainsail-home-layout.json')
    })

    it('rejects files that are not a Home layout', () => {
        expect(parseHomeLayoutImport('{ nope')).toMatchObject({ ok: false, error: 'not-json' })
        expect(parseHomeLayoutImport(' '.repeat(200000))).toMatchObject({ ok: false, error: 'too-large' })
        expect(importOf({ format: 'mainsail-dashboard-layout', version: 1 })).toMatchObject({ error: 'not-a-layout' })
        expect(importOf({ ...exported(), version: 2 })).toMatchObject({ error: 'unsupported-version' })
        expect(importOf({ ...exported(), name: ' ' })).toMatchObject({ error: 'invalid-name' })
    })

    it('rejects unknown keys and missing parts', () => {
        expect(importOf({ ...exported(), extra: 1 })).toMatchObject({ error: 'invalid-structure' })

        const data = exported()
        data.layout.theme = 'dark'
        expect(importOf(data)).toMatchObject({ error: 'invalid-structure', detail: 'layout' })

        const data2 = exported()
        delete data2.layout.states.error
        expect(importOf(data2)).toMatchObject({ error: 'invalid-structure', detail: 'layout.states' })
    })

    it('says an import that drops a column past the screen, as a repair that names no column', () => {
        const extra = exported()
        extra.layout.states.idle.push({ mode: 'split', blocks: ['macros'] })

        expect(importOf(extra)).toMatchObject({ ok: true, repairs: [{ state: 'idle', reset: false, columns: [] }] })
    })

    it('imports an arrangement the way the screen reads it: what can be shown is kept and the rest is repaired', () => {
        // a split that is too tall becomes tabs, as it does on read
        const tooTall = exported()
        tooTall.layout.states.idle[0] = { mode: 'split', blocks: ['ready', 'spool'] }
        const imported = importOf(tooTall)
        expect(imported).toMatchObject({ ok: true, repairs: [{ state: 'idle', reset: false, columns: [1] }] })
        expect(imported.ok && imported.layout.states.idle[0]).toEqual({ mode: 'tabs', blocks: ['ready', 'spool'] })

        // an unknown block is dropped, and the column is repaired
        const unknown = exported()
        unknown.layout.states.idle[0] = { mode: 'split', blocks: ['<script>'] }
        expect(importOf(unknown)).toMatchObject({ ok: true, repairs: [{ state: 'idle', reset: false, columns: [1] }] })

        // an extra key of a column is not part of the arrangement, so nothing is repaired
        const extraKey = exported()
        extraKey.layout.states.idle[0] = { mode: 'split', blocks: ['ready'], onclick: 'x' }
        expect(importOf(extraKey)).toMatchObject({ ok: true, repairs: [] })
    })

    it('imports a print whose job is missing with the job placed and one optional block dropped, as the screen reads it', () => {
        // The default printing arrangement with its job column replaced by macros: the job has no column of its own, so
        // the last optional block in reading order (events) is dropped to make room, and the import keeps the rest.
        const missingJob = exported()
        missingJob.layout.states.printing[0] = { mode: 'split', blocks: ['macros'] }

        expect(importOf(missingJob)).toEqual({
            ok: true,
            name: 'Calibration',
            layout: expect.any(Object),
            repairs: [{ state: 'printing', reset: false, columns: [1, 3] }],
        })
        const imported = importOf(missingJob)
        expect(imported.ok && imported.layout.states.printing).toEqual([
            { mode: 'split', blocks: ['job'] },
            { mode: 'tabs', blocks: ['camera', 'console'] },
            { mode: 'tabs', blocks: ['macros', 'heat', 'spool'] },
        ])
    })

    it('refuses an arrangement that is not a list, which the screen would reset', () => {
        const broken = exported()
        broken.layout.states.idle = 'broken'
        expect(importOf(broken)).toMatchObject({ error: 'invalid-arrangement', detail: 'idle: not-usable' })
    })

    it('imports a state stored as null as not stored: the default is kept and nothing is refused or reported', () => {
        // The screen shows the default for a state that is null, so the import does the same.
        const missing = exported()
        missing.layout.states.error = null

        expect(importOf(missing)).toEqual({
            ok: true,
            name: 'Calibration',
            layout: expect.any(Object),
            repairs: [],
        })
        const imported = importOf(missing)
        expect(imported.ok && imported.layout.states.error).toEqual(defaultHomeArrangement('error'))
    })

    it('rejects an invalid action row', () => {
        const data = exported()
        data.layout.actions = ['macros', 'macros', 'console', 'limits']

        expect(importOf(data)).toMatchObject({ error: 'invalid-actions' })
    })
})

describe('Home layouts in the navigation of the shell', () => {
    it('reaches switching, editing and managing layouts in three clicks or fewer', () => {
        const ids = [
            'home:layout-menu',
            'home:switch-layout',
            'home:edit-layout',
            'home:macros-block',
            'settings:home',
            'settings:home-layouts',
            'settings:while-it-prints',
        ]

        ids.forEach((id) => {
            const feature = findShellFeature(id)

            expect(feature, id).toBeDefined()
            expect(featureClicks(feature!), id).toBeLessThanOrEqual(MAX_FEATURE_CLICKS)
        })
        expect(featurePath(findShellFeature('settings:home-layouts')!)).toBe('/settings/home')
        expect(featurePath(findShellFeature('home:edit-layout')!)).toBe('/')
    })

    it('has its own settings tab in the new shell only', () => {
        expect(shellOnlySettingsTabNames).toEqual(['home'])
        expect(settingsTabNames).not.toContain('home')
        expect(getShellPage('settings').tabs.map((tab) => tab.id)).toContain('home')
    })

    it('gives the Home tab its own title next to the dashboard tab of the classic interface', () => {
        const tabs = buildShellSettingsTabs((key) => key)

        expect(tabs.find((tab) => tab.name === 'home')?.title).toBe('Shell.Home.Layouts')
        expect(tabs.find((tab) => tab.name === 'dashboard')?.title).toBe('Settings.DashboardTab.Dashboard')
    })

    it('sends every action below a print to a page and tab that exist', () => {
        whileActions.forEach((id) => {
            const target = whileActionTargets[id]
            if (target === null) return

            const page = shellPages.find((entry) => entry.id === target.page)
            expect(
                page?.tabs.map((tab) => tab.id),
                id
            ).toContain(target.tab)
        })
        expect(whileActions.filter((id) => whileActionTargets[id] === null)).toEqual(['speed'])
    })
})
