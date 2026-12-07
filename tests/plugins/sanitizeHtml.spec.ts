// @vitest-environment jsdom
import fs from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import DOMPurify from 'dompurify'
import {
    MAX_HTML_LENGTH,
    MAX_HTML_TAGS,
    NAVI_LINK_URL,
    escapeHtml,
    exceedsHtmlLimits,
    safeUrl,
    sanitizeHtml,
    sanitizeHtmlWithLinks,
    textToHtml,
} from '@/plugins/sanitizeHtml'
import { filterSvgStyle, sanitizeSvg, sanitizeSvgMarkup } from '@/plugins/sanitizeSvg'

type XssWindow = Window & { __xss?: string }

// Real payloads: each one sets window.__xss if it ever runs.
const PAYLOADS: Record<string, string> = {
    'img onerror': `<img src=x onerror="window.__xss='img'">`,
    script: `<script>window.__xss='script'</script>`,
    'svg onload': `<svg onload="window.__xss='svg'"><circle r="1" /></svg>`,
    'svg script': `<svg><script>window.__xss='svg-script'</script></svg>`,
    'javascript: href': `<a href="javascript:window.__xss='href'">click</a>`,
    'javascript: href with entities': `<a href="&#106;avascript&#58;window.__xss='entity'">click</a>`,
    'javascript: href with whitespace and case': `<a href=" JaVaScRiPt:window.__xss='case'">click</a>`,
    'javascript: href with a tab': `<a href="java\tscript:window.__xss='tab'">click</a>`,
    'vbscript: href': `<a href="vbscript:msgbox(1)">click</a>`,
    'data: href': `<a href="data:text/html,<script>window.__xss='data'</script>">click</a>`,
    'data: img': `<img src="data:image/svg+xml,<svg onload=window.__xss='dataimg'>">`,
    'iframe srcdoc': `<iframe srcdoc="<script>parent.__xss='srcdoc'</script>"></iframe>`,
    'object data': `<object data="javascript:window.__xss='object'"></object>`,
    'event handler on allowed tag': `<b onmouseover="window.__xss='b'" onclick="window.__xss='b'">bold</b>`,
    'style attribute': `<span style="background:url(javascript:window.__xss='style')">styled</span>`,
    'form action': `<form action="javascript:window.__xss='form'"><button>go</button></form>`,
    'meta refresh': `<meta http-equiv="refresh" content="0;url=javascript:window.__xss='meta'">`,
    'base href': `<base href="javascript:window.__xss='base'//">`,
    'details ontoggle': `<details open ontoggle="window.__xss='details'">x</details>`,
    'nested script tags': `<scr<script>ipt>window.__xss='nested'</scr</script>ipt>`,
    'unclosed img': `<img src=x onerror=window.__xss='unclosed' `,
    // mutation XSS: markup that changes meaning when the sanitised result is parsed again
    'mXSS noscript': `<noscript><p title="</noscript><img src=x onerror=window.__xss='noscript'>">`,
    'mXSS svg style': `<svg></p><style><a id="</style><img src=1 onerror=window.__xss='svgstyle'>">`,
    'mXSS math mglyph': `<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=window.__xss='mglyph'&gt;">`,
    'mXSS form nesting': `<form><math><mtext></form><form><mglyph><style></math><img src onerror=window.__xss='formnest'>`,
    'mXSS textarea comment': `<textarea><!--</textarea><img src=x onerror=window.__xss='textarea'>-->`,
    template: `<template><img src=x onerror="window.__xss='template'"></template>`,
}

/** renders HTML the way v-html does and reports what made it into the DOM */
function render(html: string): HTMLElement {
    const host = document.createElement('div')
    host.innerHTML = html
    document.body.append(host)
    return host
}

const activeContent = (host: HTMLElement) =>
    host.querySelectorAll(
        'script, img, svg, iframe, object, embed, form, meta, base, style, template, math, details, [onerror], [onload], [onclick], [onmouseover], [ontoggle], [style]'
    )

afterEach(() => {
    document.body.innerHTML = ''
    delete (window as XssWindow).__xss
})

describe('escapeHtml', () => {
    it('escapes every character that is special in HTML text and attributes', () => {
        expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe(
            '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;'
        )
    })
})

