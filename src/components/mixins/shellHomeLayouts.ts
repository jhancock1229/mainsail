import Component from 'vue-class-component'
import { Mixins, Watch } from 'vue-property-decorator'
import ShellMixin from '@/components/mixins/shell'
import type { LayoutCreateResult, LayoutSaveResult } from '@/store/gui/layoutSync'
import { uniqueLayoutName } from '@/plugins/layoutNames'
import { startShellHomeEdit } from '@/plugins/shellHomeEdit'
import {
    HomeArrangement,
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

// Each notice is said once per session, so a page that is opened again does not repeat it. The key is the layout, the
// state, the kind (a reset, or a repair) and the column: a repair does not hide a later reset, and a repair of one column
// does not hide a repair of another.
const noticedRepairs = new Set<string>()

// The keys of one change to a stored state, one for each column that was adjusted. A reset, or a repair that changed no
// column (the action row, or an extra column), has one key of its own.
const repairKeys = (repair: HomeLayoutRepair & { layoutId: string }): { key: string; column: number | null }[] => {
    const base = `${repair.layoutId}:${repair.state}`
    if (repair.reset) return [{ key: `${base}:reset`, column: null }]
    if (repair.columns.length === 0) return [{ key: `${base}:repaired`, column: null }]

    return repair.columns.map((column) => ({ key: `${base}:repaired:${column}`, column }))
}

@Component
export default class ShellHomeLayoutsMixin extends Mixins(ShellMixin) {
    get homeLayoutStore(): HomeLayouts {
        return resolveHomeLayouts(this.$store.state.gui.shellHome)
    }

    // The notice for one change to a stored state: the state, and the columns that were adjusted when there are any.
    homeRepairText(repair: HomeLayoutRepair): string {
        const state = this.$t(`Shell.Home.States.${repair.state}`).toString()
        if (repair.reset) return this.$t('Shell.Home.ArrangementReset', { state }).toString()
        if (repair.columns.length === 0) return this.$t('Shell.Home.ArrangementRepaired', { state }).toString()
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

        home.repairs
            .filter((repair) => repair.layoutId === home.activeId)
            .forEach((repair) => {
                const fresh = repairKeys(repair).filter(({ key }) => !noticedRepairs.has(key))
                if (fresh.length === 0) return
                fresh.forEach(({ key }) => noticedRepairs.add(key))

                const columns = fresh.flatMap(({ column }) => (column === null ? [] : [column]))
                this.$toast.info(this.homeRepairText({ state: repair.state, reset: repair.reset, columns }))
            })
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

    saveHomeArrangement(state: HomeLayoutState, columns: HomeArrangement | null): void {
        if (columns !== null) this.saveHomeChange('saveHomeArrangement', { state, columns })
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

        // The arrangements that were adjusted to be imported are said here, as the same notices as on read.
        result.repairs.forEach((repair) => this.$toast.info(this.homeRepairText(repair)))
        this.$toast.success(this.$t('Dashboard.Layouts.Imported', { name: result.name }).toString())
        return true
    }
}
