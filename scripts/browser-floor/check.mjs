#!/usr/bin/env node
// Browser floor gate: checks the build output in dist/ against the Safari 13 / iOS 13 floor.
//
//   1. Syntax: parses every dist/assets/*.js with acorn and fails on syntax Safari 13 cannot parse.
//   2. APIs: fails on a use of a built-in Safari 13 lacks (apis.json) unless the core-js polyfill chunk installs it
//      (checked by running that chunk in jsdom after deleting the APIs there) or allowed-apis.json names the
//      guard that keeps it safe.
//   3. CSS: runs doiuse over dist/assets/*.css for the floor and fails when a feature is used more often than
//      css-baseline.json allows. Lower counts pass and are reported, so the baseline can be lowered.
//
//   npm run build && npm run check:browser-floor
//   node scripts/browser-floor/check.mjs [--dist dist] [--write-baseline] [--verbose]
import fs from 'node:fs'
import path from 'node:path'
import * as acorn from 'acorn'
import * as walk from 'acorn-walk'
import postcss from 'postcss'
import doiuse from 'doiuse'
import { JSDOM } from 'jsdom'

const here = path.dirname(new URL(import.meta.url).pathname)
const args = process.argv.slice(2)
const distArg = args.indexOf('--dist')
const dist = path.resolve(distArg >= 0 ? args[distArg + 1] : 'dist')
const writeBaseline = args.includes('--write-baseline')
const verbose = args.includes('--verbose')

const FLOOR = ['safari >= 13', 'ios_saf >= 13']
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(here, name), 'utf8'))

const assets = path.join(dist, 'assets')
if (!fs.existsSync(assets)) {
    console.error(`browser-floor: ${assets} does not exist. Run \`npm run build\` first.`)
    process.exit(2)
}
const files = fs.readdirSync(assets).sort()
const jsFiles = files.filter((f) => f.endsWith('.js'))
const cssFiles = files.filter((f) => f.endsWith('.css'))
const failures = []

