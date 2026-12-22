#!/usr/bin/env node
// Lists every place in src that turns a string into HTML: v-html (and :innerHTML) bindings, innerHTML/outerHTML
// assignments, insertAdjacentHTML, document.write, createContextualFragment, DOMParser.parseFromString, srcdoc
// bindings and direct imports of vue-toast-notification (whose toasts render their message with innerHTML).
// Each one must render the output of a sanitiser (src/plugins/sanitizeHtml.ts, src/plugins/sanitizeSvg.ts or
// DOMPurify) and be listed in REVIEWED below with what makes it safe. A new sink, or a listed one whose expression
// changed, fails the check: route the string through sanitizeHtml / textToHtml / escapeHtml and add it here.
//   node scripts/checks/check-html-sinks.mjs [path...]   (default: src)
// The exit code is 1 when anything is found.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from '@vue/compiler-sfc'

// file -> the sinks it may contain: `sink` is the kind, `expr` the bound expression or the assigned value (trimmed,
// up to the end of the line), `safe` says what sanitises it. The file must import a sanitiser (SANITISER_IMPORT), or
// `via` names the file that does the sanitising and imports one.
export const REVIEWED = {
    'src/components/TheUpdateDialog.vue': [
        { sink: 'v-html', expr: 'messageHtml(item.message)', safe: 'textToHtml (update-manager output as plain text)' },
    ],
    'src/components/console/ConsoleTableEntry.vue': [
        {
            sink: 'v-html',
            expr: 'event.formatMessage',
            safe: 'formatConsoleMessage (sanitizeConsoleHtml, strict console profile)',
            via: 'src/plugins/helpers.ts',
        },
    ],
    'src/components/dialogs/HistoryListPanelDetailMaintenance.vue': [
        { sink: 'v-html', expr: 'note', safe: 'sanitizeHtml (maintenance note)' },
    ],
    'src/components/dialogs/HistoryListPanelDetailMaintenanceHistoryEntry.vue': [
        { sink: 'v-html', expr: 'note', safe: 'sanitizeHtml (performed maintenance note)' },
    ],
    'src/components/dialogs/TheBedScrewsDialog.vue': [
        { sink: 'v-html', expr: 'descriptionHtml', safe: 'sanitizeHtml (translation with <b>)' },
    ],
    'src/components/inputs/MarkdownPreview.vue': [
        { sink: 'v-html', expr: 'renderedMarkdown', safe: 'DOMPurify with a Markdown profile' },
    ],
    'src/components/notifications/NotificationMenuEntry.vue': [
        { sink: 'v-html', expr: 'formatedText', safe: 'sanitizeHtmlWithLinks (announcements, warnings)' },
    ],
    'src/components/panels/History/HistoryListEntryJob.vue': [
        { sink: 'v-html', expr: 'noteHtml', safe: 'sanitizeHtml (job note)' },
        { sink: 'v-html', expr: 'outputHtml(col, item)', safe: 'escapeHtml (job and slicer metadata)' },
    ],
    'src/components/panels/Machine/ConfigFilesPanel.vue': [
        { sink: 'v-html', expr: 'dialogImage.item.svg', safe: 'sanitizeSvgMarkup (SVG file from the config dir)' },
    ],
    'src/components/panels/Machine/UpdatePanel/GitCommitsListDayCommit.vue': [
        { sink: 'v-html', expr: 'messageHtml', safe: 'textToHtml (commit message as plain text)' },
    ],
    'src/components/ui/InlineSvg.vue': [
        { sink: 'v-html', expr: 'markup', safe: 'sanitizeSvg (DOMPurify SVG profile)' },
    ],
    'src/plugins/codemirror/KlipperDocsTooltip.ts': [
        { sink: 'innerHTML', expr: 'sanitizeHtml(', safe: 'sanitizeHtml (translation with an escaped word)' },
    ],
    'src/plugins/sanitizeHtml.ts': [
        { sink: 'innerHTML', expr: 'clean', safe: 'output of sanitizeHtml, parsed into an inert <template>' },
    ],
    'src/plugins/sanitizeSvg.ts': [
        { sink: 'innerHTML', expr: 'clean', safe: 'output of DOMPurify, parsed into a detached element' },
    ],
    'src/plugins/toast.ts': [
        { sink: 'vue-toast-notification', expr: 'vue-toast-notification', safe: 'escapes text, sanitises HTML' },
    ],
}

