#!/usr/bin/env node
// Lists Vuetify 2 classes and selectors that Vuetify 3 no longer styles, so the element silently loses its
// colour, typography or grid layout. eslint-plugin-vuetify only sees static class attributes in templates;
// this also reads :class bindings, classes built in script, HTML strings and <style> selectors.
//   node scripts/checks/check-vue2-classes.mjs [path...]   (default: src)
// The exit code is 1 when anything is found.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from '@vue/compiler-sfc'

// colour helpers: red--text, primary--text, text--primary, text--disabled (Vuetify 3: text-red, text-primary,
// text-high-emphasis, text-disabled ...). Unambiguous, so they are matched anywhere in the file.
const COLOR_RE = /(?<![\w-])(?:[a-z]+(?:-[a-z0-9]+)*--text|text--[a-z]+(?:-[a-z0-9]+)*)(?![\w-])/g

// tokens that are only Vuetify 2 classes: matched in any quoted string or class list
const UNAMBIGUOUS_TOKENS = [
    [/^(?:subtitle-[12]|body-[12]|display-[1-4])$/, 'typography', 'use text-subtitle-*, text-body-*, text-h*'],
    [/^col-(?:(?:sm|md|lg|xl)-)?(?:\d{1,2}|auto)$/, 'grid', 'use <v-col cols/sm/md/lg/xl> props or v-col-* classes'],
    [/^no-gutters$/, 'grid', 'use the no-gutters prop on <v-row>'],
]
// tokens that are ordinary words too: matched only where they are used as a class
const CLASS_ONLY_TOKENS = [
    [/^(?:caption|headline|title|overline)$/, 'typography', 'use text-caption, text-h5, text-h6, text-overline'],
    [/^(?:row|col)$/, 'grid', 'use <v-row>/<v-col> or the v-row/v-col classes'],
    [/^(?:shrink|grow)$/, 'grid', 'use flex-shrink-1 flex-grow-0 / flex-grow-1'],
    [/^(?:v-label--active|v-list-item-group|v-subheader)$/, 'vuetify2-internal', 'Vuetify 2 component class'],
]
const TOKEN_RULES = [...UNAMBIGUOUS_TOKENS, ...CLASS_ONLY_TOKENS]

