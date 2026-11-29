import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Vue from 'vue'
import Vuex from 'vuex'
import en from '../../../src/locales/en.json'
import ShellHomeLayoutsMixin from '@/components/mixins/shellHomeLayouts'

Vue.use(Vuex)

const toast = { info: vi.fn(), error: vi.fn(), success: vi.fn() }

// Looks the key up in the English strings and fills in its values, as the page does, so the tests read the real text.
const lookup = (key: string): string => {
    const found = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], en)

    return typeof found === 'string' ? found : key
}
const translate = (key: string, values: Record<string, unknown> = {}) => ({
    toString: () => lookup(key).replace(/\{(\w+)\}/g, (_match, name: string) => String(values[name] ?? `{${name}}`)),
})

const target = Vue.prototype as unknown as Record<string, unknown>

// Each stored layout has its own id, because a notice is said only once per session for each id, state and kind.
const shellHome = (active: string, items: Record<string, unknown>) => ({ active, showMenu: true, items })
const broken = { states: { idle: 'broken' } }
// Two columns stored: the third is filled in, so column 3 is the one that is adjusted.
const partial = {
    states: {
        idle: [
            { mode: 'split', blocks: ['start'] },
            { mode: 'split', blocks: ['ready'] },
        ],
    },
}
// The first column is a split of start and ready, which is too tall; it cannot be tabs either, so column 1 is adjusted.
const tallColumn = {
    states: {
        idle: [
            { mode: 'split', blocks: ['start', 'ready'] },
            { mode: 'split', blocks: ['camera'] },
            { mode: 'split', blocks: ['heat'] },
        ],
    },
}

const instanceWith = (home: unknown) => {
    const store = new Vuex.Store({ state: { gui: { shellHome: home } } })
    // The mixin is a Vue component: constructing it with the store gives it the same $store a mounted page has.
    const instance = new ShellHomeLayoutsMixin({ store } as never)

    return { instance, store }
}

// A device's localStorage, as far as the notices use it. Each test starts with an empty one.
const memoryStorage = () => {
    const data = new Map<string, string>()

    return {
        getItem: (key: string): string | null => data.get(key) ?? null,
        setItem: (key: string, value: string): void => {
            data.set(key, String(value))
        },
        removeItem: (key: string): void => {
            data.delete(key)
        },
        clear: (): void => data.clear(),
    }
}

beforeEach(() => {
    target.$toast = toast
    target.$t = translate
    toast.info.mockClear()
    vi.stubGlobal('localStorage', memoryStorage())
})

afterEach(() => {
    delete target.$toast
    delete target.$t
    vi.unstubAllGlobals()
})

