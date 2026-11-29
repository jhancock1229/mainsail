import { describe, expect, it, vi } from 'vitest'
import BaseMixin from '@/components/mixins/base'
import { layoutNotice } from '@/plugins/layoutRefusals'
import type { LayoutCreateResult, LayoutSaveResult } from '@/store/gui/layoutSync'

const UNAVAILABLE = { level: 'error', key: 'Dashboard.Layouts.Unavailable' }
const REFUSED = { level: 'error', key: 'Dashboard.Layouts.Refused' }
const INCONSISTENT = { level: 'error', key: 'Dashboard.Layouts.Inconsistent' }

describe('layoutNotice', () => {
    it('asks the user to reload when a change could be neither saved nor undone', () => {
        expect(layoutNotice('inconsistent')).toEqual(INCONSISTENT)
        expect(layoutNotice({ refused: 'inconsistent' })).toEqual(INCONSISTENT)
    })

    it('says nothing when the change was saved or a layout was created', () => {
        expect(layoutNotice('saved')).toBeNull()
        expect(layoutNotice({ id: 'calibration' })).toBeNull()
    })

    it('shows the message for each refusal', () => {
        expect(layoutNotice('stale')).toEqual({ level: 'info', key: 'Dashboard.Layouts.ChangedElsewhere' })
        expect(layoutNotice('unavailable')).toEqual(UNAVAILABLE)
        expect(layoutNotice('invalid')).toEqual(REFUSED)
        expect(layoutNotice({ refused: 'unavailable' })).toEqual(UNAVAILABLE)
        expect(layoutNotice({ refused: 'limit' })).toEqual({ level: 'error', key: 'Dashboard.Layouts.TooMany' })
        expect(layoutNotice({ refused: 'name' })).toEqual(REFUSED)
    })

    it('falls back to the refusal message for a result it does not know', () => {
        expect(layoutNotice('something-new' as LayoutSaveResult)).toEqual(REFUSED)
        expect(layoutNotice({ refused: 'something-new' } as unknown as LayoutCreateResult)).toEqual(REFUSED)
    })
})

describe('notifyLayoutResult', () => {
    // Calls the mixin method on an instance whose translation and toast are recorded, so the messages are visible.
    const notify = (result: LayoutSaveResult | LayoutCreateResult, max = 24) => {
        const toast = { info: vi.fn(), error: vi.fn() }
        const mixin = new BaseMixin()
        Object.defineProperty(mixin, '$t', {
            value: (key: string, values?: Record<string, unknown>) => ({ toString: () => `${key} max=${values?.max}` }),
        })
        Object.defineProperty(mixin, '$toast', { value: toast })
        mixin.notifyLayoutResult(result, max)

        return toast
    }

    it('shows nothing for a saved change', () => {
        const toast = notify('saved')

        expect(toast.info).not.toHaveBeenCalled()
        expect(toast.error).not.toHaveBeenCalled()
    })

    it('shows the stale reload as info and each failure as an error, with the layout limit', () => {
        const stale = notify('stale')
        expect(stale.info).toHaveBeenCalledWith('Dashboard.Layouts.ChangedElsewhere max=24')

        const unavailable = notify({ refused: 'unavailable' })
        expect(unavailable.error).toHaveBeenCalledWith('Dashboard.Layouts.Unavailable max=24')

        const limit = notify({ refused: 'limit' }, 24)
        expect(limit.error).toHaveBeenCalledWith('Dashboard.Layouts.TooMany max=24')
    })

    it('says that another device changed the layout only for a stale result, and that an earlier change of this device was queued for a queued one', () => {
        expect(layoutNotice('stale')).toEqual({ level: 'info', key: 'Dashboard.Layouts.ChangedElsewhere' })
        expect(layoutNotice({ refused: 'stale' })).toEqual({ level: 'info', key: 'Dashboard.Layouts.ChangedElsewhere' })

        expect(layoutNotice('queued')).toEqual({ level: 'info', key: 'Shell.Home.QueuedBehindSelf' })
        expect(layoutNotice('queued')?.key).not.toBe('Dashboard.Layouts.ChangedElsewhere')
    })
})