describe('sanitizeHtml', () => {
    it.each(Object.entries(PAYLOADS))('removes %s', async (_name, payload) => {
        const clean = sanitizeHtml(`before ${payload} after`)
        // parsing the result again (as v-html does) must not create anything active either
        const host = render(clean)
        const again = render(host.innerHTML)
        await new Promise((resolve) => setTimeout(resolve, 20))

        for (const node of [host, again]) {
            expect(activeContent(node)).toHaveLength(0)
            for (const link of Array.from(node.querySelectorAll('a'))) {
                const href = link.getAttribute('href')
                if (href !== null) expect(href).toMatch(/^(https?:\/\/|mailto:)/i)
            }
        }
        expect(clean).not.toMatch(/on\w+\s*=/i)
        expect(clean).not.toMatch(/javascript:|vbscript:|data:/i)
        // (markup that swallows the rest of the text may take "after" with it)
        expect(host.textContent).toContain('before')
        expect((window as XssWindow).__xss).toBeUndefined()
    })

    it('keeps basic formatting, line breaks and lists', () => {
        const html = '<b>bold</b> <strong>strong</strong> <i>i</i> <em>em</em> <u>u</u> <s>s</s> <code>code</code><br>'
        expect(sanitizeHtml(html)).toBe(html)
        expect(sanitizeHtml('<p>para</p><ul><li>one</li></ul><ol><li>two</li></ol>')).toBe(
            '<p>para</p><ul><li>one</li></ul><ol><li>two</li></ol>'
        )
    })

    it('keeps http, https and mailto links and makes them open a new tab with rel="noopener noreferrer"', () => {
        const host = render(
            sanitizeHtml(
                '<a href="https://mainsail.xyz" target="_blank">site</a><a href="http://printer.local">local</a><a href="mailto:a@b.c">mail</a>'
            )
        )
        const links = Array.from(host.querySelectorAll('a'))
        expect(links.map((link) => link.getAttribute('href'))).toEqual([
            'https://mainsail.xyz',
            'http://printer.local',
            'mailto:a@b.c',
        ])
        expect(links.map((link) => link.rel)).toEqual(Array(3).fill('noopener noreferrer'))
        // untrusted links never navigate Mainsail itself away: all of them open a new tab
        expect(links.map((link) => link.target)).toEqual(Array(3).fill('_blank'))
    })

    it('forces target="_blank" whatever target a link had', () => {
        const html = '<a href="https://a.test" target="_BLANK">a</a><a href="https://b.test" target="_self">b</a>'
        const links = Array.from(render(sanitizeHtml(html)).querySelectorAll('a'))
        expect(links.map((link) => link.getAttribute('target'))).toEqual(['_blank', '_blank'])
    })

    it('drops relative and protocol-relative links and targets other than _blank', () => {
        const host = render(
            sanitizeHtml('<a href="/config" target="_top">rel</a><a href="//evil.example" target="frame">proto</a>')
        )
        const links = Array.from(host.querySelectorAll('a'))
        expect(links.map((link) => link.hasAttribute('href'))).toEqual([false, false])
        expect(links.map((link) => link.hasAttribute('target'))).toEqual([false, false])
        expect(host.textContent).toBe('relproto')
    })

    it('does not take rel or class from the input, but adds the link class it is given', () => {
        const html = '<a href="https://x.test" rel="opener" class="evil" id="x" data-x="1">x</a>'
        expect(sanitizeHtml(html)).toBe('<a href="https://x.test" target="_blank" rel="noopener noreferrer">x</a>')
        expect(sanitizeHtml(html, { linkClass: 'text-info' })).toBe(
            '<a href="https://x.test" target="_blank" rel="noopener noreferrer" class="text-info">x</a>'
        )
        // a class list that is not plain class names separated by single spaces is ignored
        expect(sanitizeHtml(html, { linkClass: '" onclick="x' })).not.toContain('onclick')
        expect(sanitizeHtml(html, { linkClass: 'text-info\nevil' })).not.toContain('class=')
        expect(sanitizeHtml(html, { linkClass: 'a  b' })).not.toContain('class=')
    })

    it('empties the is attribute (the serialiser writes it back when it is removed)', () => {
        expect(sanitizeHtml('<div is="x-evil">d</div>')).toBe('<div is="">d</div>')
    })

    it('shows input above the size limits as escaped text, quickly', () => {
        let start = performance.now()
        expect(sanitizeHtml('<div>'.repeat(50_000) + 'x')).toBe(
            escapeHtml(('<div>'.repeat(50_000) + 'x').slice(0, MAX_HTML_LENGTH)) + '…'
        )
        // too many tags in a short input: escaped as a whole
        expect(sanitizeHtml('<div>'.repeat(10_000) + 'x')).toBe(escapeHtml('<div>'.repeat(10_000) + 'x'))
        expect(performance.now() - start).toBeLessThan(500)

        start = performance.now()
        const long = sanitizeHtml('<b>x</b>' + 'y'.repeat(MAX_HTML_LENGTH))
        expect(long.startsWith('&lt;b&gt;x&lt;/b&gt;')).toBe(true)
        expect(long.endsWith('…')).toBe(true)
        expect(performance.now() - start).toBeLessThan(500)

        // below the limits markup is still parsed
        expect(sanitizeHtml('<b>x</b>'.repeat(MAX_HTML_TAGS / 2))).toBe('<b>x</b>'.repeat(MAX_HTML_TAGS / 2))
        expect(exceedsHtmlLimits('<b>'.repeat(MAX_HTML_TAGS + 1))).toBe(true)
        expect(textToHtml('<'.repeat(MAX_HTML_LENGTH + 1)).endsWith('…')).toBe(true)
    })

    it('returns an empty string for empty input and non-strings', () => {
        expect(sanitizeHtml('')).toBe('')
        expect(sanitizeHtml(undefined)).toBe('')
        expect(sanitizeHtml(null)).toBe('')
        expect(sanitizeHtml({ toString: () => '<img src=x onerror=alert(1)>' })).toBe('')
    })

    it('leaves the shared DOMPurify instance alone', () => {
        sanitizeHtml('<a href="https://x.test">x</a>', { linkClass: 'text-info' })
        expect(DOMPurify.sanitize('<a href="https://x.test">x</a>')).toBe('<a href="https://x.test">x</a>')
    })
})

