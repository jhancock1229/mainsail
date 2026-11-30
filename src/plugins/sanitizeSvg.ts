import DOMPurify from 'dompurify'

/** Sanitise SVG source with DOMPurify's SVG profile and split it into root attributes and inner markup. */
export function sanitizeSvg(source: string): { attrs: Record<string, string>; markup: string } | null {
    const clean = DOMPurify.sanitize(source, { USE_PROFILES: { svg: true, svgFilters: true } })
    const container = document.createElement('div')
    container.innerHTML = clean
    const svg = container.querySelector('svg')
    if (!svg) return null

    const attrs: Record<string, string> = {}
    for (const attr of Array.from(svg.attributes)) {
        // class and style are merged from the parent by Vue, keep the rest of the root attributes
        attrs[attr.name] = attr.value
    }

    return { attrs, markup: svg.innerHTML }
}
