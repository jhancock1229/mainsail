// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { componentOptions } from '../setup/mount'
import HistoryListEntryJob from '@/components/panels/History/HistoryListEntryJob.vue'
import HistoryListPanelDetailMaintenance from '@/components/dialogs/HistoryListPanelDetailMaintenance.vue'
import HistoryListPanelDetailMaintenanceHistoryEntry from '@/components/dialogs/HistoryListPanelDetailMaintenanceHistoryEntry.vue'
import NotificationMenuEntry from '@/components/notifications/NotificationMenuEntry.vue'
import GitCommitsListDayCommit from '@/components/panels/Machine/UpdatePanel/GitCommitsListDayCommit.vue'
import TheUpdateDialog from '@/components/TheUpdateDialog.vue'
import ExcludeObjectDialogMap from '@/components/panels/Status/ExcludeObjectDialogMap.vue'
import WebcamMixin from '@/components/mixins/webcam'
import BaseMixin from '@/components/mixins/base'
import { toNative } from 'vue-facing-decorator'

// Every component that renders server-provided strings as HTML, fed with stored XSS payloads. jsdom runs no script
// from markup set with innerHTML, so these tests check the structure: the rendered result must keep the text and carry
// nothing active. cypress/demo/sanitise-html.cy.ts checks in a real browser that the payloads do not run.

type Getter = (this: unknown) => unknown

const IMG = `<img src=x onerror="window.__xss='img'">`
const SCRIPT = `<script>window.__xss='script'</script>`
const SVG = `<svg onload="window.__xss='svg'"></svg>`
const HREF = `<a href="javascript:window.__xss='href'">link</a>`
const NOTE = `Changed the <b>nozzle</b>\n${IMG}${SCRIPT}${SVG}${HREF} https://docs.mainsail.xyz/`

const getter = (component: unknown, name: string): Getter => {
    const computed = componentOptions(component).computed[name] as Getter | { get: Getter }
    return typeof computed === 'function' ? computed : computed.get
}
const method = (component: unknown, name: string) =>
    componentOptions<Record<string, (...args: unknown[]) => unknown>>(component).methods[name]

function render(html: unknown): HTMLElement {
    expect(typeof html).toBe('string')
    const host = document.createElement('div')
    host.innerHTML = html as string
    document.body.append(host)
    return host
}

