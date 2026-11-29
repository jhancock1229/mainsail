import type { LayoutCreateResult, LayoutSaveResult } from '@/store/gui/layoutSync'

export interface LayoutNotice {
    level: 'info' | 'error'
    key: string
}

// Home and dashboard layouts share these messages, so both live under Dashboard.Layouts. The one for a change this device
// queued earlier lives under Shell.Home, since only a Home edit can be refused for it.
export const layoutNotice = (result: LayoutSaveResult | LayoutCreateResult): LayoutNotice | null => {
    if (typeof result === 'object') {
        if (!('refused' in result)) return null
        if (result.refused === 'limit') return { level: 'error', key: 'Dashboard.Layouts.TooMany' }
        if (result.refused === 'unavailable') return { level: 'error', key: 'Dashboard.Layouts.Unavailable' }
        if (result.refused === 'inconsistent') return { level: 'error', key: 'Dashboard.Layouts.Inconsistent' }
        if (result.refused === 'unknown') return { level: 'error', key: 'Dashboard.Layouts.Unknown' }
        if (result.refused === 'stale') return { level: 'info', key: 'Dashboard.Layouts.ChangedElsewhere' }

        return { level: 'error', key: 'Dashboard.Layouts.Refused' }
    }

    if (result === 'saved') return null
    if (result === 'stale') return { level: 'info', key: 'Dashboard.Layouts.ChangedElsewhere' }
    if (result === 'queued') return { level: 'info', key: 'Shell.Home.QueuedBehindSelf' }
    if (result === 'unavailable') return { level: 'error', key: 'Dashboard.Layouts.Unavailable' }
    if (result === 'inconsistent') return { level: 'error', key: 'Dashboard.Layouts.Inconsistent' }
    if (result === 'unknown') return { level: 'error', key: 'Dashboard.Layouts.Unknown' }

    return { level: 'error', key: 'Dashboard.Layouts.Refused' }
}
