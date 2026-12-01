import { describe, expect, it, vi } from 'vitest'
import TheCommandPalette from '@/components/TheCommandPalette.vue'
import { componentOptions } from '../setup/mount'
import type { LayoutSaveResult } from '@/store/gui/layoutSync'

type Method = (this: unknown, action: string, id: string, max: number) => Promise<void>

// The method as the component compiles it. The palette's watchers need a whole store to be constructed, so the method
// runs against a stand-in for `this` that records the store, router and notice calls.
const switchLayoutFromPalette = componentOptions<{ switchLayoutFromPalette: Method }>(TheCommandPalette).methods
    .switchLayoutFromPalette

const palette = (result: LayoutSaveResult, path = '/settings') => {
    const dispatch = vi.fn(async () => result)
    const push = vi.fn()
    const notifyLayoutResult = vi.fn()

    return {
        run: (id: string) =>
            switchLayoutFromPalette.call(
                { $store: { dispatch }, $route: { path }, $router: { push }, notifyLayoutResult },
                'gui/switchHomeLayout',
                id,
                24
            ),
        dispatch,
        push,
        notifyLayoutResult,
    }
}

describe('switching a Home layout from the command palette', () => {
    it('navigates to the home page only when the layout was switched', async () => {
        const { run, dispatch, push, notifyLayoutResult } = palette('saved')

        await run('calibration')

        expect(dispatch).toHaveBeenCalledWith('gui/switchHomeLayout', 'calibration')
        expect(notifyLayoutResult).toHaveBeenCalledWith('saved', 24)
        expect(push).toHaveBeenCalledWith('/')
    })

    it('stays on the page, and shows the refusal, when the switch was refused', async () => {
        const { run, push, notifyLayoutResult } = palette('invalid')

        await run('gone')

        expect(notifyLayoutResult).toHaveBeenCalledWith('invalid', 24)
        expect(push).not.toHaveBeenCalled()
    })

    it('does not navigate when the stored copy could not be read', async () => {
        const { run, push, notifyLayoutResult } = palette('unavailable')

        await run('calibration')

        expect(notifyLayoutResult).toHaveBeenCalledWith('unavailable', 24)
        expect(push).not.toHaveBeenCalled()
    })

    it('does not push the route again when the home page is already shown', async () => {
        const dispatch = vi.fn(async () => 'saved' as LayoutSaveResult)
        const push = vi.fn()
        await switchLayoutFromPalette.call(
            { $store: { dispatch }, $route: { path: '/' }, $router: { push }, notifyLayoutResult: vi.fn() },
            'gui/switchHomeLayout',
            'calibration',
            24
        )

        expect(push).not.toHaveBeenCalled()
    })
})