describe('noticing a Home layout that was changed to be read', () => {
    it('says so once when a state of the active layout could not be used, with the text that names the state', () => {
        const { instance } = instanceWith(shellHome('reset-a', { 'reset-a': { name: 'A', order: 0, layout: broken } }))

        instance.noticeHomeResets()
        instance.noticeHomeResets()

        expect(toast.info).toHaveBeenCalledTimes(1)
        expect(toast.info).toHaveBeenCalledWith(
            'Idle: the saved arrangement could not be used, so the default is shown. Other screens were kept.'
        )
    })

    it('names the column that was adjusted, and the state', () => {
        const { instance } = instanceWith(
            shellHome('repaired-a', { 'repaired-a': { name: 'A', order: 0, layout: partial } })
        )

        instance.noticeHomeResets()

        expect(toast.info).toHaveBeenCalledTimes(1)
        expect(toast.info).toHaveBeenCalledWith(
            'Idle: column 3 was adjusted to what can be shown. Other screens were kept.'
        )
    })

    it('names the first column of a split that was too tall to be shown as tabs', () => {
        const { instance } = instanceWith(
            shellHome('tall-a', { 'tall-a': { name: 'A', order: 0, layout: tallColumn } })
        )

        instance.noticeHomeResets()

        expect(toast.info).toHaveBeenCalledWith(
            'Idle: column 1 was adjusted to what can be shown. Other screens were kept.'
        )
    })

    it('names every column that was adjusted when there are several', () => {
        const { instance } = instanceWith(shellHome('a', {}))

        expect(instance.homeRepairText({ state: 'finished', reset: false, columns: [1, 3] })).toBe(
            'Finished: columns 1, 3 were adjusted to what can be shown. Other screens were kept.'
        )
    })

    it('says a state was adjusted without naming a column when only its action row or an extra column was changed', () => {
        const { instance } = instanceWith(shellHome('a', {}))

        expect(instance.homeRepairText({ state: 'printing', reset: false, columns: [] })).toBe(
            'Printing: the saved arrangement was adjusted to what can be shown. Other screens were kept.'
        )
    })

    it('says so when a state was only partly repaired, with the repaired text and not the reset one', () => {
        const { instance } = instanceWith(
            shellHome('repaired-b', { 'repaired-b': { name: 'A', order: 0, layout: partial } })
        )

        instance.noticeHomeResets()

        expect(toast.info).toHaveBeenCalledTimes(1)
        expect(toast.info.mock.calls[0][0]).not.toContain('could not be used')
    })

    it('says a later reset of a state that was already adjusted, because the two notices are different', () => {
        const first = instanceWith(shellHome('kind-a', { 'kind-a': { name: 'A', order: 0, layout: partial } }))
        first.instance.noticeHomeResets()

        const second = instanceWith(shellHome('kind-a', { 'kind-a': { name: 'A', order: 0, layout: broken } }))
        second.instance.noticeHomeResets()

        expect(toast.info).toHaveBeenCalledTimes(2)
        expect(toast.info).toHaveBeenLastCalledWith(
            'Idle: the saved arrangement could not be used, so the default is shown. Other screens were kept.'
        )
    })

    it('says nothing on a fresh install, where nothing is stored', () => {
        const { instance } = instanceWith(undefined)

        instance.noticeHomeResets()

        expect(toast.info).not.toHaveBeenCalled()
    })

    it('says nothing for a state stored as null, which is not stored', () => {
        const { instance } = instanceWith(
            shellHome('null-a', {
                'null-a': { name: 'A', order: 0, layout: { states: { idle: null, printing: null } } },
            })
        )

        instance.noticeHomeResets()

        expect(toast.info).not.toHaveBeenCalled()
    })

    it('says nothing about a layout that is not the active one', () => {
        const { instance } = instanceWith(
            shellHome('quiet-a', {
                'quiet-a': { name: 'A', order: 0 },
                'quiet-b': { name: 'B', order: 1, layout: broken },
            })
        )

        instance.noticeHomeResets()

        expect(toast.info).not.toHaveBeenCalled()
    })

    it('says a layout that is an array was reset, once for each state', () => {
        const { instance } = instanceWith(shellHome('array-a', { 'array-a': { name: 'A', order: 0, layout: [] } }))

        instance.noticeHomeResets()

        expect(toast.info).toHaveBeenCalledTimes(4)
        expect(toast.info.mock.calls.map(([text]) => text)).toEqual([
            'Idle: the saved arrangement could not be used, so the default is shown. Other screens were kept.',
            'Printing: the saved arrangement could not be used, so the default is shown. Other screens were kept.',
            'Finished: the saved arrangement could not be used, so the default is shown. Other screens were kept.',
            'Error: the saved arrangement could not be used, so the default is shown. Other screens were kept.',
        ])
    })

    it('runs the check when the active layout changes, however it was switched', async () => {
        const broke = { states: { idle: 'broken' } }
        const items = {
            'switch-a': { name: 'A', order: 0 },
            'switch-b': { name: 'B', order: 1, layout: broke },
        }
        const { store } = instanceWith(shellHome('switch-a', items))
        expect(toast.info).not.toHaveBeenCalled()

        // The layout menu, the command palette and settings all end up changing the stored active id the same way.
        store.state.gui.shellHome = shellHome('switch-b', items)
        await Vue.nextTick()

        expect(toast.info).toHaveBeenCalledTimes(1)
        expect(toast.info).toHaveBeenCalledWith(
            'Idle: the saved arrangement could not be used, so the default is shown. Other screens were kept.'
        )
    })
})

