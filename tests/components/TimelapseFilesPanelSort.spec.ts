import { describe, expect, it, vi } from 'vitest'
import TimelapseFilesPanel from '@/components/panels/Timelapse/TimelapseFilesPanel.vue'
import { componentOptions } from '../setup/mount'

type Accessor = { get: (this: unknown) => unknown; set: (this: unknown, value: unknown) => void }

const computed = componentOptions(TimelapseFilesPanel).computed as Record<'sortBy' | 'sortDesc', Accessor>

// The accessors as the component compiles them, run against a stand-in for `this` that holds only the GUI view settings.
const panel = (view: Record<string, unknown>) => {
    const dispatch = vi.fn()
    return { self: { $store: { state: { gui: { view } }, dispatch } }, dispatch }
}

describe('timelapse files sort setting', () => {
    it('reads the sort from the timelapse settings, not from the G-code files settings', () => {
        const { self } = panel({
            gcodefiles: { sortBy: 'size', sortDesc: false },
            timelapse: { sortBy: 'filename', sortDesc: true },
        })

        expect(computed.sortBy.get.call(self)).toBe('filename')
        expect(computed.sortDesc.get.call(self)).toBe(true)
    })

    it('falls back to the previous defaults when no timelapse sort is stored', () => {
        const { self } = panel({ gcodefiles: { sortBy: 'size', sortDesc: false } })

        expect(computed.sortBy.get.call(self)).toBe('modified')
        expect(computed.sortDesc.get.call(self)).toBe(true)
    })

    it('saves under the same key it reads from', () => {
        const { self, dispatch } = panel({})

        computed.sortBy.set.call(self, 'size')
        computed.sortDesc.set.call(self, false)

        expect(dispatch).toHaveBeenCalledWith('gui/saveSetting', { name: 'view.timelapse.sortBy', value: 'size' })
        expect(dispatch).toHaveBeenCalledWith('gui/saveSetting', { name: 'view.timelapse.sortDesc', value: false })
    })
})
