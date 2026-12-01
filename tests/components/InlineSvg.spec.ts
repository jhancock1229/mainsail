// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import InlineSvg from '@/components/ui/InlineSvg.vue'
import { mountComponent } from '../setup/mount'
import { sanitizeSvg } from '@/plugins/sanitizeSvg'

const dirty = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10" onload="alert(1)">
<script>alert(2)</script>
<a href="javascript:alert(3)"><circle cx="5" cy="5" r="4" onclick="alert(4)"/></a>
<foreignObject><div>html</div></foreignObject>
<path d="M0 0h10v10z"/></svg>`

describe('sanitizeSvg', () => {
    it('strips scripts, event handlers, javascript urls and foreignObject', () => {
        const result = sanitizeSvg(dirty)
        expect(result).not.toBeNull()
        const html = result?.markup ?? ''
        expect(html).not.toMatch(/script/i)
        expect(html).not.toMatch(/onclick/i)
        expect(html).not.toMatch(/javascript:/i)
        expect(html).not.toMatch(/foreignObject/i)
        expect(html).toContain('<path')
        expect(html).toContain('<circle')
        expect(result?.attrs).not.toHaveProperty('onload')
        expect(result?.attrs.viewBox).toBe('0 0 10 10')
    })

    it('returns null when there is no svg', () => {
        expect(sanitizeSvg('<div>no svg</div>')).toBeNull()
    })
})

describe('InlineSvg', () => {
    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('fetches the url, renders sanitised markup and keeps the class binding', async () => {
        const fetchMock = vi.fn().mockResolvedValue({ ok: true, text: () => Promise.resolve(dirty) })
        vi.stubGlobal('fetch', fetchMock)

        const wrapper = mountComponent(InlineSvg, {
            props: { src: '/logo-test.svg' },
            attrs: { class: ['nav-logo', 'ml-2'] },
        })
        await flushPromises()
        await wrapper.vm.$nextTick()

        expect(fetchMock).toHaveBeenCalledWith('/logo-test.svg')
        const svg = wrapper.element as SVGElement
        expect(svg.tagName.toLowerCase()).toBe('svg')
        expect(svg.classList.contains('nav-logo')).toBe(true)
        expect(svg.classList.contains('ml-2')).toBe(true)
        expect(svg.innerHTML).toContain('<path')
        expect(svg.innerHTML).not.toMatch(/script|onclick/i)
        expect(svg.getAttribute('onload')).toBeNull()
    })
})
