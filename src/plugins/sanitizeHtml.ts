import DOMPurify, { type Config, type DOMPurify as DOMPurifyInstance } from 'dompurify'

/**
 * The one place where server- or user-provided strings become HTML. Every `v-html` and every other HTML sink in
 * Mainsail renders the result of one of these helpers (or of `sanitizeSvg` for SVG files); the check script
 * `scripts/checks/check-html-sinks.mjs` keeps it that way.
 *
 * - `escapeHtml(text)`: plain text to HTML, nothing is interpreted.
 * - `sanitizeHtml(html)`: HTML that may carry basic formatting and links (notes, announcements, translations).
 * - `sanitizeHtmlWithLinks(html)`: as above, plus bare http(s) URLs in the text become links.
 * - `textToHtml(text)`: plain text to HTML with line breaks and bare http(s) URLs as links.
 */

/** Inline formatting, paragraphs, lists and links. No images, media, forms, tables, styles or scripts. */
export const ALLOWED_HTML_TAGS = [
    'a',
    'b',
    'blockquote',
    'br',
    'code',
    'del',
    'div',
    'em',
    'hr',
    'i',
    'li',
    'ol',
    'p',
    'pre',
    's',
    'small',
    'span',
    'strong',
    'sub',
    'sup',
    'u',
    'ul',
]

/** `rel` and `class` are not taken from the input: the link hook below sets them. */
export const ALLOWED_HTML_ATTRIBUTES = ['href', 'target', 'title']

/** Absolute http(s) and mailto links only: no javascript:, data:, vbscript:, relative or protocol-relative URLs. */
export const SAFE_URL_PATTERN = /^(?:https?:\/\/|mailto:)/i

const LINK_REL = 'noopener noreferrer'
// class names separated by single spaces: no newlines, quotes or other characters
const CLASS_LIST_PATTERN = /^[\w-]+(?: [\w-]+)*$/
// a bare URL in text; trailing punctuation belongs to the sentence, not to the link. Bidi controls end a URL, so they
// cannot make its text read differently from where it goes.
const TEXT_URL_PATTERN =
    /\bhttps?:\/\/[^\s<>"'`\u202a-\u202e\u2066-\u2069]*[^\s<>"'`.,;:!?)\]}\u202a-\u202e\u2066-\u2069]/gi

/**
 * Inputs above these limits are shown as escaped text instead of being parsed: DOMPurify's time grows faster than
 * linearly with the nesting depth, so a few hundred KB of `<div>` can block the page for seconds.
 */
export const MAX_HTML_LENGTH = 200_000
export const MAX_HTML_TAGS = 2_000

const htmlEntities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (char) => htmlEntities[char])

export interface SanitizeHtmlOptions {
    /** classes added to every link, e.g. `text-info` */
    linkClass?: string
}

const config: Config = {
    ALLOWED_TAGS: ALLOWED_HTML_TAGS,
    ALLOWED_ATTR: ALLOWED_HTML_ATTRIBUTES,
    ALLOWED_URI_REGEXP: SAFE_URL_PATTERN,
    // DOMPurify tests every attribute value against ALLOWED_URI_REGEXP unless it is "URI safe": only href is a URL here
    ADD_URI_SAFE_ATTR: ['target', 'title'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    ALLOW_UNKNOWN_PROTOCOLS: false,
    // DOMPurify empties `is` rather than removing it: the HTML serialiser writes an element's is-value back
    // whenever the attribute is missing, so `is=""` is the most that can be done (and names no custom element)
    FORBID_ATTR: ['is'],
}

/** true when the input is too long or has too many tags to be parsed (see MAX_HTML_LENGTH) */
export function exceedsHtmlLimits(html: string): boolean {
    if (html.length > MAX_HTML_LENGTH) return true

    let tags = 0
    for (let index = html.indexOf('<'); index !== -1; index = html.indexOf('<', index + 1)) {
        if (++tags > MAX_HTML_TAGS) return true
    }
    return false
}

/** the escaped (and, above MAX_HTML_LENGTH, shortened) text of an input that is not parsed */
export const fallbackText = (text: string): string =>
    escapeHtml(text.length > MAX_HTML_LENGTH ? text.slice(0, MAX_HTML_LENGTH) + '…' : text)

let purifier: DOMPurifyInstance | null = null
let currentLinkClass = ''

/**
 * A DOMPurify instance of its own, so the link hook does not touch other DOMPurify users (Markdown preview,
 * console). Created on first use: importing this module in a test without a DOM has no side effect.
 */
function getPurifier(): DOMPurifyInstance {
    if (purifier) return purifier

    purifier = DOMPurify(window)
    purifier.addHook('afterSanitizeAttributes', (node) => {
        if (node.nodeName !== 'A') return

        const link = node as Element
        // a link of untrusted content always opens a new tab, so it can never navigate Mainsail itself away
        if (link.hasAttribute('href')) link.setAttribute('target', '_blank')
        else link.removeAttribute('target')
        link.setAttribute('rel', LINK_REL)
        if (currentLinkClass !== '') link.setAttribute('class', currentLinkClass)
    })

    return purifier
}

/** Sanitises HTML with the conservative profile above. Returns an empty string for anything that is not a string. */
export function sanitizeHtml(html: unknown, options: SanitizeHtmlOptions = {}): string {
    if (typeof html !== 'string' || html === '') return ''
    if (exceedsHtmlLimits(html)) return fallbackText(html)

    const linkClass = options.linkClass ?? ''
    currentLinkClass = CLASS_LIST_PATTERN.test(linkClass) ? linkClass : ''
    try {
        return getPurifier().sanitize(html, config) as string
    } finally {
        currentLinkClass = ''
    }
}

/** Splits text into text nodes and links for each bare http(s) URL. */
function linkifyTextNode(node: Text): void {
    const text = node.data
    const matches = [...text.matchAll(TEXT_URL_PATTERN)]
    if (matches.length === 0) return

    const fragment = document.createDocumentFragment()
    let last = 0
    for (const match of matches) {
        const start = match.index ?? 0
        if (start > last) fragment.append(text.slice(last, start))

        const link = document.createElement('a')
        link.setAttribute('href', match[0])
        link.setAttribute('target', '_blank')
        link.textContent = match[0]
        fragment.append(link)
        last = start + match[0].length
    }
    if (last < text.length) fragment.append(text.slice(last))

    node.replaceWith(fragment)
}

/** `sanitizeHtml`, then turns bare http(s) URLs outside of existing links into links that open in a new tab. */
export function sanitizeHtmlWithLinks(html: unknown, options: SanitizeHtmlOptions = {}): string {
    const clean = sanitizeHtml(html)
    if (clean === '') return ''

    // a <template> is inert: nothing in it loads or runs while it is parsed
    const template = document.createElement('template')
    template.innerHTML = clean

    const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT)
    const textNodes: Text[] = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.parentElement?.closest('a')) textNodes.push(node as Text)
    }
    textNodes.forEach(linkifyTextNode)

    // sanitised once more: the result is what gets rendered, so it goes through the same profile and link hook
    return sanitizeHtml(template.innerHTML, options)
}

