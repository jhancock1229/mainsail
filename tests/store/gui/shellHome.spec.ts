import { beforeEach, describe, expect, it, vi } from 'vitest'
import Vue from 'vue'
import Vuex, { Store } from 'vuex'
import type { HomeEditIntent } from '@/store/gui/shellHomeActions'
import { actions } from '@/store/gui/actions'
import { mutations } from '@/store/gui/mutations'
import { getDefaultState } from '@/store/gui'
import {
    HomeArrangement,
    defaultHomeArrangement,
    defaultHomeLayout,
    defaultWhileActions,
    resolveHomeLayouts,
} from '@/plugins/shellHomeLayout'
import type { GuiState } from '@/store/gui/types'
import { layoutSocket, type LayoutSocket } from './layoutSocket'

Vue.use(Vuex)

type GuiStore = Store<{ gui: GuiState }>

let emit: ReturnType<typeof vi.fn>
let socket: LayoutSocket
// The store the test is using: reads from the socket answer with what it holds, as the server would.
let mounted: GuiStore | null = null

const createStore = (prepare: (state: GuiState) => void = () => {}): GuiStore => {
    const state = getDefaultState()
    prepare(state)

    const store = new Vuex.Store({
        modules: { gui: { namespaced: true, state, actions, mutations } },
    }) as unknown as GuiStore
    mounted = store

    return store
}

const home = (store: GuiStore) => resolveHomeLayouts(store.state.gui.shellHome)
const active = (store: GuiStore) => home(store).layouts.find((entry) => entry.id === home(store).activeId)
const layoutNames = (store: GuiStore) => home(store).layouts.map((entry) => entry.name)
const idOf = (result: unknown): string => (result as { id: string }).id

// The idle arrangement after the user removes 'last' from the default one: the edit every test below makes.
const trimIdle: HomeEditIntent = { kind: 'remove', state: 'idle', index: 2, id: 'last' }
const customIdle: HomeArrangement = [
    { mode: 'split', blocks: ['start'] },
    { mode: 'split', blocks: ['ready'] },
    { mode: 'split', blocks: ['camera', 'spool'] },
]

beforeEach(() => {
    socket = layoutSocket((key) => (mounted?.state.gui as unknown as Record<string, unknown> | undefined)?.[key])
    emit = socket.sent
    ;(Vue as unknown as { $socket: unknown }).$socket = socket
})

