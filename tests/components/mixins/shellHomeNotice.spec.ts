import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Vue from 'vue'
import Vuex from 'vuex'
import ShellHomeLayoutsMixin from '@/components/mixins/shellHomeLayouts'

Vue.use(Vuex)

const toast = { info: vi.fn(), error: vi.fn(), success: vi.fn() }
const translate = (key: string, values?: Record<string, unknown>) => ({
    toString: () => (values ? `${key}|${values.state}` : key),
})

const target = Vue.prototype as unknown as Record<string, unknown>

// Each stored layout is a separate id, because a reset is said only once per session for each id and state.
const shellHome = (active: string, items: Record<string, unknown>) => ({ active, showMenu: true, items })
const broken = { states: { idle: 'broken' } }
const partial = {
    states: {
        idle: [
            { mode: 'split', blocks: ['start'] },
            { mode: 'split', blocks: ['ready'] },
        ],
    },
}

const instanceWith = (home: unknown) => {
    const store = new Vuex.Store({ state: { gui: { shellHome: home } } })
    // The mixin is a Vue component: constructing it with the store gives it the same $store a mounted page has.
    const instance = new ShellHomeLayoutsMixin({ store } as never)

    return { instance, store }
}

beforeEach(() => {
    target.$toast = toast
    target.$t = translate
    toast.info.mockClear()
})

afterEach(() => {
    delete target.$toast
    delete target.$t
})

describe('noticing a Home layout that was changed to be read', () => {
    it('says so once when a state of the active layout could not be used', () => {
        const { instance } = instanceWith(shellHome('reset-a', { 'reset-a': { name: 'A', order: 0, layout: broken } }))

        instance.noticeHomeResets()
        instance.noticeHomeResets()

        expect(toast.info).toHaveBeenCalledTimes(1)
        expect(toast.info).toHaveBeenCalledWith('Shell.Home.ArrangementReset|Shell.Home.States.idle')
    })

    it('says so when a state was only partly repaired, with the repaired text and not the reset one', () => {
        const { instance } = instanceWith(
            shellHome('repaired-a', { 'repaired-a': { name: 'A', order: 0, layout: partial } })
        )

        instance.noticeHomeResets()

        expect(toast.info).toHaveBeenCalledTimes(1)
        expect(toast.info).toHaveBeenCalledWith('Shell.Home.ArrangementRepaired|Shell.Home.States.idle')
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

    it('runs the check when the active layout changes, however it was switched', async () => {
        const items = {
            'switch-a': { name: 'A', order: 0 },
            'switch-b': { name: 'B', order: 1, layout: broken },
        }
        const { store } = instanceWith(shellHome('switch-a', items))
        expect(toast.info).not.toHaveBeenCalled()

        // The layout menu, the command palette and settings all end up changing the stored active id the same way.
        store.state.gui.shellHome = shellHome('switch-b', items)
        await Vue.nextTick()

        expect(toast.info).toHaveBeenCalledTimes(1)
        expect(toast.info).toHaveBeenCalledWith('Shell.Home.ArrangementReset|Shell.Home.States.idle')
    })
})
