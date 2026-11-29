import Component from 'vue-class-component'
import { Mixins, Watch } from 'vue-property-decorator'
import ShellMixin from '@/components/mixins/shell'
import type { LayoutCreateResult, LayoutSaveResult } from '@/store/gui/layoutSync'
import type { HomeEditIntent, HomeLayoutEdit } from '@/store/gui/shellHomeActions'
import { isRecord } from '@/plugins/helpers'
import { uniqueLayoutName } from '@/plugins/layoutNames'
import { startShellHomeEdit } from '@/plugins/shellHomeEdit'
import {
    HomeBlockId,
    HomeLayout,
    HomeLayoutEntry,
    HomeLayoutRepair,
    HomeLayoutState,
    HomeLayouts,
    MAX_HOME_LAYOUTS,
    WhileActionId,
    homeLayoutFilename,
    homeLayoutStateFor,
    parseHomeLayoutImport,
    resolveHomeLayouts,
    serializeHomeLayout,
} from '@/plugins/shellHomeLayout'

export interface HomeLayoutListItem {
    id: string
    name: string
    active: boolean
}

const whileActionLabels: Record<WhileActionId, string> = {
    nudge: 'Shell.Print.Nudge',
    speed: 'Shell.Print.SpeedAndFlow',
    filament: 'Shell.Print.ChangeFilament',
    queue: 'Shell.Print.QueueNext',
    temperatures: 'Shell.Home.Actions.temperatures',
    macros: 'Shell.Home.Actions.macros',
    limits: 'Shell.Home.Actions.limits',
    console: 'Shell.Home.Actions.console',
}

// A notice is said once per device, not once per page load: the keys that were said are kept in localStorage, so a repair
// that was announced is not announced again until the user edits that column. A key is one change for one layout, state
// and kind (a reset, a repair of the action row, or a repair of one column), with a version prefix, and it includes a
// fingerprint of what was stored. So a column that is broken in a new way, a repair with a block dropped, or the same
// column broken again after it was read clean is said again. A repair does not hide a later reset, a repair of the action
// row does not hide a repair of a column, and a repair of one column does not hide a repair of another. The version is
// bumped when what a notice says changes (for example, a new block catalogue), so every device says it again once.
const NOTICE_VERSION = 'v2'

// The notices of each printer are kept under its own key: the layout ids are the same on every printer (the default layout
// is 'default' on all of them), so one shared list would let a printer's layouts remove the notices of another printer's. The
// printer is named by its address (socket/getUrl), the one identifier the store has for it.
const noticeStorageKey = (printer: string): string => `mainsail.shellHome.notices:${printer}`

// The keys said on this device for one printer. Storage can be unavailable (a private window, blocked site data), so every
// access is guarded, and an empty set is read when it cannot be read.
const readSavedNotices = (printer: string): Set<string> => {
    try {
        const parsed: unknown = JSON.parse(localStorage.getItem(noticeStorageKey(printer)) ?? '[]')

        return new Set(Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === 'string') : [])
    } catch {
        return new Set()
    }
}

const writeSavedNotices = (printer: string, keys: Set<string>): void => {
    try {
        localStorage.setItem(noticeStorageKey(printer), JSON.stringify([...keys]))
    } catch {
        // Not saved: the notices of this page are still kept for this page, in pageNotices, so none repeats on this page.
    }
}

// The keys said on each mounted page. It is the record of what was said when storage cannot be used, and it stops a
// notice from repeating within the page either way.
const pageNotices = new WeakMap<object, Set<string>>()