describe('Home layouts in the store', () => {
    it('starts with the approved default and writes nothing', () => {
        const store = createStore()

        expect(home(store).layouts).toHaveLength(1)
        expect(active(store)?.layout).toEqual(defaultHomeLayout())
        expect(emit).not.toHaveBeenCalled()
    })

    it('saves an arrangement into the active layout', async () => {
        const store = createStore()
        const saved = await store.dispatch('gui/saveHomeEdit', { layoutId: home(store).activeId, edit: trimIdle })

        expect(saved).toBe('saved')
        expect(active(store)?.layout.states.idle).toEqual(customIdle)
        expect(active(store)?.layout.states.printing).toEqual(defaultHomeArrangement('printing'))
        expect(emit).toHaveBeenCalledWith(
            'server.database.post_item',
            expect.objectContaining({ namespace: 'mainsail', key: 'shellHome.items.default' })
        )
    })

    it('refuses an arrangement that would scroll or lose required controls', async () => {
        const store = createStore()
        // A block that is already in the arrangement, and a printing state without its job, are refused.
        const duplicate = { kind: 'add', state: 'idle', index: 2, id: 'start' } as const
        const noJob = { kind: 'remove', state: 'printing', index: 0, id: 'job' } as const

        expect(await store.dispatch('gui/saveHomeEdit', { layoutId: 'default', edit: duplicate })).toBe('invalid')
        expect(await store.dispatch('gui/saveHomeEdit', { layoutId: 'default', edit: noJob })).toBe('invalid')
        expect(emit).not.toHaveBeenCalled()
    })

    it('saves four different actions and refuses anything else', async () => {
        const store = createStore()

        expect(
            await store.dispatch('gui/saveHomeActions', {
                layoutId: home(store).activeId,
                edit: ['macros', 'speed', 'console', 'limits'],
            })
        ).toBe('saved')
        expect(active(store)?.layout.actions).toEqual(['macros', 'speed', 'console', 'limits'])
        expect(
            await store.dispatch('gui/saveHomeActions', {
                layoutId: home(store).activeId,
                edit: ['macros', 'macros', 'console', 'limits'],
            })
        ).toBe('invalid')
        expect(await store.dispatch('gui/saveHomeActions', { layoutId: home(store).activeId, edit: ['macros'] })).toBe(
            'invalid'
        )
        expect(active(store)?.layout.actions).toEqual(['macros', 'speed', 'console', 'limits'])
    })

    it('resets one state to the approved default, and the action row with the printing state', async () => {
        const store = createStore()
        await store.dispatch('gui/saveHomeEdit', { layoutId: home(store).activeId, edit: trimIdle })
        await store.dispatch('gui/saveHomeActions', {
            layoutId: home(store).activeId,
            edit: ['macros', 'speed', 'console', 'limits'],
        })

        await store.dispatch('gui/resetHomeArrangement', { layoutId: home(store).activeId, edit: 'idle' })
        expect(active(store)?.layout.states.idle).toEqual(defaultHomeArrangement('idle'))
        expect(active(store)?.layout.actions).toEqual(['macros', 'speed', 'console', 'limits'])

        await store.dispatch('gui/resetHomeArrangement', { layoutId: home(store).activeId, edit: 'printing' })
        expect(active(store)?.layout.actions).toEqual(defaultWhileActions)
    })

    it('creates a named copy, keeps each arrangement and switches between them', async () => {
        const store = createStore()
        const id = idOf(await store.dispatch('gui/createHomeLayout', { name: ' Calibration ' }))

        expect(layoutNames(store)).toEqual(['', 'Calibration'])
        expect(home(store).activeId).toBe(id)

        await store.dispatch('gui/saveHomeEdit', { layoutId: home(store).activeId, edit: trimIdle })
        await store.dispatch('gui/switchHomeLayout', 'default')
        expect(active(store)?.layout.states.idle).toEqual(defaultHomeArrangement('idle'))

        await store.dispatch('gui/switchHomeLayout', id)
        expect(active(store)?.layout.states.idle).toEqual(customIdle)

        await store.dispatch('gui/switchHomeLayout', 'gone')
        expect(home(store).activeId).toBe(id)
    })

    it('refuses each Home change while the socket is closed, and writes nothing', async () => {
        const store = createStore()
        const other = idOf(await store.dispatch('gui/createHomeLayout', { name: 'Other' }))
        await store.dispatch('gui/switchHomeLayout', 'default')
        const mark = emit.mock.calls.length
        socket.closed = true

        expect(await store.dispatch('gui/createHomeLayout', { name: 'Calibration' })).toEqual({
            refused: 'unavailable',
        })
        expect(await store.dispatch('gui/switchHomeLayout', other)).toBe('unavailable')
        expect(await store.dispatch('gui/renameHomeLayout', { id: 'default', name: 'Renamed' })).toBe('unavailable')
        expect(await store.dispatch('gui/deleteHomeLayout', other)).toBe('unavailable')
        expect(await store.dispatch('gui/saveHomeEdit', { layoutId: home(store).activeId, edit: trimIdle })).toBe(
            'unavailable'
        )
        expect(
            await store.dispatch('gui/saveHomeActions', {
                layoutId: home(store).activeId,
                edit: ['macros', 'console', 'limits', 'speed'],
            })
        ).toBe('unavailable')
        expect(await store.dispatch('gui/resetHomeArrangement', { layoutId: home(store).activeId, edit: 'idle' })).toBe(
            'unavailable'
        )

        expect(emit.mock.calls.slice(mark)).toEqual([])
        expect(layoutNames(store)).toEqual(['', 'Other'])
        expect(home(store).activeId).toBe('default')
    })

    it('removes a Home layout whose pointer write is not acknowledged, with an acknowledged delete', async () => {
        vi.useFakeTimers()
        const store = createStore()
        let dropped = false
        // The pointer write to the new layout is dropped once. The default layout's pointer is not the one dropped.
        socket.dropWhere = (method, params) => {
            if (dropped || method !== 'server.database.post_item' || params.key !== 'shellHome.active') return false
            if (params.value === 'default') return false
            dropped = true

            return true
        }

        const result = store.dispatch('gui/createHomeLayout', { name: 'Calibration' })
        await vi.runAllTimersAsync()

        expect(await result).toEqual({ refused: 'unavailable' })
        expect(layoutNames(store)).toEqual([''])
        expect(home(store).activeId).toBe('default')
        const deleted = socket.emitAndWait.mock.calls
            .filter(([method]) => method === 'server.database.delete_item')
            .map(([, params]) => String(params.key))
        expect(deleted.filter((key) => key !== 'shellHome.items.default')).toHaveLength(1)
        vi.useRealTimers()
    })

    it('does not save a Home arrangement whose state write is not acknowledged, and puts the stored layout back', async () => {
        vi.useFakeTimers()
        const store = createStore()
        const before = JSON.parse(JSON.stringify(store.state.gui.shellHome))
        // The second write of the edit (the state) is dropped; the first (the layout's entry) is acknowledged.
        let sent = 0
        socket.dropWhere = () => {
            sent += 1

            return sent === 2
        }

        const result = store.dispatch('gui/saveHomeEdit', { layoutId: home(store).activeId, edit: trimIdle })
        await vi.runAllTimersAsync()

        expect(await result).toBe('unavailable')
        expect(store.state.gui.shellHome).toEqual(before)
        expect(home(store).layouts[0].layout.states.idle).toEqual(defaultHomeArrangement('idle'))
        vi.useRealTimers()
    })

    it('duplicates another layout without switching, numbers a used name and refuses an empty one', async () => {
        const store = createStore()
        await store.dispatch('gui/saveHomeEdit', { layoutId: home(store).activeId, edit: trimIdle })
        const first = idOf(await store.dispatch('gui/createHomeLayout', { name: 'Calibration' }))
        await store.dispatch('gui/resetHomeArrangement', { layoutId: home(store).activeId, edit: 'idle' })
        const copy = idOf(
            await store.dispatch('gui/createHomeLayout', {
                name: 'calibration',
                sourceId: 'default',
                activate: false,
            })
        )

        expect(await store.dispatch('gui/createHomeLayout', { name: '  ' })).toEqual({ refused: 'name' })
        expect(layoutNames(store)).toEqual(['', 'Calibration', 'calibration 2'])
        expect(home(store).activeId).toBe(first)
        expect(home(store).layouts.find((entry) => entry.id === copy)?.layout.states.idle).toEqual(customIdle)
    })

    it('renames a layout', async () => {
        const store = createStore()
        await store.dispatch('gui/renameHomeLayout', { id: 'default', name: 'Everyday' })
        await store.dispatch('gui/renameHomeLayout', { id: 'default', name: ' ' })
        await store.dispatch('gui/renameHomeLayout', { id: 'gone', name: 'Nope' })

        expect(layoutNames(store)).toEqual(['Everyday'])
    })

    it('numbers a new name that another layout already has', async () => {
        const store = createStore()
        const id = idOf(await store.dispatch('gui/createHomeLayout', { name: 'Workshop', activate: false }))
        await store.dispatch('gui/renameHomeLayout', { id: 'default', name: 'workshop' })
        await store.dispatch('gui/renameHomeLayout', { id, name: 'Workshop' })

        expect(layoutNames(store)).toEqual(['workshop 2', 'Workshop'])
    })

    it('never deletes the last layout and switches away from a deleted active one', async () => {
        const store = createStore()
        await store.dispatch('gui/deleteHomeLayout', 'default')
        expect(emit).not.toHaveBeenCalled()

        const id = idOf(await store.dispatch('gui/createHomeLayout', { name: 'Calibration' }))
        await store.dispatch('gui/deleteHomeLayout', id)

        expect(layoutNames(store)).toEqual([''])
        expect(home(store).activeId).toBe('default')
        expect(emit).toHaveBeenCalledWith('server.database.delete_item', {
            namespace: 'mainsail',
            key: `shellHome.items.${id}`,
        })
    })

    it('repairs corrupt stored layouts instead of failing', () => {
        const store = createStore((state) => {
            state.shellHome = {
                active: 'gone',
                items: { a: { name: 'Kept', order: 0, layout: { states: { idle: 'broken' }, actions: 7 } } },
            }
        })

        expect(home(store).activeId).toBe('a')
        expect(active(store)?.layout).toEqual(defaultHomeLayout())
    })

    it('accepts an edit after a layout that is an array was read as a reset', async () => {
        const store = createStore((state) => {
            state.shellHome = { active: 'a', items: { a: { name: 'Array', order: 0, layout: [] } } }
        })

        expect(active(store)?.layout).toEqual(defaultHomeLayout())
        expect(await store.dispatch('gui/saveHomeEdit', { layoutId: home(store).activeId, edit: trimIdle })).toBe(
            'saved'
        )
        expect(
            await store.dispatch('gui/saveHomeActions', {
                layoutId: home(store).activeId,
                edit: ['macros', 'speed', 'console', 'limits'],
            })
        ).toBe('saved')
        expect(active(store)?.layout.states.idle).toEqual(customIdle)
        expect(active(store)?.layout.actions).toEqual(['macros', 'speed', 'console', 'limits'])
    })

    it('accepts an edit after states that are an array were read as a reset', async () => {
        const store = createStore((state) => {
            state.shellHome = {
                active: 'a',
                items: { a: { name: 'Array', order: 0, layout: { states: defaultHomeArrangement('idle') } } },
            }
        })

        expect(
            await store.dispatch('gui/resetHomeArrangement', { layoutId: home(store).activeId, edit: 'printing' })
        ).toBe('saved')
        expect(active(store)?.layout.states.printing).toEqual(defaultHomeArrangement('printing'))
        expect(active(store)?.layout.states.idle).toEqual(defaultHomeArrangement('idle'))
    })

    it('accepts an edit to another column after a too-wide tab strip was read and repaired', async () => {
        const store = createStore((state) => {
            state.shellHome = {
                active: 'a',
                items: {
                    a: {
                        name: 'Wide',
                        order: 0,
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
            }
        })
        const read = active(store)?.layout.states.idle ?? []

        expect(read[1]).toEqual({ mode: 'split', blocks: ['start'] })
        expect(
            await store.dispatch('gui/saveHomeEdit', {
                layoutId: home(store).activeId,
                edit: { kind: 'add', state: 'idle', index: 2, id: 'spool' },
            })
        ).toBe('saved')
    })

    it('refuses an empty name for a rename, and keeps the name', async () => {
        const store = createStore()

        expect(await store.dispatch('gui/renameHomeLayout', { id: 'default', name: '  ' })).toBe('invalid')
        expect(layoutNames(store)).toEqual([''])
    })
})

describe('saving over a repaired column', () => {
    // Printing: the job is first, the middle column is macros, and the third is a tab strip too wide for its column, so it
    // is shown with its first three blocks. The stored third column keeps all four blocks.
    const storedPrinting: unknown[] = [
        { mode: 'split', blocks: ['job'] },
        { mode: 'split', blocks: ['macros'] },
        { mode: 'tabs', blocks: ['heat', 'spool', 'camera', 'console'] },
    ]
    const withPrinting = (columns: unknown[]) => (state: GuiState) => {
        state.shellHome = {
            active: 'default',
            showMenu: true,
            items: { default: { name: '', order: 0, layout: { states: { printing: columns } } } },
        } as unknown as GuiState['shellHome']
    }
    const storedStates = (store: GuiStore) =>
        (store.state.gui.shellHome as { items: Record<string, { layout: { states: Record<string, unknown[]> } }> })
            .items.default.layout.states

    it('writes only the column the user edited, and keeps the repaired column as it is stored', async () => {
        const store = createStore(withPrinting(storedPrinting))
        const shown = active(store)?.layout.states.printing ?? []
        expect(shown[2]).toEqual({ mode: 'tabs', blocks: ['heat', 'spool', 'camera'] })

        const edited = [shown[0], { mode: 'split' as const, blocks: ['events'] }, shown[2]]
        expect(
            await store.dispatch('gui/saveHomeEdit', {
                layoutId: home(store).activeId,
                edit: { kind: 'replace', state: 'printing', index: 1, from: 'macros', to: 'events' },
            })
        ).toBe('saved')

        const written = storedStates(store).printing
        expect(written[1]).toEqual({ mode: 'split', blocks: ['events'] })
        // The column the user did not touch is written back exactly as it was stored, and not as it reads
        expect(written[2]).toEqual(storedPrinting[2])
        expect(active(store)?.layout.states.printing).toEqual(edited)
    })

    it('keeps a stored column past the screen as it is stored when the state is edited', async () => {
        const extra = { mode: 'split', blocks: ['console'] }
        const store = createStore(withPrinting([...storedPrinting, extra]))
        expect(
            await store.dispatch('gui/saveHomeEdit', {
                layoutId: home(store).activeId,
                edit: { kind: 'replace', state: 'printing', index: 1, from: 'macros', to: 'events' },
            })
        ).toBe('saved')

        const written = storedStates(store).printing
        expect(written).toHaveLength(4)
        expect(written[3]).toEqual(extra)
    })

    it('writes the edited arrangement whole when the stored columns would not read back as it', async () => {
        // Start is in the first column, and the third column also lists it, so the third column reads as heat alone. Taking
        // start out of the first column would let the third column read as heat and start, which is not what was shown.
        const store = createStore((state) => {
            state.shellHome = {
                active: 'default',
                showMenu: true,
                items: {
                    default: {
                        name: '',
                        order: 0,
                        layout: {
                            states: {
                                idle: [
                                    { mode: 'split', blocks: ['start', 'camera'] },
                                    { mode: 'split', blocks: ['ready'] },
                                    { mode: 'split', blocks: ['heat', 'start'] },
                                ],
                            },
                        },
                    },
                },
            } as unknown as GuiState['shellHome']
        })
        const shown = active(store)?.layout.states.idle ?? []
        expect(shown[2]).toEqual({ mode: 'split', blocks: ['heat'] })

        const edited = [{ mode: 'split' as const, blocks: ['last', 'camera'] }, shown[1], shown[2]]
        expect(
            await store.dispatch('gui/saveHomeEdit', {
                layoutId: home(store).activeId,
                edit: { kind: 'replace', state: 'idle', index: 0, from: 'start', to: 'last' },
            })
        ).toBe('saved')

        expect(storedStates(store).idle).toEqual(edited)
        expect(active(store)?.layout.states.idle).toEqual(edited)
    })
})

describe('the Home layout menu setting', () => {
    it('is shown as hidden only after the server acknowledges the write', async () => {
        const store = createStore()

        const saved = await store.dispatch('gui/setHomeMenuVisible', false)

        expect(saved).toBe('saved')
        expect(store.state.gui.shellHome?.showMenu).toBe(false)
        expect(emit).toHaveBeenCalledWith(
            'server.database.post_item',
            expect.objectContaining({ key: 'shellHome.showMenu', value: false })
        )
    })

    it('keeps the menu as it was when the socket is closed, and writes nothing', async () => {
        const store = createStore()
        socket.closed = true

        const result = await store.dispatch('gui/setHomeMenuVisible', false)

        expect(result).toBe('unavailable')
        expect(store.state.gui.shellHome?.showMenu).toBe(true)
    })

    it('refuses a value that is not a boolean', async () => {
        const store = createStore()

        expect(await store.dispatch('gui/setHomeMenuVisible', 'no')).toBe('invalid')
        expect(emit).not.toHaveBeenCalled()
    })
})