export const SANITISER_IMPORT =
    /\bfrom\s+['"](?:@\/plugins\/sanitize(?:Html|Svg)|\.\/sanitize(?:Html|Svg)|dompurify)['"]/

const TEMPLATE_SINKS = [
    { sink: 'v-html', re: /\bv-html\s*=\s*(["'])([\s\S]*?)\1/g },
    { sink: 'v-html', re: /(?:^|\s)(?::|v-bind:)innerHTML\s*=\s*(["'])([\s\S]*?)\1/g },
    { sink: 'srcdoc', re: /(?:^|\s)(?::|v-bind:)?srcdoc\s*=\s*(["'])([\s\S]*?)\1/g },
]
const SCRIPT_SINKS = [
    { sink: 'innerHTML', re: /\.(?:inner|outer)HTML\s*\+?=(?!=)\s*([^\n;]*)/g },
    { sink: 'innerHTML', re: /\binnerHTML\s*:\s*([^\n,}]*)/g },
    { sink: 'insertAdjacentHTML', re: /\binsertAdjacentHTML\s*\(([^\n]*)/g },
    { sink: 'document.write', re: /\bdocument\.write(?:ln)?\s*\(([^\n]*)/g },
    { sink: 'createContextualFragment', re: /\bcreateContextualFragment\s*\(([^\n]*)/g },
    { sink: 'parseFromString', re: /\bparseFromString\s*\(([^\n]*)/g },
    { sink: 'srcdoc', re: /\.srcdoc\s*=(?!=)\s*([^\n;]*)/g },
    { sink: 'vue-toast-notification', re: /\bfrom\s+['"](vue-toast-notification)['"]/g },
]

const lineOf = (source, offset) => source.slice(0, offset).split('\n').length
// comments can mention a sink without being one
const stripComments = (code) =>
    code.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1')

function scan(code, offset, source, patterns) {
    const found = []
    for (const { sink, re } of patterns) {
        for (const match of code.matchAll(re)) {
            const expr = (match[2] ?? match[1] ?? '').trim()
            found.push({ line: lineOf(source, offset + match.index), sink, expr })
        }
    }
    return found
}

/** returns [{ line, sink, expr }] for every HTML sink in a .vue, .ts or .js source */
export function findSinks(source, file) {
    if (!file.endsWith('.vue')) return scan(stripComments(source), 0, source, SCRIPT_SINKS)

    const { descriptor } = parse(source, { filename: file })
    const found = []
    if (descriptor.template) {
        const template = descriptor.template.content.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
        found.push(...scan(template, descriptor.template.loc.start.offset, source, TEMPLATE_SINKS))
    }
    for (const script of [descriptor.script, descriptor.scriptSetup].filter(Boolean)) {
        found.push(...scan(stripComments(script.content), script.loc.start.offset, source, SCRIPT_SINKS))
    }
    return found
}

// an expression ending in "(" names a call whose arguments continue on the next lines
const matches = (sink, entry) =>
    entry.sink === sink.sink && (entry.expr.endsWith('(') ? sink.expr.startsWith(entry.expr) : sink.expr === entry.expr)

/**
 * checks every .vue, .ts and .js file under the paths; returns [{ file, line, message }]
 * @param {string[]} targets
 * @param {Record<string, { sink: string, expr: string, safe: string, via?: string }[]>} [reviewed]
 */
export function checkPaths(targets, reviewed = REVIEWED) {
    const findings = []
    const files = targets.flatMap(walk).sort()
    const seen = new Set()

    for (const file of files) {
        const key = file.split(path.sep).join('/')
        const entries = reviewed[key] ?? []
        const source = fs.readFileSync(file, 'utf8')
        for (const sink of findSinks(source, file)) {
            const entry = entries.find((candidate) => matches(sink, candidate))
            if (entry) {
                seen.add(entry)
                const sanitiser = entry.via ? readIfExists(entry.via) : source
                if (!SANITISER_IMPORT.test(sanitiser))
                    findings.push({
                        file,
                        line: sink.line,
                        message: `${sink.sink} "${sink.expr}": ${entry.via ?? 'the file'} imports no sanitiser`,
                    })
                continue
            }
            findings.push({
                file,
                line: sink.line,
                message:
                    `unreviewed ${sink.sink} "${sink.expr}": render the output of sanitizeHtml, textToHtml or ` +
                    `escapeHtml (src/plugins/sanitizeHtml.ts) and list it in REVIEWED in this script`,
            })
        }
    }
    for (const [file, entries] of Object.entries(reviewed)) {
        if (!files.some((f) => f.split(path.sep).join('/') === file)) continue
        for (const entry of entries.filter((candidate) => !seen.has(candidate)))
            findings.push({ file, line: 1, message: `${entry.sink} "${entry.expr}" is gone: remove it from REVIEWED` })
    }

    return findings
}

const readIfExists = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')

function walk(target) {
    const stat = fs.statSync(target)
    if (stat.isFile()) return /\.(vue|ts|js|mjs)$/.test(target) && !target.endsWith('.d.ts') ? [target] : []

    return fs
        .readdirSync(target)
        .filter((name) => !name.startsWith('.') && name !== 'node_modules')
        .flatMap((name) => walk(path.join(target, name)))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const targets = process.argv.length > 2 ? process.argv.slice(2) : ['src']
    const findings = checkPaths(targets)
    for (const finding of findings) console.log(`${finding.file}:${finding.line}  ${finding.message}`)
    const count = findings.length
    if (count) {
        console.log(`\n${count} unreviewed HTML sink(s)`)
        process.exit(1)
    }
    console.log('check-html-sinks: every HTML sink renders sanitised output')
}