describe('sanitizeHtmlWithLinks', () => {
    it('links bare URLs in the text, keeps existing links and still removes payloads', () => {
        const host = render(
            sanitizeHtmlWithLinks(
                `Read https://docs.mainsail.xyz/setup. Or <a href="https://github.com/mainsail-crew">GitHub</a> ${PAYLOADS['img onerror']}`,
                { linkClass: 'text-warning' }
            )
        )
        const links = Array.from(host.querySelectorAll('a'))
        expect(links.map((link) => link.getAttribute('href'))).toEqual([
            'https://docs.mainsail.xyz/setup',
            'https://github.com/mainsail-crew',
        ])
        expect(links.every((link) => link.rel === 'noopener noreferrer')).toBe(true)
        expect(links.every((link) => link.className === 'text-warning')).toBe(true)
        expect(links[0].target).toBe('_blank')
        // the full stop ends the sentence, not the link
        expect(host.textContent).toBe('Read https://docs.mainsail.xyz/setup. Or GitHub ')
        expect(activeContent(host)).toHaveLength(0)
    })

    it('does not link URLs that are already inside a link', () => {
        const host = render(sanitizeHtmlWithLinks('<a href="https://a.test">https://a.test</a>'))
        expect(host.querySelectorAll('a')).toHaveLength(1)
    })

    it('does not turn escaped markup in the text into elements', () => {
        const host = render(sanitizeHtmlWithLinks('&lt;img src=x onerror=alert(1)&gt; https://a.test'))
        expect(activeContent(host)).toHaveLength(0)
        expect(host.textContent).toBe('<img src=x onerror=alert(1)> https://a.test')
    })
})