// ---------------------------------------------------------------------------------------------------------------
// 1. Syntax newer than Safari 13 (first Safari version in brackets)
// ---------------------------------------------------------------------------------------------------------------
function syntaxFindings(ast) {
    const found = []
    const add = (node, what) => found.push({ pos: node.start, what })
    walk.ancestor(ast, {
        ChainExpression: (n) => add(n, 'optional chaining ?. (13.1)'),
        LogicalExpression: (n) => n.operator === '??' && add(n, 'nullish coalescing ?? (13.1)'),
        AssignmentExpression: (n) =>
            ['&&=', '||=', '??='].includes(n.operator) && add(n, `logical assignment ${n.operator} (14)`),
        PropertyDefinition: (n) => add(n, 'class field (14)'),
        PrivateIdentifier: (n) => add(n, 'private name # (14.1)'),
        StaticBlock: (n) => add(n, 'class static block (16.4)'),
        ImportExpression: (n) => n.options && add(n, 'import attributes (17.2)'),
        ImportDeclaration: (n) => n.attributes?.length && add(n, 'import attributes (17.2)'),
        Literal: (n) => {
            if (typeof n.bigint === 'string') add(n, 'BigInt literal (14)')
            if (n.regex) {
                if (/\(\?<[=!]/.test(n.regex.pattern)) add(n, 'regex lookbehind (16.4)')
                if (/[dv]/.test(n.regex.flags)) add(n, `regex flag /${n.regex.flags} (15 or later)`)
            }
        },
        AwaitExpression: (n, _state, ancestors) => {
            if (!ancestors.some((a) => /Function/.test(a.type))) add(n, 'top-level await (15)')
        },
        ForOfStatement: (n, _state, ancestors) => {
            if (n.await && !ancestors.some((a) => /Function/.test(a.type))) add(n, 'top-level for await (15)')
        },
    })
    return found
}

const asts = new Map()
for (const file of jsFiles) {
    const source = fs.readFileSync(path.join(assets, file), 'utf8')
    let ast
    try {
        ast = acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module' })
    } catch (error) {
        failures.push(`syntax: ${file} cannot be parsed: ${error.message}`)
        continue
    }
    asts.set(file, { ast, source })
    for (const { pos, what } of syntaxFindings(ast)) {
        failures.push(`syntax: ${file}:${pos} ${what}: ${JSON.stringify(source.slice(pos, pos + 60))}`)
    }
}
console.log(`browser-floor: syntax checked in ${asts.size} of ${jsFiles.length} JS files`)

// ---------------------------------------------------------------------------------------------------------------
// 2. Built-ins Safari 13 lacks
// ---------------------------------------------------------------------------------------------------------------
const apis = readJson('apis.json').apis
const allowed = readJson('allowed-apis.json').allowed

// Uses in the bundle. A "global" is an identifier that is read, not declared or used as a property key. A
// "method" is a non-computed member access, which also matches unrelated objects with a method of that name; the
// polyfill check below decides whether such a match matters. A "static" is `Object.member`.
function apiUses(ast) {
    const uses = new Map()
    const add = (name) => uses.set(name, (uses.get(name) ?? 0) + 1)
    const globals = new Set(apis.filter((a) => a.kind === 'global').map((a) => a.name))
    const methods = new Map(apis.filter((a) => a.kind === 'method').map((a) => [a.member, a.name]))
    const statics = new Map(apis.filter((a) => a.kind === 'static').map((a) => [`${a.object}.${a.member}`, a.name]))
    walk.fullAncestor(ast, (node, _state, ancestors) => {
        const parent = ancestors[ancestors.length - 2]
        if (node.type === 'Identifier' && globals.has(node.name)) {
            const isKey =
                parent &&
                ((parent.type === 'MemberExpression' && parent.property === node && !parent.computed) ||
                    (parent.type === 'Property' && parent.key === node && !parent.computed) ||
                    (parent.type === 'MethodDefinition' && parent.key === node))
            const isDeclaration =
                parent &&
                ((parent.type === 'VariableDeclarator' && parent.id === node) ||
                    (/Function/.test(parent.type) && (parent.id === node || parent.params.includes(node))))
            if (!isKey && !isDeclaration) add(node.name)
        }
        if (node.type === 'MemberExpression' && !node.computed && node.property.type === 'Identifier') {
            const member = node.property.name
            if (node.object.type === 'Identifier' && statics.has(`${node.object.name}.${member}`))
                add(statics.get(`${node.object.name}.${member}`))
            else if (methods.has(member)) add(methods.get(member))
        }
    })
    return uses
}

// the core-js chunk (@vitejs/plugin-legacy) is the polyfill itself: its references are feature tests
const polyfillFile = jsFiles.find((f) => /^polyfills-/.test(f))
const used = new Map()
for (const [file, { ast }] of asts) {
    if (file === polyfillFile) continue
    for (const [name, count] of apiUses(ast)) {
        const entry = used.get(name) ?? { count: 0, files: [] }
        entry.count += count
        entry.files.push(file)
        used.set(name, entry)
    }
}

// Which of the APIs does the core-js chunk install? Run it in a jsdom window with all of them deleted first.
const polyfilled = new Set()
if (!polyfillFile) failures.push('api: no polyfills-*.js chunk in the build (is @vitejs/plugin-legacy configured?)')
else {
    // jsdom gives the chunk a window with DOM globals in its own realm, so deleting built-ins does not touch Node's
    const { window } = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' })
    const run = (code) => window.eval(code)
    const exists = (api) => run(`(() => { try { return ${api.test} } catch (e) { return false } })()`)
    for (const api of apis) run(api.remove)
    const stillThere = apis.filter(exists).map((a) => a.name)
    if (stillThere.length) failures.push(`api: could not remove ${stillThere.join(', ')} in jsdom (fix apis.json)`)
    try {
        run(asts.get(polyfillFile).source)
    } catch (error) {
        failures.push(`api: ${polyfillFile} threw in jsdom: ${error.stack}`)
    }
    for (const api of apis) if (exists(api)) polyfilled.add(api.name)
    window.close()
}

const apiReport = []
for (const api of apis) {
    const use = used.get(api.name)
    if (!use) continue
    let status
    if (polyfilled.has(api.name)) status = 'polyfilled by core-js'
    else if (allowed[api.name]) status = `allowed: ${allowed[api.name]}`
    else {
        status = 'NOT POLYFILLED'
        failures.push(
            `api: ${api.name} (Safari ${api.since}) is used ${use.count}x in ${use.files.join(', ')}, is not ` +
                'polyfilled and has no entry in scripts/browser-floor/allowed-apis.json'
        )
    }
    apiReport.push(`  ${api.name.padEnd(32)} ${String(use.count).padStart(4)}x  ${status}`)
}
for (const name of Object.keys(allowed)) {
    if (!apis.some((a) => a.name === name)) failures.push(`api: allowed-apis.json names ${name}, which apis.json lacks`)
    else if (!used.has(name) || polyfilled.has(name))
        console.log(`browser-floor: allowed-apis.json entry ${name} is no longer needed`)
}
console.log(`browser-floor: Safari 13 APIs used in the build (${polyfilled.size} of ${apis.length} polyfilled):`)
console.log(apiReport.join('\n') || '  none')

// ---------------------------------------------------------------------------------------------------------------
// 3. CSS features (doiuse, caniuse data)
// ---------------------------------------------------------------------------------------------------------------
const counts = {}
for (const file of cssFiles) {
    const css = fs.readFileSync(path.join(assets, file), 'utf8')
    await postcss([
        doiuse({
            browsers: FLOOR,
            onFeatureUsage: (usage) => {
                counts[usage.feature] = (counts[usage.feature] ?? 0) + 1
                if (verbose) console.log(`  css ${file}: ${usage.message}`)
            },
        }),
    ]).process(css, { from: path.join(assets, file) })
}
const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)))
const baselineFile = path.join(here, 'css-baseline.json')

if (writeBaseline) {
    const previous = fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, 'utf8')) : null
    const data = { ...(previous?.note ? { note: previous.note } : {}), browsers: FLOOR, features: sorted }
    fs.writeFileSync(baselineFile, `${JSON.stringify(data, null, 4)}\n`)
    console.log(`browser-floor: wrote ${path.relative(process.cwd(), baselineFile)}`)
} else {
    const baseline = JSON.parse(fs.readFileSync(baselineFile, 'utf8')).features
    const rows = []
    for (const feature of new Set([...Object.keys(baseline), ...Object.keys(sorted)])) {
        const now = sorted[feature] ?? 0
        const allowedCount = baseline[feature] ?? 0
        const mark = now > allowedCount ? 'OVER' : now < allowedCount ? 'below' : ''
        rows.push(`  ${feature.padEnd(32)} ${String(now).padStart(5)} / ${String(allowedCount).padStart(5)} ${mark}`)
        if (now > allowedCount)
            failures.push(`css: ${feature} is used ${now}x, the baseline allows ${allowedCount}x (css-baseline.json)`)
    }
    console.log(`browser-floor: CSS features without full support on ${FLOOR.join(', ')} (now / baseline):`)
    console.log(rows.sort().join('\n'))
}

if (failures.length) {
    console.error(`\nbrowser-floor: ${failures.length} problem(s):`)
    for (const failure of failures) console.error(`  ${failure}`)
    process.exit(1)
}
console.log('browser-floor: ok')