// The keys of one change to a stored state: one for each column that was adjusted, or one for a reset, or one for the action
// row. Each key carries a fingerprint of what was stored, and a column that had a block dropped to read it also carries
// the dropped block. Fingerprints and block ids contain no colon, so the layout id is the second part of a key.
const repairKeys = (repair: HomeLayoutRepair & { layoutId: string }): { key: string; column: number | null }[] => {
    const base = `${NOTICE_VERSION}:${repair.layoutId}:${repair.state}`
    if (repair.reset) return [{ key: `${base}:reset:${repair.fingerprint ?? ''}`, column: null }]
    if (repair.actions === true) return [{ key: `${base}:actions:${repair.fingerprint ?? ''}`, column: null }]

    return repair.columns.map((column) => {
        const dropped = repair.dropped?.column === column ? `:dropped:${repair.dropped.id}` : ''
        const fingerprint = repair.fingerprints?.[column] ?? ''

        return { key: `${base}:repaired:${column}:${fingerprint}${dropped}`, column }
    })
}

// A key that can still be said: one of the current version, for a layout that exists. Any other key is removed.
const isLiveNoticeKey = (key: string, layoutIds: Set<string>): boolean => {
    const [version, layoutId] = key.split(':')

    return version === NOTICE_VERSION && layoutIds.has(layoutId)
}

// Removes the saved notice keys of one printer that can no longer match a notice: those of a layout that was deleted, and
// those of an earlier version. The layout ids are those of that printer, so only its keys are pruned. Storage that cannot be
// read or written is left as it is.
export const pruneSavedHomeNotices = (layoutIds: Set<string>, printer: string): void => {
    const saved = readSavedNotices(printer)
    const stale = [...saved].filter((key) => !isLiveNoticeKey(key, layoutIds))
    if (stale.length === 0) return

    stale.forEach((key) => saved.delete(key))
    writeSavedNotices(printer, saved)
}

// The address of the printer whose notices were pruned last. The prune is keyed on the address and not on the layout store:
// the printer dialog changes the address without a reset, so the store object can be the same for two printers.
let prunedPrinter: string | null = null

// The notices before they were kept per printer, shared by every printer. Removed when the first prune runs. Because the keys
// of each printer start empty, the first load after the upgrade says the current repairs of each printer once more.
const LEGACY_NOTICE_KEY = 'mainsail.shellHome.notices'

const removeLegacyNotices = (): void => {
    try {
        localStorage.removeItem(LEGACY_NOTICE_KEY)
    } catch {
        // Not removed: the key is only read here, so it does no harm while it stays.
    }
}

// Runs for each printer address, from the App once the layout store has been read. The layouts must be the stored ones:
// before that, the store holds only the defaults, and a prune against them would remove the keys of layouts that exist.
export const pruneHomeNoticesOnce = (shellHome: unknown, printer: string): void => {
    if (!isRecord(shellHome) || printer === prunedPrinter) return
    prunedPrinter = printer

    removeLegacyNotices()
    pruneSavedHomeNotices(new Set(resolveHomeLayouts(shellHome).layouts.map((entry) => entry.id)), printer)
}

@Component
export default class ShellHomeLayoutsMixin extends Mixins(ShellMixin) {
    get homeLayoutStore(): HomeLayouts {
        return resolveHomeLayouts(this.$store.state.gui.shellHome)
    }

    // The address of the printer the page shows: its notices are kept apart from those of the other printers.
    get noticePrinter(): string {
        return String(this.$store.getters['socket/getUrl'] ?? '')
    }

    // The notice for one change to a stored state: the state, the columns that were adjusted when there are any, and the
    // block that was dropped to make room when one was.
    homeRepairText(repair: HomeLayoutRepair): string {
        const state = this.$t(`Shell.Home.States.${repair.state}`).toString()
        if (repair.reset) return this.$t('Shell.Home.ArrangementReset', { state }).toString()
        if (repair.columns.length === 0) return this.$t('Shell.Home.ArrangementRepaired', { state }).toString()
        if (repair.dropped !== undefined) {
            const block = this.homeBlockLabel(repair.dropped.id)
            if (repair.columns.length === 1) {
                return this.$t('Shell.Home.ArrangementDroppedColumn', {
                    state,
                    columns: repair.columns[0],
                    block,
                }).toString()
            }

            return this.$t('Shell.Home.ArrangementDroppedColumns', {
                state,
                columns: repair.columns.join(', '),
                block,
            }).toString()
        }
        if (repair.columns.length === 1) {
            return this.$t('Shell.Home.ArrangementRepairedColumn', { state, columns: repair.columns[0] }).toString()
        }

        return this.$t('Shell.Home.ArrangementRepairedColumns', {
            state,
            columns: repair.columns.join(', '),
        }).toString()
    }