describe('textToHtml', () => {
    it('shows markup as text, links URLs and keeps line breaks', () => {
        const text = `fix: <script>alert(1)</script>\nSee https://github.com/x/y/pull/1, thanks & bye`
        const host = render(textToHtml(text))

        expect(host.textContent).toBe('fix: <script>alert(1)</script>See https://github.com/x/y/pull/1, thanks & bye')
        expect(host.querySelectorAll('br')).toHaveLength(1)
        expect(host.querySelector('a')?.getAttribute('href')).toBe('https://github.com/x/y/pull/1')
        expect(host.querySelector('a')?.rel).toBe('noopener noreferrer')
        expect(activeContent(host)).toHaveLength(0)
    })

    it('keeps line breaks as text when asked to', () => {
        expect(textToHtml('a\nb', { breaks: false })).toBe('a\nb')
    })

    it.each(Object.entries(PAYLOADS))('shows %s as text', (_name, payload) => {
        const host = render(textToHtml(payload))
        expect(activeContent(host)).toHaveLength(0)
        expect(host.textContent).toBe(payload)
    })

    it('does not link a URL that would break out of the attribute', () => {
        const host = render(textToHtml(`https://a.test/"onmouseover="alert(1)`))
        expect(host.querySelector('a')?.getAttribute('href')).toBe('https://a.test/')
        expect(host.querySelector('[onmouseover]')).toBeNull()
    })

    it('keeps plain text notes complete, angle brackets included', () => {
        expect(render(textToHtml('contact <me@example.org> about it')).textContent).toBe(
            'contact <me@example.org> about it'
        )
        expect(render(textToHtml('Vec<int> x; if (a<b) y')).textContent).toBe('Vec<int> x; if (a<b) y')
    })

    it('ends a linked URL at a bidi control character', () => {
        for (const html of [
            textToHtml('https://a.test/\u202Egpj.exe'),
            sanitizeHtmlWithLinks('https://a.test/\u2066x'),
        ]) {
            const link = render(html).querySelector('a')
            expect(link?.getAttribute('href')).toBe('https://a.test/')
            expect(link?.textContent).toBe('https://a.test/')
        }
    })
})

