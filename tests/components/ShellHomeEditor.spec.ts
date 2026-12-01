import { describe, expect, it } from 'vitest'
import ShellHomeEditor from '@/components/shell/home/ShellHomeEditor.vue'
import { componentOptions } from '../setup/mount'
import { HomeArrangement, HomeColumn, defaultHomeArrangement, setColumnMode } from '@/plugins/shellHomeLayout'

type Method = (this: unknown, index: number) => { id: string; label: string }[]

// The method as the component compiles it, run against a stand-in for `this` with the idle arrangement being edited.
const modeTabs = componentOptions<{ modeTabs: Method }>(ShellHomeEditor).methods.modeTabs

const offeredModes = (columns: HomeArrangement, index: number): string[] =>
    modeTabs.call({ editState: 'idle', columns, $t: (key: string) => key }, index).map((tab) => tab.id)

const idleWithColumn3 = (column: HomeColumn): HomeArrangement => {
    const columns = defaultHomeArrangement('idle')
    columns[2] = column

    return columns
}

describe('the arrange options of a Home column in the editor', () => {
    it('does not offer tabs for a column whose tab strip is too wide, as the store refuses it', () => {
        const columns = idleWithColumn3({ mode: 'split', blocks: ['last', 'camera', 'spool'] })

        expect(setColumnMode('idle', columns, 2, 'tabs')).toBeNull()
        expect(offeredModes(columns, 2)).toEqual(['split'])
    })

    it('offers tabs when the strip fits, and keeps stacked', () => {
        const columns = idleWithColumn3({ mode: 'split', blocks: ['last', 'camera'] })

        expect(setColumnMode('idle', columns, 2, 'tabs')).not.toBeNull()
        expect(offeredModes(columns, 2)).toEqual(['tabs', 'split'])
    })

    it('keeps the mode the column is in, even when it is the only one the store accepts', () => {
        const columns = defaultHomeArrangement('idle')
        columns[1] = { mode: 'tabs', blocks: ['ready', 'macros'] }

        expect(setColumnMode('idle', columns, 1, 'split')).toBeNull()
        expect(offeredModes(columns, 1)).toEqual(['tabs'])
    })
})
