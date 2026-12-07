// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import ConsoleTableEntry from '@/components/console/ConsoleTableEntry.vue'
import { formatConsoleMessage } from '@/plugins/helpers'
import { mountComponent } from '../setup/mount'

// G-code responses are untrusted: an M118 or RESPOND in a shared G-code file can put anything into the console.

const VCol = defineComponent({
    setup:
        (_props, { slots }) =>
        () =>
            h('div', slots.default?.()),
})
const VRow = VCol
const global = {
    stubs: { VCol, VRow },
    mocks: { $store: { state: { gui: { console: {}, general: {} } }, getters: {} }, $t: (key: string) => key },
}

const mountEntry = (message: string, formatMessage: string, type = 'response') =>
    mountComponent(ConsoleTableEntry, {
        props: { event: { id: '1', date: new Date(), message, formatMessage, type } },
        global,
        attachTo: document.body,
    })

const render = (html: string) => {
    const host = document.createElement('div')
    host.innerHTML = html
    return host
}

afterEach(() => {
    document.body.innerHTML = ''
})

describe('formatConsoleMessage', () => {
    it('keeps line breaks, text with angle brackets and basic formatting', () => {
        expect(formatConsoleMessage("!! Extrude below minimum temp\nSee the 'min_extrude_temp' config option")).toBe(
            "Extrude below minimum temp<br>See the 'min_extrude_temp' config option"
        )
        expect(render(formatConsoleMessage('// X<0 & Y>300')).textContent).toBe('X<0 & Y>300')
        expect(formatConsoleMessage('<b>bold</b> echo')).toBe('<b>bold</b> echo')
    })

    it.each([
        ['a <style> element', '<style>body{display:none}</style>', 'style'],
        ['a style attribute', '<span style="position:fixed;inset:0;z-index:99999">cover</span>', '[style]'],
        [
            'a form',
            '<form action="https://evil.example"><input name="password"><button>go</button></form>',
            'form, input, button',
        ],
        ['an image', '<img src="https://evil.example/leak.png">', 'img'],
        ['an iframe', '<iframe src="https://evil.example"></iframe>', 'iframe'],
        ['svg and math', '<svg><circle r="1"/></svg><math><mi>x</mi></math>', 'svg, math'],
        ['a class', '<span class="position-fixed d-none">x</span>', '[class]'],
        [
            'a command link',
            '<a class="command" data-x="1" onclick="alert(1)">FIRMWARE_RESTART</a>',
            '[class], [onclick], [data-x]',
        ],
    ])('removes %s', (_name, payload, selector) => {
        const host = render(formatConsoleMessage(payload))
        expect(host.querySelectorAll(selector)).toHaveLength(0)
    })

    it('makes links open a new tab', () => {
        const link = render(formatConsoleMessage('<a href="https://docs.mainsail.xyz">docs</a>')).querySelector('a')
        expect(link?.target).toBe('_blank')
        expect(link?.rel).toBe('noopener noreferrer')
    })
})

describe('ConsoleTableEntry', () => {
    it('puts a command Mainsail marked as one into the input when it is clicked', async () => {
        const html = '<a class="command text-primary">' + formatConsoleMessage('G28 X') + '</a>'
        const wrapper = mountEntry('G28 X', html, 'command')

        await wrapper.find('a.command').trigger('click')
        expect(wrapper.emitted('command-click')).toEqual([['G28 X']])
    })

    it('does not run a command link injected by a G-code response', async () => {
        const message =
            '<a class="command" onclick="window.__xss=1" data-command="FIRMWARE_RESTART">FIRMWARE_RESTART</a>'
        const wrapper = mountEntry(message, formatConsoleMessage(message))

        const link = wrapper.find('a')
        expect(link.exists()).toBe(true)
        expect(link.attributes('class')).toBeUndefined()
        expect(link.attributes('onclick')).toBeUndefined()
        await link.trigger('click')
        expect(wrapper.emitted('command-click')).toBeUndefined()
        expect(wrapper.text()).toContain('FIRMWARE_RESTART')
    })
})