const expectInert = (host: HTMLElement) => {
    expect(host.querySelectorAll('img, script, svg, [onerror], [onload], [onclick]')).toHaveLength(0)
    for (const link of Array.from(host.querySelectorAll('a'))) {
        const href = link.getAttribute('href')
        if (href !== null) expect(href).toMatch(/^https?:\/\//)
        if (link.target === '_blank') expect(link.rel).toBe('noopener noreferrer')
    }
}

afterEach(() => {
    document.body.innerHTML = ''
})

describe('history list', () => {
    it('shows a job note as plain text with line breaks and links, payloads included as text', () => {
        const host = render(getter(HistoryListEntryJob, 'noteHtml').call({ item: { note: NOTE } }))

        expectInert(host)
        expect(host.querySelector('br')).not.toBeNull()
        expect(host.textContent).toBe(NOTE.replace('\n', ''))
        expect(host.querySelector('a')?.getAttribute('href')).toBe('https://docs.mainsail.xyz/')
        expect(getter(HistoryListEntryJob, 'noteHtml').call({ item: {} })).toBe('')
    })

    it('keeps text with angle brackets in a note', () => {
        for (const note of ['contact <me@example.org> about it', 'Vec<int> x; if (a<b) y']) {
            expect(render(getter(HistoryListEntryJob, 'noteHtml').call({ item: { note } })).textContent).toBe(note)
            expect(render(getter(HistoryListPanelDetailMaintenance, 'note').call({ item: { note } })).textContent).toBe(
                note
            )
        }
    })

    it('shows job and slicer metadata as text', () => {
        const outputValue = method(HistoryListEntryJob, 'outputValue')
        const outputHtml = method(HistoryListEntryJob, 'outputHtml')
        const vm = { outputValue }
        const item = {
            filename: `${IMG}.gcode`,
            metadata: { slicer: `${IMG}Slicer`, slicer_version: SCRIPT, filament_type: SVG },
        }

        const slicer = render(outputHtml.call(vm, { value: 'slicer' }, item))
        expectInert(slicer)
        expect(slicer.innerHTML).toContain('<br>')
        expect(slicer.textContent).toBe(`${IMG}Slicer${SCRIPT}`)

        const filament = render(outputHtml.call(vm, { value: 'filament_type' }, item))
        expectInert(filament)
        expect(filament.textContent).toBe(SVG)

        expect(outputHtml.call(vm, { value: 'missing' }, { metadata: {} })).toBe('--')
    })
})

describe('maintenance', () => {
    it('shows the maintenance note and the note of a performed maintenance as plain text', () => {
        const note = render(getter(HistoryListPanelDetailMaintenance, 'note').call({ item: { note: NOTE } }))
        expectInert(note)
        expect(note.textContent).toBe(NOTE.replace('\n', ''))

        const performed = render(
            getter(HistoryListPanelDetailMaintenanceHistoryEntry, 'note').call({ item: { perform_note: NOTE } })
        )
        expectInert(performed)
        expect(performed.textContent).toBe(NOTE.replace('\n', ''))
        expect(getter(HistoryListPanelDetailMaintenanceHistoryEntry, 'note').call({ item: {} })).toBe('')
    })
})

describe('notifications', () => {
    const entry = { description: NOTE, url: "javascript:window.__xss='url'" }

    it('keeps formatting and makes bare URLs clickable links that open in a new tab', () => {
        const host = render(getter(NotificationMenuEntry, 'formatedText').call({ entry, alertColor: 'info' }))

        expectInert(host)
        expect(host.querySelector('b')?.textContent).toBe('nozzle')
        const link = host.querySelector<HTMLAnchorElement>('a[href]')
        expect(link?.getAttribute('href')).toBe('https://docs.mainsail.xyz/')
        expect(link?.target).toBe('_blank')
        expect(link?.rel).toBe('noopener noreferrer')
        expect(link?.className).toBe('text-info')
    })

    it('drops a title link that is not http(s)', () => {
        const safeEntryUrl = getter(NotificationMenuEntry, 'safeEntryUrl')
        expect(safeEntryUrl.call({ entry })).toBeUndefined()
        expect(safeEntryUrl.call({ entry: { url: 'https://mainsail.xyz/news' } })).toBe('https://mainsail.xyz/news')
        expect(safeEntryUrl.call({ entry: {} })).toBeUndefined()
    })
})

describe('update manager', () => {
    it('shows a commit message as plain text with links', () => {
        const message = `fix: ${IMG}\n\nSee https://github.com/mainsail-crew/mainsail/pull/1`
        const host = render(getter(GitCommitsListDayCommit, 'messageHtml').call({ commit: { message } }))

        expectInert(host)
        expect(host.textContent).toBe(message)
        expect(host.querySelector('a')?.getAttribute('href')).toBe('https://github.com/mainsail-crew/mainsail/pull/1')
    })

    it('shows update messages as plain text', () => {
        const message = `Updating ${SCRIPT}${IMG}\nDone`
        const host = render(method(TheUpdateDialog, 'messageHtml').call({}, message))

        expectInert(host)
        expect(host.textContent).toBe(`Updating ${SCRIPT}${IMG}Done`)
        expect(host.querySelectorAll('br')).toHaveLength(1)
    })
})

describe('exclude object map', () => {
    it('shows an object name from the G-code file as text', () => {
        const tooltip = document.createElement('div')
        document.body.append(tooltip)
        const vm = { tooltipObjectMap: tooltip, moveTooltip: () => {} }

        method(ExcludeObjectDialogMap, 'showObjectTooltip').call(vm, `${IMG}PART_1`)

        expectInert(tooltip)
        expect(tooltip.textContent).toBe(`${IMG}PART_1`)
        method(ExcludeObjectDialogMap, 'hideObjectTooltip').call(vm)
    })
})

describe('URLs from the server', () => {
    const webcam = { hostUrl: 'http://printer.local/', hostPort: 80, $store: { state: { server: {} } } }
    const convertUrl = (url: string) =>
        method(toNative(WebcamMixin as never), 'convertUrl').call(webcam, url, null) as string

    it('passes webcam stream URLs and blocks javascript: and data: URLs', () => {
        expect(convertUrl('/webcam/?action=stream')).toBe('http://printer.local/webcam/?action=stream')
        expect(convertUrl('http://cam.local:8080/stream')).toBe('http://cam.local:8080/stream')
        expect(convertUrl('ws://cam.local/ws')).toBe('ws://cam.local/ws')
        expect(convertUrl("javascript:window.__xss='webcam'")).toBe('about:blank')
        expect(convertUrl('data:text/html,<script>alert(1)</script>')).toBe('about:blank')
    })

    it('opens only an http(s) Spoolman address', () => {
        const spoolManagerUrl = getter(toNative(BaseMixin as never), 'spoolManagerUrl')
        const vm = (server: string) => ({
            $store: { state: { server: { config: { config: { spoolman: { server } } } }, socket: {} } },
        })

        expect(spoolManagerUrl.call(vm('http://spoolman.local:7912'))).toBe('http://spoolman.local:7912/')
        expect(spoolManagerUrl.call(vm("javascript:window.__xss='spoolman'"))).toBeUndefined()
    })
})
