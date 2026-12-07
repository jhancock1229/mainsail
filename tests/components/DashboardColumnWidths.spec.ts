import { describe, expect, it, vi } from 'vitest'
import DashboardColumnWidths from '@/components/dashboard/DashboardColumnWidths.vue'
import { componentOptions } from '../setup/mount'

type Methods = {
    nudge: (this: unknown, index: number, delta: number) => void
    onWidthsChanged: (this: unknown) => void
}

// The methods as the component compiles them, run against a stand-in for `this` that records the emitted changes.
const methods = componentOptions<Methods>(DashboardColumnWidths).methods

const strip = (widths: number[]) => {
    const emit = vi.fn()
    const self = { widths, pendingWidths: null as number[] | null, $emit: emit }

    return {
        self,
        emit,
        nudge: (delta: number) => methods.nudge.call(self, 0, delta),
        saved: (next: number[]) => {
            self.widths = next
            methods.onWidthsChanged.call(self)
        },
    }
}

describe('DashboardColumnWidths', () => {
    // Each edit is synced with the server before it is applied, so the widths prop has not changed yet when the second
    // key press comes. Both presses count.
    it('builds a second key press on the first while the first is not saved yet', () => {
        const widths = strip([10, 14])

        widths.nudge(1)
        widths.nudge(1)

        expect(widths.emit.mock.calls).toEqual([
            ['change', [11, 13]],
            ['change', [12, 12]],
        ])
    })

    it('builds on the saved widths again once they arrive', () => {
        const widths = strip([10, 14])

        widths.nudge(1)
        widths.saved([8, 16])
        widths.nudge(1)

        expect(widths.emit).toHaveBeenLastCalledWith('change', [9, 15])
    })
})