    // Tells the user when the active layout was changed to be read: a screen that shows the default because nothing
    // usable was stored, or one whose stored value was adjusted. A state that was never stored is not reported.
    noticeHomeResets(): void {
        const home = this.homeLayoutStore
        const printer = this.noticePrinter
        const pending = home.repairs.filter((repair) => repair.layoutId === home.activeId)
        const current = new Set(pending.flatMap((repair) => repairKeys(repair).map(({ key }) => key)))
        const activePrefix = `${NOTICE_VERSION}:${home.activeId}:`

        const shown = pageNotices.get(this) ?? new Set<string>()
        pageNotices.set(this, shown)
        const saved = readSavedNotices(printer)

        // A column that reads as it should again is forgotten, here and on the device. An edit is what makes it read
        // so, and a later repair of that column is then said again.
        const forgotten = [...saved, ...shown].filter((key) => key.startsWith(activePrefix) && !current.has(key))
        forgotten.forEach((key) => {
            saved.delete(key)
            shown.delete(key)
        })
        let changed = forgotten.length > 0

        pending.forEach((repair) => {
            const fresh = repairKeys(repair).filter(({ key }) => !shown.has(key) && !saved.has(key))
            if (fresh.length === 0) return
            fresh.forEach(({ key }) => {
                shown.add(key)
                saved.add(key)
            })
            changed = true

            // The block is named when the column it was dropped from is one of the notices said now.
            const dropped =
                repair.dropped !== undefined && fresh.some(({ column }) => column === repair.dropped?.column)
                    ? repair.dropped
                    : undefined
            const columns = fresh.flatMap(({ column }) => (column === null ? [] : [column]))
            this.$toast.info(this.homeRepairText({ state: repair.state, reset: repair.reset, columns, dropped }))
        })

        if (changed) writeSavedNotices(printer, saved)
    }

    // Runs on every change to the Home layouts, not only when the active layout changes: a repair can arrive with an edit,
    // an import or a change made elsewhere, and it is said then too.
    @Watch('homeLayoutStore')
    onHomeLayoutsChanged(): void {
        this.noticeHomeResets()
    }

    get activeHomeEntry(): HomeLayoutEntry {
        const home = this.homeLayoutStore

        return home.layouts.find((entry) => entry.id === home.activeId) ?? home.layouts[0]
    }

    get activeHomeLayout(): HomeLayout {
        return this.activeHomeEntry.layout
    }

    get homeLayouts(): HomeLayoutListItem[] {
        return this.homeLayoutStore.layouts.map((entry) => ({
            id: entry.id,
            name: this.homeLayoutName(entry),
            active: entry.id === this.homeLayoutStore.activeId,
        }))
    }

    get activeHomeLayoutName(): string {
        return this.homeLayoutName(this.activeHomeEntry)
    }

    get canAddHomeLayout(): boolean {
        return this.homeLayouts.length < MAX_HOME_LAYOUTS
    }

    get currentHomeLayoutState(): HomeLayoutState {
        return homeLayoutStateFor(this.shellHomeState)
    }

    get showHomeLayoutMenu(): boolean {
        return this.$store.state.gui.shellHome?.showMenu ?? true
    }

    homeLayoutName(entry: HomeLayoutEntry): string {
        return entry.name || this.$t('Shell.Home.DefaultName').toString()
    }

    homeBlockLabel(id: HomeBlockId): string {
        return this.$t(`Shell.Home.Blocks.${id}`).toString()
    }

    whileActionLabel(id: WhileActionId): string {
        return this.$t(whileActionLabels[id]).toString()
    }

