// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { config } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import HistoryListEntryJob from '@/components/panels/History/HistoryListEntryJob.vue'
import NotificationMenuEntry from '@/components/notifications/NotificationMenuEntry.vue'
import TheUpdateDialog from '@/components/TheUpdateDialog.vue'
import { mountComponent } from '../setup/mount'

// The template bindings themselves: each component is mounted (Vuetify components stubbed, slots rendered) with stored
// XSS payloads, and the DOM it renders must keep the text and carry nothing active.

const IMG = `<img src=x onerror="window.__xss='img'">`
const SCRIPT = `<script>window.__xss='script'</script>`
const PAYLOAD = `${IMG}${SCRIPT}<a href="javascript:window.__xss='href'">link</a>`

// renders every slot of a stubbed component, so tooltip and activator content end up in the DOM
const slotStub = (tag = 'div') =>
    defineComponent({
        inheritAttrs: false,
        setup:
            (_props, { slots }) =>
            () =>
                h(
                    tag,
                    Object.values(slots).map((slot) => slot?.({ props: {} }))
                ),
    })

const deep = (): unknown =>
    new Proxy(() => undefined, { get: (_target, key) => (key === Symbol.toPrimitive ? () => '' : deep()) })
const store = (state: Record<string, unknown>) => ({
    state: { gui: { general: {}, uiSettings: {} }, server: { components: [] }, socket: {}, printer: {}, ...state },
    getters: new Proxy({}, { get: () => deep() }),
    dispatch: () => Promise.resolve(),
    commit: () => {},
})

const global = (state: Record<string, unknown> = {}) => ({
    stubs: {
        VTooltip: slotStub('span'),
        VAlert: slotStub(),
        VRow: slotStub(),
        VCol: slotStub(),
        VDialog: slotStub(),
        VCard: slotStub(),
        VCardText: slotStub(),
        VTable: slotStub('table'),
        VIcon: true,
        VBtn: true,
        VCheckboxBtn: true,
        VMenu: true,
        VList: true,
        VListItem: true,
        VProgressLinear: true,
        VToolbar: true,
        VToolbarTitle: true,
        VExpandTransition: true,
        VDivider: true,
        VSpacer: true,
        VProgressCircular: true,
        LoadImage: true,
        OverlayScrollbars: slotStub(),
        HistoryListPanelDetailsDialog: true,
        HistoryListPanelNoteDialog: true,
        AddBatchToQueueDialog: true,
        StartPrintDialog: true,
        HistoryListPanelDetailMaintenance: true,
    },
    directives: { longpress: {} },
    mocks: { $store: store(state), $t: (key: string) => key, $socket: { emit: () => {} } },
})

const expectInert = (element: Element) => {
    expect(element.querySelectorAll('img, script, svg, [onerror], [onload], [onclick]')).toHaveLength(0)
    expect(element.querySelectorAll('a[href^="javascript"]')).toHaveLength(0)
}

let renderStubDefaultSlot: boolean
beforeAll(() => {
    renderStubDefaultSlot = config.global.renderStubDefaultSlot
    config.global.renderStubDefaultSlot = true
})
afterAll(() => {
    config.global.renderStubDefaultSlot = renderStubDefaultSlot
})
afterEach(() => {
    document.body.innerHTML = ''
})

describe('template bindings with stored payloads', () => {
    it('HistoryListEntryJob shows the note and the slicer as text', () => {
        const item = {
            job_id: '1',
            filename: 'part.gcode',
            status: 'completed',
            exists: false,
            note: `Nozzle ${PAYLOAD}\nhttps://docs.mainsail.xyz/`,
            metadata: { slicer: `${IMG}Slicer`, slicer_version: SCRIPT },
            auxiliary_data: [],
        }
        const wrapper = mountComponent(HistoryListEntryJob, {
            props: {
                item,
                tableFields: [{ value: 'slicer', text: 'Slicer' }],
                isSelected: false,
                toggleSelect: () => {},
            },
            global: global(),
            attachTo: document.createElement('tbody'),
        })

        const html = wrapper.element as Element
        expectInert(html)
        expect(html.textContent).toContain(`Nozzle ${PAYLOAD}`)
        expect(html.textContent).toContain(`${IMG}Slicer`)
        expect(html.querySelector('a[href="https://docs.mainsail.xyz/"]')?.getAttribute('rel')).toBe(
            'noopener noreferrer'
        )
        wrapper.unmount()
    })

    it('NotificationMenuEntry keeps formatting and links, without the payloads or a javascript: title link', () => {
        const entry = {
            id: 'announcement/1',
            priority: 'normal',
            title: 'News',
            description: `<b>bold</b> ${PAYLOAD} https://docs.mainsail.xyz/`,
            date: new Date(),
            dismissed: false,
            url: "javascript:window.__xss='url'",
        }
        // shallow: every child component is stubbed (the stubs above still render the slots)
        const wrapper = mountComponent(NotificationMenuEntry, { props: { entry }, global: global(), shallow: true })

        const element = wrapper.element as Element
        expectInert(element)
        expect(element.querySelector('b')?.textContent).toBe('bold')
        const links = Array.from(element.querySelectorAll('a'))
        expect(links.filter((link) => link.hasAttribute('href')).map((link) => link.getAttribute('href'))).toEqual([
            'https://docs.mainsail.xyz/',
        ])
        expect(element.textContent).toContain('News')
        wrapper.unmount()
    })

    it('TheUpdateDialog shows update messages as text', () => {
        const messages = [{ date: new Date(), message: `Updating ${PAYLOAD}\nDone` }]
        const wrapper = mountComponent(TheUpdateDialog, {
            global: global({
                server: { updateManager: { updateResponse: { application: 'klipper', complete: false, messages } } },
            }),
        })

        const element = wrapper.element.parentElement ?? (wrapper.element as Element)
        expectInert(element)
        expect(element.querySelector('.message')?.textContent).toBe(`Updating ${PAYLOAD}Done`)
        wrapper.unmount()
    })
})
