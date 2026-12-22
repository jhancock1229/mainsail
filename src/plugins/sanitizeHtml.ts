import DOMPurify, { type Config, type DOMPurify as DOMPurifyInstance } from 'dompurify'

/**
 * The one place where server- or user-provided strings become HTML, enforced by scripts/checks/check-html-sinks.mjs.
 * SVG files go through `sanitizeSvg`.
 */

/** no images, media, forms, tables, styles or scripts */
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

/** `rel` and `class` are set by the link hook, never taken from the input */
export const ALLOWED_HTML_ATTRIBUTES = ['href', 'target', 'title']

/** no javascript:, data:, vbscript:, relative or protocol-relative URLs */
export const SAFE_URL_PATTERN = /^(?:https?:\/\/|mailto:)/i

const LINK_REL = 'noopener noreferrer'
const CLASS_LIST_PATTERN = /^[\w\s-]*$/
// trailing punctuation belongs to the sentence, not to the link
const TEXT_URL_PATTERN = /\bhttps?:\/\/[^\s<>"'`]*[^\s<>"'`.,;:!?)\]}]/gi

const htmlEntities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (char) => htmlEntities[char])

export interface SanitizeHtmlOptions {
    /** added to every link, e.g. `text-info` */
    linkClass?: string
}

const config: Config = {
    ALLOWED_TAGS: ALLOWED_HTML_TAGS,
    ALLOWED_ATTR: ALLOWED_HTML_ATTRIBUTES,
    ALLOWED_URI_REGEXP: SAFE_URL_PATTERN,
    // DOMPurify tests every other attribute value against ALLOWED_URI_REGEXP, but only href is a URL here
    ADD_URI_SAFE_ATTR: ['target', 'title'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    ALLOW_UNKNOWN_PROTOCOLS: false,
}

let purifier: DOMPurifyInstance | null = null
let currentLinkClass = ''

/** Its own instance: its link hook must not affect others. Created on first use: tests may have no DOM. */
function getPurifier(): DOMPurifyInstance {
    if (purifier) return purifier

    purifier = DOMPurify(window)
    purifier.addHook('afterSanitizeAttributes', (node) => {
        if (node.nodeName !== 'A') return

        const link = node as Element
        // a new browsing context is the only target the input may give
        if (link.hasAttribute('target') && link.getAttribute('target') !== '_blank') link.removeAttribute('target')
        link.setAttribute('rel', LINK_REL)
        if (currentLinkClass !== '') link.setAttribute('class', currentLinkClass)
    })

    return purifier
}

/** Returns an empty string for anything that is not a string. */
export function sanitizeHtml(html: unknown, options: SanitizeHtmlOptions = {}): string {
    if (typeof html !== 'string' || html === '') return ''

    const linkClass = options.linkClass ?? ''
    currentLinkClass = CLASS_LIST_PATTERN.test(linkClass) ? linkClass.trim() : ''
    try {
        return getPurifier().sanitize(html, config) as string
    } finally {
        currentLinkClass = ''
    }
}

/** The forbid lists below repeat what these leave out, so a later change here cannot let those through. */
export const CONSOLE_HTML_TAGS = ['a', 'b', 'br', 'code', 'em', 'i', 'span', 'strong', 'u']
export const CONSOLE_HTML_ATTRIBUTES = ['class', 'href']

/** The only classes allowed, on a `<span>`. Any other is dropped, so a message can never carry `command`. */
export const CONSOLE_COLOUR_CLASSES: ReadonlyMap<string, string> = new Map([
    ['text-success', 'text-success'],
    ['text-warning', 'text-warning'],
    ['text-error', 'text-error'],
    ['text-info', 'text-info'],
    ['text-primary', 'text-primary'],
    ['text-secondary', 'text-secondary'],
    ['text-disabled', 'text-disabled'],
])

/** dropped, but their text stays, separated by line breaks */
const CONSOLE_BLOCK_TAGS = new Set(
    'address article aside blockquote dd details div dl dt figcaption figure footer h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section summary table tbody tfoot thead tr ul'.split(
        ' '
    )
)
/** separated by a space */
const CONSOLE_CELL_TAGS = new Set(['td', 'th'])

/** not a line break and not whitespace only */
const hasContent = (node: Node | null): boolean =>
    node !== null && node.nodeName !== 'BR' && !(node.nodeType === Node.TEXT_NODE && node.textContent?.trim() === '')

const consoleConfig: Config = {
    ALLOWED_TAGS: CONSOLE_HTML_TAGS,
    ALLOWED_ATTR: CONSOLE_HTML_ATTRIBUTES,
    ALLOWED_URI_REGEXP: SAFE_URL_PATTERN,
    FORBID_TAGS: [
        'audio',
        'base',
        'button',
        'embed',
        'form',
        'iframe',
        'img',
        'input',
        'link',
        'math',
        'meta',
        'object',
        'select',
        'style',
        'svg',
        'textarea',
        'video',
    ],
    // `class="command"` makes a link fill the console input, so the hook below filters every class
    FORBID_ATTR: ['id', 'style'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    ALLOW_UNKNOWN_PROTOCOLS: false,
}

let consolePurifier: DOMPurifyInstance | null = null

/** Its own instance: the hooks apply to the console profile only. */
function getConsolePurifier(): DOMPurifyInstance {
    if (consolePurifier) return consolePurifier

    consolePurifier = DOMPurify(window)
    // runs before a block element is removed; only adds new <br> elements or spaces
    consolePurifier.addHook('uponSanitizeElement', (node, data) => {
        const tag = data.tagName
        const parent = node.parentNode
        if (!parent || (!CONSOLE_BLOCK_TAGS.has(tag) && !CONSOLE_CELL_TAGS.has(tag))) return

        // the document DOMPurify parses into
        const doc = node.ownerDocument ?? document
        const separator = () => (CONSOLE_CELL_TAGS.has(tag) ? doc.createTextNode(' ') : doc.createElement('br'))
        if (hasContent(node.previousSibling)) parent.insertBefore(separator(), node)
        // an <hr> has no text: one line break is enough
        if (tag !== 'hr' && hasContent(node.nextSibling)) parent.insertBefore(separator(), node.nextSibling)
    })
    consolePurifier.addHook('uponSanitizeAttribute', (node, data) => {
        if (data.attrName !== 'class') return

        const classes =
            node.nodeName === 'SPAN'
                ? data.attrValue
                      .split(/\s+/)
                      .map((token) => CONSOLE_COLOUR_CLASSES.get(token))
                      .filter((token, index, list) => token !== undefined && list.indexOf(token) === index)
                : []
        if (classes.length === 0) data.keepAttr = false
        else data.attrValue = classes.join(' ')
    })
    consolePurifier.addHook('afterSanitizeAttributes', (node) => {
        if (node.nodeName !== 'A' || !(node as Element).hasAttribute('href')) return

        node.setAttribute('target', '_blank')
        node.setAttribute('rel', LINK_REL)
    })

    return consolePurifier
}

export interface ConsoleHtmlOptions {
    /** words in the clean text that become links, which fill the console input when clicked */
    commands?: string[]
    /** added next to `command`, e.g. `text-primary` */
    commandClass?: string
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Command links are added after sanitising, from the clean text. */
export function sanitizeConsoleHtml(html: unknown, options: ConsoleHtmlOptions = {}): string {
    if (typeof html !== 'string' || html === '') return ''

    const clean = getConsolePurifier().sanitize(html, consoleConfig) as string
    const commands = [...new Set(options.commands ?? [])].filter((command) => command !== '')
    if (commands.length === 0) return clean

    // longest first, so a command is not cut short by another that starts the same way
    const alternatives = commands.sort((a, b) => b.length - a.length).map(escapeRegExp)
    // a whole word only (group 1 is what comes before it); no lookbehind, which older Safari versions lack
    const pattern = new RegExp(`(^|\\W)(${alternatives.join('|')})(?!\\w)`, 'g')
    const commandClass = options.commandClass ?? ''
    const linkClass = ['command', CLASS_LIST_PATTERN.test(commandClass) ? commandClass.trim() : ''].join(' ').trim()

    // a <template> is inert: nothing in it loads or runs while it is parsed
    const template = document.createElement('template')
    template.innerHTML = clean

    const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT)
    const textNodes: Text[] = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.parentElement?.closest('a')) textNodes.push(node as Text)
    }
    for (const node of textNodes) {
        const text = node.data
        const matches = [...text.matchAll(pattern)]
        if (matches.length === 0) continue

        const fragment = document.createDocumentFragment()
        let last = 0
        for (const match of matches) {
            const start = (match.index ?? 0) + match[1].length
            if (start > last) fragment.append(text.slice(last, start))

            const link = document.createElement('a')
            link.className = linkClass
            link.textContent = match[2]
            fragment.append(link)
            last = start + match[2].length
        }
        if (last < text.length) fragment.append(text.slice(last))
        node.replaceWith(fragment)
    }

    return template.innerHTML
}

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