    async saveHomeChange(action: string, payload: unknown): Promise<void> {
        const result: LayoutSaveResult = await this.$store.dispatch(`gui/${action}`, payload)
        this.notifyLayoutResult(result, MAX_HOME_LAYOUTS)
    }

    // The layout an edit is made on is the active one when the user makes it. The store writes the edit to that layout only,
    // and refuses it as stale when another layout is active by the time the edit is applied.
    activeHomeEdit<T>(edit: T): HomeLayoutEdit<T> {
        return { layoutId: this.homeLayoutStore.activeId, edit }
    }

    // The editor names the change. The store works out the arrangement from the layout as it is when the change is applied,
    // so changes made before an earlier one is acknowledged are not lost.
    saveHomeEdit(intent: HomeEditIntent): void {
        this.saveHomeChange('saveHomeEdit', this.activeHomeEdit(intent))
    }

    async renameHomeLayout(payload: { id: string; name: string }): Promise<void> {
        const otherNames = this.homeLayouts.filter((layout) => layout.id !== payload.id).map((layout) => layout.name)

        const result: LayoutSaveResult = await this.$store.dispatch('gui/renameHomeLayout', {
            id: payload.id,
            name: uniqueLayoutName(payload.name, otherNames),
        })
        this.notifyLayoutResult(result, MAX_HOME_LAYOUTS)
    }

    async switchHomeLayout(id: string): Promise<void> {
        const result: LayoutSaveResult = await this.$store.dispatch('gui/switchHomeLayout', id)
        this.notifyLayoutResult(result, MAX_HOME_LAYOUTS)
    }

    async setHomeMenuVisible(visible: boolean): Promise<void> {
        const result: LayoutSaveResult = await this.$store.dispatch('gui/setHomeMenuVisible', visible)
        this.notifyLayoutResult(result, MAX_HOME_LAYOUTS)
    }

    async deleteHomeLayout(id: string): Promise<void> {
        const result: LayoutSaveResult = await this.$store.dispatch('gui/deleteHomeLayout', id)
        this.notifyLayoutResult(result, MAX_HOME_LAYOUTS)
    }

    async createHomeLayout(payload: {
        name: string
        layout?: HomeLayout
        sourceId?: string
        activate?: boolean
    }): Promise<LayoutCreateResult> {
        const name = uniqueLayoutName(
            payload.name,
            this.homeLayouts.map((layout) => layout.name)
        )

        const result: LayoutCreateResult = await this.$store.dispatch('gui/createHomeLayout', { ...payload, name })
        this.notifyLayoutResult(result, MAX_HOME_LAYOUTS)

        return result
    }

    editHome(): void {
        startShellHomeEdit(this.currentHomeLayoutState)
        this.goTo('home')
    }

    exportHomeLayout(id: string): void {
        const entry = this.homeLayoutStore.layouts.find((layout) => layout.id === id)
        if (entry === undefined) return

        const name = this.homeLayoutName(entry)
        const blob = new Blob([serializeHomeLayout(name, entry.layout)], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = homeLayoutFilename(name)
        link.click()
        URL.revokeObjectURL(url)
    }

    async importHomeLayout(file: File): Promise<boolean> {
        const result = parseHomeLayoutImport(await file.text())
        if (!result.ok) {
            const reason = this.$t(`Shell.Home.ImportErrors.${result.error}`, { detail: result.detail })
            this.$toast.error(this.$t('Dashboard.Layouts.ImportFailed', { reason }).toString())
            return false
        }

        const created = await this.createHomeLayout({ name: result.name, layout: result.layout })
        if ('refused' in created) return false

        // The arrangements that were adjusted to be imported are said here, as the same notices as on read.
        result.repairs.forEach((repair) => this.$toast.info(this.homeRepairText(repair)))
        this.$toast.success(this.$t('Dashboard.Layouts.Imported', { name: result.name }).toString())
        return true
    }
}
