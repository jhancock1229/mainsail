import DOMPurify, { type Config, type DOMPurify as DOMPurifyInstance } from 'dompurify'

/**
 * Strict profile for SVG files from the config directory, which are rendered inline. On top of DOMPurify's SVG profile
 * it removes:
 * - `<style>`, `class` and all but painting CSS properties, so a file cannot hide, cover or restyle the page
 * - external references, links and animations, so a file cannot load anything from another host or animate an attribute
 *   into a link
 */

const FORBIDDEN_SVG_TAGS = [
    'a',
    'animate',
    'animateColor',
    'animateMotion',
    'animateTransform',
    'discard',
    'feImage',
    'foreignObject',
    'iframe',
    'image',
    'script',
    'set',
    'style',
]

/** painting and text only, nothing that positions, sizes or hides */
const ALLOWED_STYLE_PROPERTIES = new Set([
    'clip-rule',
    'color',
    'enable-background',
    'fill',
    'fill-opacity',
    'fill-rule',
    'font-family',
    'font-size',
    'font-style',
    'font-weight',
    'letter-spacing',
    'opacity',
    'paint-order',
    'shape-rendering',
    'stop-color',
    'stop-opacity',
    'stroke',
    'stroke-dasharray',
    'stroke-dashoffset',
    'stroke-linecap',
    'stroke-linejoin',
    'stroke-miterlimit',
    'stroke-opacity',
    'stroke-width',
    'text-anchor',
    'vector-effect',
])

// url( with anything but a same-document fragment; CSS escapes and comments could hide one
const EXTERNAL_URL = /url\s*\(\s*(?!['"]?#)|\\|\/\*/i
const SVG_CONFIG: Config = {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: FORBIDDEN_SVG_TAGS,
    FORBID_ATTR: ['class'],
}

export function filterSvgStyle(style: string): string {
    if (EXTERNAL_URL.test(style)) return ''

    return style
        .split(';')
        .map((declaration) => declaration.trim())
        .filter((declaration) => {
            const colon = declaration.indexOf(':')
            if (colon <= 0) return false
            const property = declaration.slice(0, colon).trim().toLowerCase()
            const value = declaration.slice(colon + 1).toLowerCase()
            return ALLOWED_STYLE_PROPERTIES.has(property) && !value.includes('expression') && !value.includes('!')
        })
        .join(';')
}

let purifier: DOMPurifyInstance | null = null

function getPurifier(): DOMPurifyInstance {
    if (purifier) return purifier

    purifier = DOMPurify(window)
    purifier.addHook('uponSanitizeAttribute', (_node, data) => {
        const name = data.attrName.toLowerCase()
        const value = data.attrValue ?? ''

        if (name === 'href' || name === 'xlink:href') {
            if (!value.trim().startsWith('#')) data.keepAttr = false
            return
        }
        if (name === 'style') {
            const filtered = filterSvgStyle(value)
            if (filtered === '') data.keepAttr = false
            else data.attrValue = filtered
            return
        }
        if (EXTERNAL_URL.test(value) && value.toLowerCase().includes('url')) data.keepAttr = false
    })

    return purifier
}

export function sanitizeSvgMarkup(source: unknown): string {
    if (typeof source !== 'string' || source === '') return ''

    return getPurifier().sanitize(source, SVG_CONFIG) as string
}

/** splits the sanitised SVG into root attributes and inner markup */
export function sanitizeSvg(source: string): { attrs: Record<string, string>; markup: string } | null {
    const clean = sanitizeSvgMarkup(source)
    const container = document.createElement('div')
    container.innerHTML = clean
    const svg = container.querySelector('svg')
    if (!svg) return null

    const attrs: Record<string, string> = {}
    for (const attr of Array.from(svg.attributes)) {
        // class and style are merged from the parent by Vue
        attrs[attr.name] = attr.value
    }

    return { attrs, markup: svg.innerHTML }
}