/** Bare http(s) URLs outside of existing links become links that open in a new tab. */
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

    // sanitised once more, because this result is what gets rendered
    return sanitizeHtml(template.innerHTML, options)
}

export interface TextToHtmlOptions extends SanitizeHtmlOptions {
    /** line breaks become `<br>`; turn off where the element has `white-space: pre-line` */
    breaks?: boolean
}

/** Escapes everything and links bare http(s) URLs. */
export function textToHtml(text: unknown, options: TextToHtmlOptions = {}): string {
    if (typeof text !== 'string' || text === '') return ''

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

/**
 * Undefined unless the URL is absolute http(s) or, with `allowRelative`, a relative path. For `href`, `src` and
 * `window.open()` values from the server or config files.
 */
export function safeUrl(url: unknown, { allowRelative = false }: { allowRelative?: boolean } = {}): string | undefined {
    if (typeof url !== 'string') return undefined

    // browsers ignore leading/trailing control characters and spaces and tabs/newlines anywhere in a URL
    // eslint-disable-next-line no-control-regex
    const trimmed = url.replace(/^[\u0000- ]+|[\u0000- ]+$/g, '')
    if (trimmed === '') return undefined
    const compact = trimmed.replace(/[\t\n\r]/g, '')

    if (/^https?:\/\//i.test(compact)) return trimmed
    if (!allowRelative) return undefined

    // not a scheme (javascript:, data:) or a protocol-relative URL; browsers read a backslash as a slash
    if (/^[a-z][a-z0-9+.-]*:/i.test(compact) || /^[\\/]{2}/.test(compact) || compact.startsWith('\\')) return undefined

    return trimmed
}