describe('sanitizeSvgMarkup', () => {
    it('keeps the drawing and removes scripts, handlers and javascript: links', () => {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="window.__xss='svg'">
            <script>window.__xss='script'</script>
            <a href="javascript:window.__xss='a'"><rect width="5" height="5" onclick="window.__xss='rect'" /></a>
            <foreignObject><img src=x onerror="window.__xss='fo'"></foreignObject>
            <circle cx="5" cy="5" r="2" fill="red" />
        </svg>`
        const host = render(sanitizeSvgMarkup(svg))

        expect(host.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 10 10')
        expect(host.querySelector('circle')?.getAttribute('fill')).toBe('red')
        expect(host.querySelector('rect')).not.toBeNull()
        expect(host.querySelectorAll('script, foreignObject, img, [onload], [onclick], [onerror]')).toHaveLength(0)
        expect(host.innerHTML).not.toContain('javascript:')
    })

    it('removes <style> elements, layout CSS and class names, so a file cannot restyle or cover the page', () => {
        const css = `<svg xmlns="http://www.w3.org/2000/svg"><style>#victim{display:none} body{background:url(https://evil.example/leak)}</style><rect class="position-fixed" width="1" height="1" /></svg>`
        const overlay = `<svg xmlns="http://www.w3.org/2000/svg" style="position:fixed;inset:0;z-index:99999;fill:red"><rect width="1" height="1" style="display:none;fill:#123456;stroke-width:2" /></svg>`

        const styled = render(sanitizeSvgMarkup(css))
        expect(styled.querySelector('style')).toBeNull()
        expect(styled.querySelector('rect')?.hasAttribute('class')).toBe(false)
        expect(styled.innerHTML).not.toContain('evil.example')

        const covered = render(sanitizeSvgMarkup(overlay))
        expect(covered.querySelector('svg')?.getAttribute('style')).toBe('fill:red')
        expect(covered.querySelector('rect')?.getAttribute('style')).toBe('fill:#123456;stroke-width:2')
        expect(sanitizeSvg(overlay)?.attrs.style).toBe('fill:red')
    })

    it('removes external references and keeps same-document gradient references', () => {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
            <defs><linearGradient id="g"><stop offset="0" stop-color="red" /></linearGradient><path id="p" d="M0 0h1" /></defs>
            <image href="https://evil.example/x.png" /><feImage href="https://evil.example/f.png" />
            <use href="#p" /><use xlink:href="https://evil.example/s.svg#p" />
            <rect fill="url(#g)" width="1" height="1" />
            <rect fill="url(https://evil.example/f)" filter="url('https://evil.example/x')" width="1" height="1" />
            <rect style="fill:url(https://evil.example/s)" width="1" height="1" />
            <rect style="fill:u\\72l(https://evil.example/e)" width="1" height="1" />
            <animate attributeName="href" to="javascript:alert(1)" /><set attributeName="href" to="https://evil.example" />
        </svg>`
        const host = render(sanitizeSvgMarkup(svg))

        expect(host.innerHTML).not.toContain('evil.example')
        // DOMPurify's SVG profile has no <use> at all
        expect(host.querySelectorAll('image, feImage, animate, set, use')).toHaveLength(0)
        expect(host.querySelector('rect')?.getAttribute('fill')).toBe('url(#g)')
        expect(host.querySelectorAll('rect')).toHaveLength(4)
    })

    it('keeps the painting properties of a style attribute only', () => {
        expect(filterSvgStyle('fill:#fff; position:absolute; stroke : red ;transform:scale(9)')).toBe(
            'fill:#fff;stroke : red'
        )
        expect(filterSvgStyle('fill:red !important')).toBe('')
        expect(filterSvgStyle('fill:url(#a)')).toBe('fill:url(#a)')
        expect(filterSvgStyle('fill:url(x)')).toBe('')
    })

    it('keeps the bundled theme logos drawable', () => {
        for (const file of fs.readdirSync('public/img/themes').filter((name) => name.endsWith('.svg'))) {
            const source = fs.readFileSync(`public/img/themes/${file}`, 'utf8')
            const clean = sanitizeSvg(source)
            expect(clean, file).not.toBeNull()
            expect(clean?.markup.length, file).toBeGreaterThan(source.length / 3)
        }
    })

    it('returns an empty string for empty input, non-strings and files above the size limit', () => {
        expect(sanitizeSvgMarkup('')).toBe('')
        expect(sanitizeSvgMarkup(null)).toBe('')
        expect(sanitizeSvgMarkup('<svg>' + ' '.repeat(MAX_HTML_LENGTH * 10) + '</svg>')).toBe('')
    })
})

describe('safeUrl', () => {
    it('passes absolute http(s) URLs', () => {
        expect(safeUrl('https://mainsail.xyz/a?b=c#d')).toBe('https://mainsail.xyz/a?b=c#d')
        expect(safeUrl('  HTTP://printer.local:7125/  ')).toBe('HTTP://printer.local:7125/')
    })

    it.each([
        'javascript:alert(1)',
        ' JaVaScRiPt:alert(1)',
        'java\tscript:alert(1)',
        '\u0000javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'vbscript:msgbox(1)',
        'file:///etc/passwd',
        '//evil.example',
        '',
        undefined,
        42,
    ])('rejects %j', (url) => {
        expect(safeUrl(url)).toBeUndefined()
        expect(safeUrl(url, { allowRelative: true })).toBeUndefined()
    })

    it('trims in linear time', () => {
        const start = performance.now()
        expect(safeUrl(' '.repeat(100_000) + 'x' + ' '.repeat(100_000) + 'y')).toBeUndefined()
        expect(safeUrl('\u0000'.repeat(100_000) + 'https://a.test' + ' '.repeat(100_000))).toBe('https://a.test')
        expect(performance.now() - start).toBeLessThan(200)
    })

    it('passes extra schemes when asked to, as for .theme/navi.json links', () => {
        expect(safeUrl('mailto:a@b.c')).toBeUndefined()
        expect(safeUrl('mailto:a@b.c', NAVI_LINK_URL)).toBe('mailto:a@b.c')
        expect(safeUrl('TEL:+123', NAVI_LINK_URL)).toBe('TEL:+123')
        expect(safeUrl('/klipper/', NAVI_LINK_URL)).toBe('/klipper/')
        expect(safeUrl('javascript:alert(1)', NAVI_LINK_URL)).toBeUndefined()
        expect(safeUrl('//evil.example', NAVI_LINK_URL)).toBeUndefined()
    })

    it('passes relative paths only when allowed, never protocol-relative ones', () => {
        expect(safeUrl('/config', { allowRelative: true })).toBe('/config')
        expect(safeUrl('settings#x', { allowRelative: true })).toBe('settings#x')
        expect(safeUrl('/config')).toBeUndefined()
        expect(safeUrl('/\\evil.example', { allowRelative: true })).toBeUndefined()
        expect(safeUrl('\\\\evil.example', { allowRelative: true })).toBeUndefined()
    })
})
