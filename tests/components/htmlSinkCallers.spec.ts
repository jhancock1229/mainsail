// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toNative } from 'vue-facing-decorator'
import { componentOptions } from '../setup/mount'
import TheBedScrewsDialog from '@/components/dialogs/TheBedScrewsDialog.vue'
import ConfigFilesPanel from '@/components/panels/Machine/ConfigFilesPanel.vue'
import Entry from '@/components/panels/Machine/UpdatePanel/Entry.vue'
import NavigationMixin from '@/components/mixins/navigation'
import { klipperDocsTooltipDom } from '@/plugins/codemirror/KlipperDocsTooltip'
import { actions } from '@/store/server/actions'
import { toast } from '@/plugins/toast'

vi.mock('@/plugins/toast', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() } }))
vi.mock('@/plugins/router', () => ({ default: { currentRoute: { value: { path: '/files' } } } }))
vi.mock('@/plugins/i18n', () => ({
    default: { global: { t: (key: string, values: Record<string, string> = {}) => `${key} ${values.module ?? ''}` } },
}))

// Further HTML and URL sinks, each fed with a stored payload.

type Getter = (this: unknown) => unknown
const IMG = `<img src=x onerror="window.__xss='img'">`

const getter = (component: unknown, name: string): Getter => {
    const computed = componentOptions(component).computed[name] as Getter | { get: Getter }
    return typeof computed === 'function' ? computed : computed.get
}
const method = (component: unknown, name: string) =>
    componentOptions<Record<string, (...args: unknown[]) => unknown>>(component).methods[name]

const render = (html: unknown) => {
    const host = document.createElement('div')
    host.innerHTML = html as string
    return host
}

afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
})

describe('HTML sinks', () => {
    it('TheBedScrewsDialog keeps the <b> of its translation and drops anything else', () => {
        const $t = () => `Click on <b>ADJUSTED</b> ${IMG}`
        const host = render(getter(TheBedScrewsDialog, 'descriptionHtml').call({ $t }))
        expect(host.querySelector('b')?.textContent).toBe('ADJUSTED')
        expect(host.querySelector('img')).toBeNull()
    })

    it('the Klipper docs tooltip escapes the word from the config file', () => {
        const word = `stepper_x"><img src=x onerror=alert(1)>`
        const dom = klipperDocsTooltipDom(word, 'https://www.klipper3d.org/Config_Reference.html')
        const link = dom.querySelector('a')

        expect(dom.querySelector('img')).toBeNull()
        expect(link?.textContent).toBe(word)
        expect(link?.getAttribute('href')).toBe(
            `https://www.klipper3d.org/Config_Reference.html#${encodeURIComponent(word)}`
        )
        expect(link?.rel).toBe('noopener noreferrer')
    })

    it('ConfigFilesPanel opens an SVG file through the strict SVG profile', async () => {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" style="position:fixed;inset:0;z-index:99999" onload="alert(1)"><style>body{display:none}</style><image href="https://evil.example/x.png"/><circle r="1" fill="red"/></svg>`
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ text: () => Promise.resolve(svg) }))
        const vm = {
            contextMenu: { shown: false },
            apiUrl: '//printer.local',
            absolutePath: '/config',
            dialogImage: { show: false, item: { name: null, url: null, svg: null as string | null } },
        }

        method(ConfigFilesPanel, 'clickRow').call(vm, { filename: 'logo.svg', isDirectory: false })
        await vi.waitFor(() => expect(vm.dialogImage.show).toBe(true))

        const host = render(vm.dialogImage.item.svg)
        expect(host.querySelector('circle')?.getAttribute('fill')).toBe('red')
        expect(host.querySelectorAll('style, image, [onload]')).toHaveLength(0)
        expect(host.querySelector('svg')?.hasAttribute('style')).toBe(false)
    })
})

describe('toast callers', () => {
    // the toast escapes its text: a caller passes the message itself, never console HTML
    it('shows a Klipper error from the console as its plain message', async () => {
        const addEvent = actions.addEvent as unknown as (context: unknown, payload: unknown) => Promise<void>
        const context = { commit: vi.fn(), rootGetters: { 'gui/console/getConsolefilterRules': [] } }

        await addEvent(context, {
            message: "!! Extrude below minimum temp\n!! See the 'min_extrude_temp' option",
            type: 'response',
        })
        await addEvent(context, { message: '!! X<0 & Y>300', type: 'response' })

        expect(vi.mocked(toast.error).mock.calls).toEqual([
            ["Extrude below minimum temp\nSee the 'min_extrude_temp' option"],
            ['X<0 & Y>300'],
        ])
    })
})

describe('URL sinks', () => {
    it('the update entry links only an http(s) changelog_url', () => {
        const pythonChangelog = getter(Entry, 'pythonChangelog')
        const vm = (changelog_url: string) => ({
            repo: { channel: 'stable', changelog_url },
            webLinkRelease: 'https://github.com/a/b/releases/tag/v1',
        })

        expect(pythonChangelog.call(vm('https://example.org/changes'))).toBe('https://example.org/changes')
        expect(pythonChangelog.call(vm("javascript:window.__xss='changelog'"))).toBe(
            'https://github.com/a/b/releases/tag/v1'
        )
    })

    it('custom navigation links from .theme/navi.json keep http(s), mail, phone and relative links only', async () => {
        const links = [
            { title: 'Docs', href: 'https://docs.mainsail.xyz' },
            { title: 'Mail', href: 'mailto:a@b.c' },
            { title: 'Local', href: '/config' },
            { title: 'Evil', href: "javascript:window.__xss='navi'" },
            { title: 'Other host', href: '//evil.example' },
        ]
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: () => Promise.resolve(links) }))
        const vm = { customNaviLinks: [] as { href: string }[] }

        await method(toNative(NavigationMixin as never), 'sidebarNaviFileChanged').call(vm, '/navi.json')

        expect(vm.customNaviLinks.map((link) => link.href)).toEqual([
            'https://docs.mainsail.xyz',
            'mailto:a@b.c',
            '/config',
            '#',
            '#',
        ])
    })
})
