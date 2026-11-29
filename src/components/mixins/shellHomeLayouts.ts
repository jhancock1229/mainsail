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

// Each reset is said once per session, so a page that is opened again does not repeat the same notice.
const noticedResets = new Set<string>()

@Component
export default class ShellHomeLayoutsMixin extends Mixins(ShellMixin) {
    get homeLayoutStore(): HomeLayouts {
        return resolveHomeLayouts(this.$store.state.gui.shellHome)
    }

    // Tells the user when the active layout was changed to be read: a screen that shows the default because nothing
    // usable was stored, or one whose stored value was adjusted. A state that was never stored is not reported.
    noticeHomeResets(): void {
        const home = this.homeLayoutStore

        home.repairs
            .filter((repair) => repair.layoutId === home.activeId)
            .forEach((repair) => {
                const key = `${repair.layoutId}:${repair.state}`
                if (noticedResets.has(key)) return
                noticedResets.add(key)

                const state = this.$t(`Shell.Home.States.${repair.state}`).toString()
                const message = repair.reset ? 'Shell.Home.ArrangementReset' : 'Shell.Home.ArrangementRepaired'
                this.$toast.info(this.$t(message, { state }).toString())
            })
    }

    // Runs whenever the active Home layout changes, from the menu, the command palette or settings, not only on mount.
    @Watch('homeLayoutStore.activeId')
    onHomeLayoutChanged(): void {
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

        this.$toast.success(this.$t('Dashboard.Layouts.Imported', { name: result.name }).toString())
        return true
    }
}