const STYLE_RULES = [
    {
        rule: 'deep-selector',
        re: /::v-deep\b|\/deep\/|>>>/g,
        message: '::v-deep / /deep/ / >>> (use :deep())',
    },
    {
        rule: 'grid',
        re: /\.(?:row|col|no-gutters|col-(?:(?:sm|md|lg|xl)-)?(?:\d{1,2}|auto))(?![\w-])|\[class\*=['"]?col-['"]?\]/g,
        message: 'Vuetify 2 grid selector (.row, .col, .col-*): Vuetify 3 uses .v-row / .v-col / .v-col-*',
    },
    {
        rule: 'typography',
        re: /\.(?:subtitle-[12]|body-[12]|display-[1-4]|caption|headline|overline)(?![\w-])/g,
        message: 'Vuetify 2 typography selector (.subtitle-1, .caption ...): Vuetify 3 uses .text-*',
    },
]

const lineOf = (source, offset) => source.slice(0, offset).split('\n').length

/** returns [{ kind: 'template'|'script'|'style', start, text }] */
export function regionsOf(source, file) {
    if (file.endsWith('.vue')) {
        const { descriptor } = parse(source, { filename: file })
        const out = []
        if (descriptor.template)
            out.push({
                kind: 'template',
                start: descriptor.template.loc.start.offset,
                text: descriptor.template.content,
            })
        for (const block of [descriptor.script, descriptor.scriptSetup])
            if (block) out.push({ kind: 'script', start: block.loc.start.offset, text: block.content })
        for (const block of descriptor.styles)
            out.push({ kind: 'style', start: block.loc.start.offset, text: block.content })
        return out
    }
    if (/\.(?:css|scss)$/.test(file)) return [{ kind: 'style', start: 0, text: source }]
    return [{ kind: 'script', start: 0, text: source }]
}

const stripComments = (text, kind) => {
    const blank = (m) => m.replace(/[^\n]/g, ' ')
    if (kind === 'style') return text.replace(/\/\*[\s\S]*?\*\//g, blank)
    if (kind === 'template') return text.replace(/<!--[\s\S]*?-->/g, blank)
    return text
        .replace(/\/\*[\s\S]*?\*\//g, blank)
        .replace(/(^|[^:\\'"`])\/\/[^\n]*/g, (m, p) => p + blank(m.slice(p.length)))
}

/** class lists used as classes: class="..." (also inside HTML strings) and string literals of :class bindings */
function classLists(text, kind) {
    const lists = []
    for (const m of text.matchAll(/(?<![\w:.-])class\s*=\s*(\\?["'])([\s\S]*?)\1/g))
        lists.push({ index: m.index + m[0].indexOf(m[2]), value: m[2] })
    if (kind === 'template') {
        for (const m of text.matchAll(/(?:(?<![\w-]):|v-bind:)class\s*=\s*"([^"]*)"/g)) {
            const base = m.index + m[0].indexOf(m[1])
            for (const s of m[1].matchAll(/'([^']*)'|`([^`]*)`/g))
                lists.push({ index: base + s.index + 1, value: (s[1] ?? s[2]).replace(/\$\{[^}]*\}/g, ' ') })
        }
    }
    return lists
}

/** every quoted string literal (for the unambiguous tokens) */
function stringLiterals(text) {
    const out = []
    for (const m of text.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g))
        out.push({ index: m.index + 1, value: (m[1] ?? m[2] ?? m[3]).replace(/\$\{[^}]*\}/g, ' ') })
    return out
}

function tokens(value) {
    const out = []
    for (const m of value.matchAll(/[^\s'"`{}:,]+/g)) out.push({ index: m.index, token: m[0] })
    return out
}

/**
 * Checks one file's source. `allowed` holds class names the project defines itself (for example
 * .text--filament), which are not Vuetify leftovers.
 */
export function checkSource(source, file, allowed = new Set()) {
    const found = []
    const seen = new Set()
    const add = (offset, rule, message, text) => {
        const line = lineOf(source, offset)
        const key = `${line}:${rule}:${text}`
        if (seen.has(key)) return
        seen.add(key)
        found.push({ file, line, rule, message, text })
    }

    for (const region of regionsOf(source, file)) {
        const text = stripComments(region.text, region.kind)
        const at = (i) => region.start + i

        for (const m of text.matchAll(COLOR_RE)) {
            if (allowed.has(m[0])) continue
            // a CSS custom property such as var(--x--text) is not a class
            if (text[m.index - 1] === '-' || text.slice(m.index - 2, m.index) === '--') continue
            add(at(m.index), 'color', 'Vuetify 2 colour class (use text-<color>, text-disabled, text-*-emphasis)', m[0])
        }

        if (region.kind === 'style') {
            for (const { rule, re, message } of STYLE_RULES)
                for (const m of text.matchAll(re)) add(at(m.index), rule, message, m[0])
            continue
        }

        for (const list of classLists(text, region.kind))
            for (const t of tokens(list.value))
                for (const [re, rule, hint] of TOKEN_RULES)
                    if (re.test(t.token) && !allowed.has(t.token))
                        add(at(list.index + t.index), rule, `Vuetify 2 class "${t.token}": ${hint}`, t.token)

        for (const lit of stringLiterals(text))
            for (const t of tokens(lit.value))
                for (const [re, rule, hint] of UNAMBIGUOUS_TOKENS)
                    if (re.test(t.token) && !allowed.has(t.token))
                        add(at(lit.index + t.index), rule, `Vuetify 2 class "${t.token}": ${hint}`, t.token)
    }
    return found.sort((a, b) => a.line - b.line)
}

/** class names that the project's own CSS defines and that would otherwise look like Vuetify 2 classes */
export function projectClasses(sources) {
    const allowed = new Set()
    for (const [file, source] of sources)
        for (const region of regionsOf(source, file))
            if (region.kind === 'style')
                for (const m of region.text.matchAll(/\.([a-z][\w-]*)/g)) if (m[1].match(COLOR_RE)) allowed.add(m[1])
    return allowed
}

const walk = (p) =>
    fs.statSync(p).isDirectory()
        ? fs.readdirSync(p, { withFileTypes: true }).flatMap((e) => walk(path.join(p, e.name)))
        : [p]

export function checkPaths(paths) {
    const files = paths.flatMap(walk).filter((f) => /\.(?:vue|ts|tsx|js|mjs|css|scss)$/.test(f))
    const sources = files.map((f) => [f, fs.readFileSync(f, 'utf8')])
    const allowed = projectClasses(sources)
    return { files: files.length, findings: sources.flatMap(([f, s]) => checkSource(s, f, allowed)) }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const paths = process.argv.slice(2)
    const { files, findings } = checkPaths(paths.length ? paths : ['src'])
    for (const f of findings)
        console.log(`${path.relative(process.cwd(), f.file)}:${f.line}  ${f.rule}  ${f.message}  [${f.text}]`)
    console.log(`\n${files} files, ${findings.length} Vuetify 2 class(es) or selector(s)`)
    process.exit(findings.length ? 1 : 0)
}