describe('noticing a repair that arrives while Home is open', () => {
    it('says a repair that arrives after the page is mounted, with an edit, and not only on mount', async () => {
        const { store } = instanceWith(shellHome('late-a', { 'late-a': { name: 'A', order: 0 } }))
        expect(toast.info).not.toHaveBeenCalled()

        // A save from this session, or from another one, stores the repaired column's state while the page is open.
        store.state.gui.shellHome = shellHome('late-a', { 'late-a': { name: 'A', order: 0, layout: partial } })
        await Vue.nextTick()

        expect(toast.info).toHaveBeenCalledTimes(1)
        expect(toast.info).toHaveBeenCalledWith(
            'Idle: column 3 was adjusted to what can be shown. Other screens were kept.'
        )
    })

    it('says each column repair of the same state, because each column has its own notice', async () => {
        // Column 1 is too tall as a split and cannot be tabs, so it is adjusted first.
        const { instance, store } = instanceWith(
            shellHome('two-a', { 'two-a': { name: 'A', order: 0, layout: tallColumn } })
        )
        instance.noticeHomeResets()
        expect(toast.info).toHaveBeenLastCalledWith(
            'Idle: column 1 was adjusted to what can be shown. Other screens were kept.'
        )

        // Then column 2 is too tall as a split and too wide as tabs, so it is adjusted, and column 1 is not.
        const second = {
            states: {
                idle: [
                    { mode: 'split', blocks: ['camera'] },
                    { mode: 'split', blocks: ['start', 'ready'] },
                    { mode: 'split', blocks: ['heat'] },
                ],
            },
        }
        store.state.gui.shellHome = shellHome('two-a', { 'two-a': { name: 'A', order: 0, layout: second } })
        await Vue.nextTick()

        expect(toast.info).toHaveBeenCalledTimes(2)
        expect(toast.info).toHaveBeenLastCalledWith(
            'Idle: column 2 was adjusted to what can be shown. Other screens were kept.'
        )
    })

    it('says nothing again for a column that was already said, when the same repair is read again', async () => {
        const { store } = instanceWith(shellHome('again-a', { 'again-a': { name: 'A', order: 0, layout: tallColumn } }))
        await Vue.nextTick()
        store.state.gui.shellHome = shellHome('again-a', { 'again-a': { name: 'A', order: 0, layout: tallColumn } })
        await Vue.nextTick()

        expect(toast.info).toHaveBeenCalledTimes(1)
    })
})

describe('keeping the notices on the device', () => {
    const repaired = (id: string) => shellHome(id, { [id]: { name: 'A', order: 0, layout: partial } })
    const valid = (id: string) => shellHome(id, { [id]: { name: 'A', order: 0, layout: { states: {} } } })

    it('announces a repair once across two mounts, because the first mount saved it on the device', () => {
        const first = instanceWith(repaired('device-a'))
        first.instance.noticeHomeResets()
        const second = instanceWith(repaired('device-a'))
        second.instance.noticeHomeResets()

        expect(toast.info).toHaveBeenCalledTimes(1)
        const saved = JSON.parse(String(localStorage.getItem('mainsail.shellHome.notices'))) as string[]
        expect(saved).toEqual(['v1:device-a:idle:repaired:3'])
    })

    it('announces a repair again once its column has been edited back to read as it should and is then repaired again', () => {
        const first = instanceWith(repaired('again-d'))
        first.instance.noticeHomeResets()

        // The user edits the column, so the stored state reads as it should, and the notice is forgotten.
        const edited = instanceWith(valid('again-d'))
        edited.instance.noticeHomeResets()

        const later = instanceWith(repaired('again-d'))
        later.instance.noticeHomeResets()

        expect(toast.info).toHaveBeenCalledTimes(2)
    })

    it('still says a repair once per mount when storage throws, and the page keeps working', () => {
        vi.stubGlobal('localStorage', {
            getItem: () => {
                throw new Error('storage is blocked')
            },
            setItem: () => {
                throw new Error('storage is blocked')
            },
        })

        const first = instanceWith(repaired('blocked-a'))
        expect(() => first.instance.noticeHomeResets()).not.toThrow()
        first.instance.noticeHomeResets()
        expect(toast.info).toHaveBeenCalledTimes(1)

        const second = instanceWith(repaired('blocked-a'))
        expect(() => second.instance.noticeHomeResets()).not.toThrow()
        expect(toast.info).toHaveBeenCalledTimes(2)
    })

    it('names the block that was dropped, and the columns, when a drop was made to read the state', () => {
        const review = {
            states: {
                printing: [
                    { mode: 'split', blocks: ['camera', 'console'] },
                    { mode: 'split', blocks: ['heat', 'spool'] },
                    { mode: 'split', blocks: ['macros', 'events'] },
                ],
            },
        }
        const { instance } = instanceWith(shellHome('drop-d', { 'drop-d': { name: 'A', order: 0, layout: review } }))

        instance.noticeHomeResets()

        expect(toast.info).toHaveBeenCalledWith(
            'Printing: columns 2, 3 were adjusted, and What happened was left out to fit the screen. Other screens were kept.'
        )
    })
})
