import { Component, Watch, mixins } from 'vue-facing-decorator'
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

// Said notices are kept in localStorage, so each is shown once per device. A key ends in a fingerprint of what was
// stored, so a new breakage is said again. Bump the version when the wording changes.
const NOTICE_VERSION = 'v2'

// Per printer, because the layout ids ('default') are the same on every printer.
const noticeStorageKey = (printer: string): string => `mainsail.shellHome.notices:${printer}`

// Storage can be unavailable (private window, blocked site data).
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
        // pageNotices still prevents repeats on this page
    }
}

// Prevents repeats within a page when storage cannot be used.
const pageNotices = new WeakMap<object, Set<string>>()

// Fingerprints and block ids contain no colon, so the layout id is always the second part of a key.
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

const isLiveNoticeKey = (key: string, layoutIds: Set<string>): boolean => {
    const [version, layoutId] = key.split(':')

    return version === NOTICE_VERSION && layoutIds.has(layoutId)
}

// Removes the saved keys of this printer's deleted layouts and of earlier versions.
export const pruneSavedHomeNotices = (layoutIds: Set<string>, printer: string): void => {
    const saved = readSavedNotices(printer)
    const stale = [...saved].filter((key) => !isLiveNoticeKey(key, layoutIds))
    if (stale.length === 0) return

    stale.forEach((key) => saved.delete(key))
    writeSavedNotices(printer, saved)
}

// Keyed on the address, not the store: choosing another printer changes the address without a store reset.
let prunedPrinter: string | null = null

// The unscoped key of earlier versions, removed on the first prune.
const LEGACY_NOTICE_KEY = 'mainsail.shellHome.notices'

const removeLegacyNotices = (): void => {
    try {
        localStorage.removeItem(LEGACY_NOTICE_KEY)
    } catch {
        // only read here, so it does no harm while it stays
    }
}

// Call only once the stored layouts are read: pruning against the defaults would remove live keys.
export const pruneHomeNoticesOnce = (shellHome: unknown, printer: string): void => {
    if (!isRecord(shellHome) || printer === prunedPrinter) return
    prunedPrinter = printer

    removeLegacyNotices()
    pruneSavedHomeNotices(new Set(resolveHomeLayouts(shellHome).layouts.map((entry) => entry.id)), printer)
}

@Component
export default class ShellHomeLayoutsMixin extends mixins(ShellMixin) {
    get homeLayoutStore(): HomeLayouts {
        return resolveHomeLayouts(this.$store.state.gui.shellHome)
    }

    get noticePrinter(): string {
        return String(this.$store.getters['socket/getUrl'] ?? '')
    }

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

    // A state that was never stored is not reported.
    noticeHomeResets(): void {
        const home = this.homeLayoutStore
        const printer = this.noticePrinter
        const pending = home.repairs.filter((repair) => repair.layoutId === home.activeId)
        const current = new Set(pending.flatMap((repair) => repairKeys(repair).map(({ key }) => key)))
        const activePrefix = `${NOTICE_VERSION}:${home.activeId}:`

        const shown = pageNotices.get(this) ?? new Set<string>()
        pageNotices.set(this, shown)
        const saved = readSavedNotices(printer)

        // A column that reads clean again is forgotten, so a later repair of it is said again.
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

            const dropped =
                repair.dropped !== undefined && fresh.some(({ column }) => column === repair.dropped?.column)
                    ? repair.dropped
                    : undefined
            const columns = fresh.flatMap(({ column }) => (column === null ? [] : [column]))
            this.$toast.info(this.homeRepairText({ state: repair.state, reset: repair.reset, columns, dropped }))
        })

        if (changed) writeSavedNotices(printer, saved)
    }

    // not only when the active layout changes: an edit, an import or another device can bring a repair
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

    // The store refuses the edit as stale when another layout is active by the time it is applied.
    activeHomeEdit<T>(edit: T): HomeLayoutEdit<T> {
        return { layoutId: this.homeLayoutStore.activeId, edit }
    }

    // The store applies the intent to the layout as it is then, so earlier unacknowledged edits are kept.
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

        result.repairs.forEach((repair) => this.$toast.info(this.homeRepairText(repair)))
        this.$toast.success(this.$t('Dashboard.Layouts.Imported', { name: result.name }).toString())
        return true
    }
}
