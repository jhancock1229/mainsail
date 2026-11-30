// Shared helpers for the Vue 3 codemods (migration plan, phase A5).
// Templates are parsed with vue-eslint-parser, script blocks with the TypeScript compiler API.
// Every codemod is a pure function (source, options) => { output, report } so it can be tested
// with fixtures and is idempotent.
import { parse as parseVue } from 'vue-eslint-parser'

/**
 * @typedef {{ file: string, line: number, rule: string, severity: 'manual' | 'info', message: string }} ReportEntry
 * @typedef {{ start: number, end: number, text: string }} Edit
 */

/** Apply non-overlapping edits. Throws on overlap so a bug cannot corrupt a file silently. */
export function applyEdits(source, edits) {
    const sorted = [...edits].sort((a, b) => a.start - b.start || a.end - b.end)
    for (let i = 1; i < sorted.length; i++) {
        if (sorted[i].start < sorted[i - 1].end) {
            throw new Error(`Overlapping edits at ${sorted[i - 1].start}-${sorted[i - 1].end} and ${sorted[i].start}`)
        }
    }
    let out = source
    for (const edit of sorted.reverse()) out = out.slice(0, edit.start) + edit.text + out.slice(edit.end)
    return out
}

export function lineOf(source, offset) {
    let line = 1
    for (let i = 0; i < offset && i < source.length; i++) if (source.charCodeAt(i) === 10) line++
    return line
}

export function makeReporter(file, source) {
    /** @type {ReportEntry[]} */
    const entries = []
    return {
        entries,
        manual: (offset, rule, message) =>
            entries.push({ file, line: lineOf(source, offset), rule, severity: 'manual', message }),
        info: (offset, rule, message) =>
            entries.push({ file, line: lineOf(source, offset), rule, severity: 'info', message }),
    }
}

/** Script blocks of a .vue file: start/end is the content range, attrs the opening tag attributes. */
export function findScriptBlocks(source) {
    const blocks = []
    const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/g
    let m
    while ((m = re.exec(source))) {
        const start = m.index + m[0].indexOf('>') + 1
        blocks.push({ start, end: start + m[2].length, attrs: m[1] ?? '', content: m[2] })
    }
    return blocks
}

/** Replace the content of script blocks by spaces (newlines kept) so offsets stay valid for the template parser. */
function blankScripts(source) {
    return source.replace(
        /(<script(?:\s[^>]*)?>)([\s\S]*?)(<\/script>)/g,
        (_m, a, b, c) => a + b.replace(/[^\n]/g, ' ') + c
    )
}

/** Parse the template of a .vue file. Returns the root VElement (the <template> tag) or null. */
export function parseTemplate(source) {
    const ast = parseVue(blankScripts(source), { sourceType: 'module', ecmaVersion: 'latest' })
    return ast.templateBody ?? null
}

/** Depth-first walk over elements. visit(element, ancestors) */
export function walkElements(root, visit, ancestors = []) {
    if (!root) return
    visit(root, ancestors)
    for (const child of root.children) {
        if (child.type === 'VElement') walkElements(child, visit, [...ancestors, root])
    }
}

export function attrInfo(attr) {
    if (!attr.directive) return { directive: false, name: attr.key.rawName ?? attr.key.name, modifiers: [] }
    const dir = attr.key.name.name
    const arg = attr.key.argument
    return {
        directive: true,
        dir,
        arg: arg ? (arg.rawName ?? arg.name ?? null) : null,
        dynamicArg: !!arg && arg.type === 'VExpressionContainer',
        modifiers: attr.key.modifiers.map((m) => m.name),
    }
}

/** Value text of an attribute without the surrounding quotes, or null for a bare attribute. */
export function valueText(source, attr) {
    if (!attr.value) return null
    return source.slice(attr.value.range[0] + 1, attr.value.range[1] - 1)
}

/** Range to delete so that removing an attribute leaves no stray blank space or empty line. */
export function attrRemovalRange(source, attr) {
    let start = attr.range[0]
    while (start > 0 && (source[start - 1] === ' ' || source[start - 1] === '\t')) start--
    if (start > 0 && source[start - 1] === '\n') {
        let end = attr.range[1]
        while (end < source.length && (source[end] === ' ' || source[end] === '\t')) end++
        if (source[end] === '\n') return [start, end + 1]
    }
    return [start, attr.range[1]]
}

/** Normalise a tag so <VBtn> and <v-btn> compare equal. */
export function kebab(tag) {
    return tag
        .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
        .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
        .toLowerCase()
}

/** Run a script transform over every <script> block of a .vue file, or over a whole .ts/.js file. */
export function mapScript(source, file, fn) {
    if (!file.endsWith('.vue')) return fn(source, 0)
    const edits = []
    for (const block of findScriptBlocks(source)) {
        const out = fn(block.content, block.start)
        if (out !== block.content) edits.push({ start: block.start, end: block.end, text: out })
    }
    return applyEdits(source, edits)
}