export interface TextToHtmlOptions extends SanitizeHtmlOptions {
    /** turn line breaks into `<br>`; leave off where the element keeps them with `white-space: pre-line` */
    breaks?: boolean
}

/** Plain text to HTML: everything is escaped, bare http(s) URLs become links and line breaks become `<br>`. */
export function textToHtml(text: unknown, options: TextToHtmlOptions = {}): string {
    if (typeof text !== 'string' || text === '') return ''
    if (text.length > MAX_HTML_LENGTH) return fallbackText(text)

    let html = ''
    let last = 0
    for (const match of text.matchAll(TEXT_URL_PATTERN)) {
        const start = match.index ?? 0
        const url = escapeHtml(match[0])
        html += escapeHtml(text.slice(last, start)) + `<a href="${url}" target="_blank">${url}</a>`
        last = start + match[0].length
    }
    html += escapeHtml(text.slice(last))
    if (options.breaks ?? true) html = html.replace(/\r\n|\r|\n/g, '<br>')

    return sanitizeHtml(html, options)
}

// browsers ignore leading and trailing C0 control characters and spaces (code points up to U+0020) in a URL
const isUrlSpace = (text: string, index: number) => text.charCodeAt(index) <= 0x20

/** trims C0 controls and spaces from both ends in linear time (a regex with two anchored runs is quadratic) */
function trimUrl(url: string): string {
    let start = 0
    let end = url.length
    while (start < end && isUrlSpace(url, start)) start++
    while (end > start && isUrlSpace(url, end - 1)) end--
    return url.slice(start, end)
}

export interface SafeUrlOptions {
    /** also pass relative paths, queries and fragments (never protocol-relative URLs) */
    allowRelative?: boolean
    /** also pass these schemes, e.g. `['mailto:', 'tel:']` */
    schemes?: string[]
}

/** custom navigation links (.theme/navi.json): http(s), mail, phone and relative links */
export const NAVI_LINK_URL: SafeUrlOptions = { allowRelative: true, schemes: ['mailto:', 'tel:'] }

/**
 * Returns the URL when it is an absolute http(s) URL (or one of the extra schemes, or with `allowRelative` a relative
 * path), else undefined. For `href`, `src` and `window.open()` values that come from the server or config files.
 */
export function safeUrl(
    url: unknown,
    { allowRelative = false, schemes = [] }: SafeUrlOptions = {}
): string | undefined {
    if (typeof url !== 'string') return undefined

    const trimmed = trimUrl(url)
    if (trimmed === '') return undefined
    // browsers also drop tabs and line breaks anywhere in a URL
    const compact = trimmed.replace(/[\t\n\r]/g, '')

    if (/^https?:\/\//i.test(compact)) return trimmed
    const lower = compact.toLowerCase()
    if (schemes.some((scheme) => lower.startsWith(scheme.toLowerCase()))) return trimmed
    if (!allowRelative) return undefined

    // a relative path, a query or a fragment, but not a scheme (javascript:, data:) or a protocol-relative URL
    // (browsers read a backslash as a slash, so `/\host` is protocol-relative too)
    if (/^[a-z][a-z0-9+.-]*:/i.test(compact) || /^[\\/]{2}/.test(compact) || compact.startsWith('\\')) return undefined

    return trimmed
}
