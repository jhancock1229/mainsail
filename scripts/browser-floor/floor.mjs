// Browser floor gate (library): checks a build output directory against the Safari 15.4 / iOS 15.4 floor.
// check.mjs is the command line; tests/scripts/browserFloor.spec.ts runs this module against synthetic dist folders.
//
//   1. Syntax: parses every JS file of the build (dist/assets/*.js, dist/sw.js, dist/workbox-*.js) with acorn and
//      fails on syntax Safari 15.4 cannot parse, including regular expressions it cannot compile.
//   2. APIs: fails on a use of a built-in or web API Safari 15.4 lacks (apis.json) unless it is installed by
//      src/polyfills.ts or by a core-js chunk (polyfills-*.js, only present when @vitejs/plugin-legacy is added back;
//      both run in jsdom after deleting the APIs there), or
//      allowed-apis.json names the chunk, the number of uses and the guard that keeps them safe. Worker chunks
//      (dist/sw.js, workbox-*.js, *.worker-*.js and files passed to `new Worker()`) load neither polyfill, so
//      every use there needs an allow-list entry.
//   3. CSS: runs doiuse over dist/assets/*.css and dist/css/**/*.css (the theme files) for the floor and fails
//      when a feature is used more often than css-baseline.json allows. Lower counts pass and are reported.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as acorn from 'acorn'
import * as walk from 'acorn-walk'
import postcss from 'postcss'
import doiuse from 'doiuse'
import { JSDOM } from 'jsdom'

export const configDir = path.dirname(fileURLToPath(import.meta.url))
export const repoRoot = path.resolve(configDir, '../..')
export const FLOOR = ['safari >= 15.4', 'ios_saf >= 15.4']

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

/** `index-BxpVjRIx.js` -> `index`, `workbox-71725de1.js` -> `workbox`, `sw.js` -> `sw`. */
export const chunkName = (file) =>
    path
        .basename(file)
        .replace(/\.(m?js|css)$/, '')
        .replace(/-[A-Za-z0-9_-]{8}$/, '')

const listDir = (dir, filter) =>
    fs.existsSync(dir)
        ? fs
              .readdirSync(dir, { withFileTypes: true })
              .filter((entry) => entry.isFile() && filter(entry.name))
              .map((entry) => path.join(dir, entry.name))
              .sort()
        : []

const listTree = (dir, filter) => {
    if (!fs.existsSync(dir)) return []
    const out = []
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) out.push(...listTree(full, filter))
        else if (filter(entry.name)) out.push(full)
    }
    return out.sort()
}

// ---------------------------------------------------------------------------------------------------------------
// 1. Syntax newer than Safari 15.4 (first Safari version in brackets, from @mdn/browser-compat-data)
// ---------------------------------------------------------------------------------------------------------------
const REGEX_LOOKBEHIND = /\(\?<[=!]/
const REGEX_MODIFIERS = /\(\?(?:[a-z]+(?:-[a-z]*)?|-[a-z]+):/

/** Findings for one regular expression: its pattern as source text and its flags. */
function regexFindings(pattern, flags) {
    const what = []
    const source = pattern.replace(/\\./g, '') // an escaped parenthesis is not a group
    if (REGEX_LOOKBEHIND.test(source)) what.push('regex lookbehind (16.4)')
    if (flags.includes('v')) what.push('regex flag /v (17)')
    if (REGEX_MODIFIERS.test(source)) what.push('regex modifiers (?i:...) (18.2)')
    return what
}

export function syntaxFindings(ast) {
    const found = []
    const add = (node, what) => found.push({ pos: node.start, what })
    walk.ancestor(ast, {
        StaticBlock: (n) => add(n, 'class static block (16.4)'),
        ImportExpression: (n) => n.options && add(n, 'import attributes (17.2)'),
        ImportDeclaration: (n) => n.attributes?.length && add(n, 'import attributes (17.2)'),
        ExportNamedDeclaration: (n) => n.attributes?.length && add(n, 'import attributes (17.2)'),
        ExportAllDeclaration: (n) => n.attributes?.length && add(n, 'import attributes (17.2)'),
        Literal: (n) => {
            if (n.regex) for (const what of regexFindings(n.regex.pattern, n.regex.flags)) add(n, what)
        },
        // the build lowers a regex literal it cannot target to `new RegExp("...")`, which still throws at run time
        NewExpression: (n, _state, ancestors) => regexCall(n, ancestors, add),
        CallExpression: (n, _state, ancestors) => regexCall(n, ancestors, add),
    })
    return found
}

function regexCall(node, ancestors, add) {
    if (node.callee.type !== 'Identifier' || node.callee.name !== 'RegExp') return
    // `try { RegExp('(?<=1)') } catch {}` is a feature test (marked): the pattern is never needed
    if (ancestors.some((a, i) => a.type === 'TryStatement' && a.block === ancestors[i + 1])) return
    const [pattern, flags] = node.arguments
    if (pattern?.type !== 'Literal' || typeof pattern.value !== 'string') return
    const flagText = flags?.type === 'Literal' && typeof flags.value === 'string' ? flags.value : ''
    for (const what of regexFindings(pattern.value, flagText)) add(node, `${what} in RegExp()`)
}

export function parse(source) {
    try {
        return acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module' })
    } catch (moduleError) {
        // service worker and workbox files are classic scripts
        try {
            return acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'script' })
        } catch {
            throw moduleError
        }
    }
}

// ---------------------------------------------------------------------------------------------------------------
// 2. APIs Safari 15.4 lacks
// ---------------------------------------------------------------------------------------------------------------
const GLOBAL_OBJECTS = new Set(['window', 'self', 'globalThis', 'global'])

const propertyName = (node) =>
    !node.computed && node.property.type === 'Identifier'
        ? node.property.name
        : node.computed && node.property.type === 'Literal' && typeof node.property.value === 'string'
          ? node.property.value
          : null

/** `window.navigator.clipboard` -> ['navigator', 'clipboard']; null when the chain is not plain names. */
function memberPath(node) {
    const parts = []
    let current = node
    while (current.type === 'MemberExpression') {
        const name = propertyName(current)
        if (name === null) return null
        parts.unshift(name)
        current = current.object
    }
    if (current.type !== 'Identifier') return null
    parts.unshift(current.name)
    while (parts.length > 1 && GLOBAL_OBJECTS.has(parts[0])) parts.shift()
    return parts
}

const literalString = (node) => {
    if (!node) return null
    if (node.type === 'Literal' && typeof node.value === 'string') return node.value
    if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis[0].value.cooked
    // new Worker(new URL('./x.js', import.meta.url))
    if (node.type === 'NewExpression' && node.callee.type === 'Identifier' && node.callee.name === 'URL')
        return literalString(node.arguments[0])
    return null
}

/**
 * Uses of the APIs in one AST. A "global" is an identifier that is read (not declared, not a property key), or a
 * property of window/self/globalThis. A "member" is a property access by name, which also matches unrelated objects
 * with a member of that name; the polyfill check decides whether such a match matters. A "static" is
 * `Object.member` (also through window/self/globalThis), a "constructor" is `new X()` or `class extends X`. The
 * operand of `typeof` is a feature test, not a use. Also returns the files passed to `new Worker()`.
 */
export function apiUses(ast, apis) {
    const uses = new Map()
    const workers = new Set()
    const add = (name) => uses.set(name, (uses.get(name) ?? 0) + 1)
    const globals = new Set(apis.filter((a) => a.kind === 'global').map((a) => a.name))
    const constructors = new Map(apis.filter((a) => a.kind === 'constructor').map((a) => [a.class, a.name]))
    const members = new Map()
    for (const api of apis.filter((a) => a.kind === 'member' || a.kind === 'method'))
        members.set(api.member, [...(members.get(api.member) ?? []), api])
    const statics = new Map(apis.filter((a) => a.kind === 'static').map((a) => [`${a.object}.${a.member}`, a.name]))

    walk.fullAncestor(ast, (node, _state, ancestors) => {
        const parent = ancestors[ancestors.length - 2]
        if (parent?.type === 'UnaryExpression' && parent.operator === 'typeof' && parent.argument === node) return

        if (node.type === 'Identifier' && globals.has(node.name)) {
            const isKey =
                parent &&
                ((parent.type === 'MemberExpression' && parent.property === node && !parent.computed) ||
                    ((parent.type === 'Property' ||
                        parent.type === 'MethodDefinition' ||
                        parent.type === 'PropertyDefinition') &&
                        parent.key === node &&
                        !parent.computed) ||
                    /Specifier$/.test(parent.type) ||
                    parent.type === 'LabeledStatement')
            const isDeclaration =
                parent &&
                ((parent.type === 'VariableDeclarator' && parent.id === node) ||
                    (/Function/.test(parent.type) && (parent.id === node || parent.params.includes(node))) ||
                    (/^Class/.test(parent.type) && parent.id === node))
            if (!isKey && !isDeclaration) add(node.name)
        }

        if (node.type === 'MemberExpression') {
            const pathParts = memberPath(node)
            if (pathParts?.length === 1 && globals.has(pathParts[0])) add(pathParts[0])
            if (pathParts?.length === 2 && statics.has(pathParts.join('.'))) add(statics.get(pathParts.join('.')))
            const member = propertyName(node)
            const isCallee = parent?.type === 'CallExpression' && parent.callee === node
            if (member !== null && members.has(member))
                for (const api of members.get(member)) if (isCallee || !api.call) add(api.name)
        }

        if (node.type === 'NewExpression' || /^Class/.test(node.type)) {
            const target = node.type === 'NewExpression' ? node.callee : node.superClass
            const pathParts = target && (target.type === 'Identifier' ? [target.name] : memberPath(target))
            if (pathParts?.length === 1 && constructors.has(pathParts[0])) add(constructors.get(pathParts[0]))
            if (
                node.type === 'NewExpression' &&
                pathParts?.length === 1 &&
                ['Worker', 'SharedWorker'].includes(pathParts[0])
            ) {
                const url = literalString(node.arguments[0])
                if (url) workers.add(path.basename(url.split(/[?#]/)[0]))
            }
        }
    })
    return { uses, workers }
}

/** Bundles src/polyfills.ts (the app's own polyfills, first import of src/main.ts) into a script for jsdom. */
async function bundleAppPolyfills(file) {
    const { rolldown } = await import('rolldown')
    const bundle = await rolldown({ input: file, platform: 'browser', logLevel: 'silent' })
    try {
        const { output } = await bundle.generate({ format: 'iife', name: '__browserFloorPolyfills' })
        return output[0].code
    } finally {
        await bundle.close()
    }
}

/**
 * Runs the check. Paths default to the repository's dist/ and the JSON files next to this module.
 * Returns { failures, lines } and never exits the process.
 */
export async function checkBrowserFloor(options = {}) {
    const {
        dist: distOption = path.join(repoRoot, 'dist'),
        apisFile = path.join(configDir, 'apis.json'),
        allowedFile = path.join(configDir, 'allowed-apis.json'),
        baselineFile = path.join(configDir, 'css-baseline.json'),
        appPolyfills = path.join(repoRoot, 'src/polyfills.ts'),
        mainEntry = path.join(repoRoot, 'src/main.ts'),
        writeBaseline = false,
        verbose = false,
    } = options
    const dist = path.resolve(distOption)
    const failures = []
    const lines = []
    const log = (line) => lines.push(line)

    const assets = path.join(dist, 'assets')
    if (!fs.existsSync(assets)) {
        failures.push(`setup: ${assets} does not exist. Run \`npm run build\` first.`)
        return { failures, lines, missingDist: true }
    }
    const isJs = (name) => /\.m?js$/.test(name)
    const jsFiles = [
        ...listDir(assets, isJs),
        ...listDir(dist, (name) => name === 'sw.js' || /^workbox-.*\.js$/.test(name)),
    ]
    const cssFiles = [
        ...listDir(assets, (name) => name.endsWith('.css')),
        ...listTree(path.join(dist, 'css'), (name) => name.endsWith('.css')),
    ]
    const rel = (file) => path.relative(dist, file)

    // ---- 1. syntax
    const asts = new Map()
    for (const file of jsFiles) {
        const source = fs.readFileSync(file, 'utf8')
        let ast
        try {
            ast = parse(source)
        } catch (error) {
            failures.push(`syntax: ${rel(file)} cannot be parsed: ${error.message}`)
            continue
        }
        asts.set(file, { ast, source })
        for (const { pos, what } of syntaxFindings(ast)) {
            failures.push(`syntax: ${rel(file)}:${pos} ${what}: ${JSON.stringify(source.slice(pos, pos + 60))}`)
        }
    }
    log(`browser-floor: syntax checked in ${asts.size} of ${jsFiles.length} JS files`)

    // ---- 2. APIs
    const apis = readJson(apisFile).apis
    const allowedList = readJson(allowedFile).allowed
    const polyfillFile = jsFiles.find((f) => /^polyfills-/.test(path.basename(f)))

    const perFile = new Map()
    const workerNames = new Set()
    for (const [file, { ast }] of asts) {
        // the core-js chunk (@vitejs/plugin-legacy) is the polyfill itself: its references are feature tests
        if (file === polyfillFile) continue
        const { uses, workers } = apiUses(ast, apis)
        perFile.set(file, uses)
        for (const worker of workers) workerNames.add(worker)
    }
    const isWorker = (file) => {
        const name = path.basename(file)
        return path.dirname(file) === dist || /\.worker-[A-Za-z0-9_-]{8}\.m?js$/.test(name) || workerNames.has(name)
    }

    if (mainEntry && fs.existsSync(mainEntry) && appPolyfills) {
        const firstImport = fs.readFileSync(mainEntry, 'utf8').match(/^\s*import\s+(?:[^'"]*from\s+)?['"]([^'"]+)['"]/m)
        const expected = path.basename(appPolyfills).replace(/\.ts$/, '')
        if (!firstImport || path.basename(firstImport[1]).replace(/\.ts$/, '') !== expected)
            failures.push(`api: the first import of ${path.relative(repoRoot, mainEntry)} must be ${expected}`)
    }

    // Which APIs do the core-js chunk and src/polyfills.ts install? Run them in a jsdom window with all APIs
    // deleted first. jsdom gives them a window in its own realm, so deleting built-ins does not touch Node's.
    const byCoreJs = new Set()
    const byApp = new Set()
    {
        const { window } = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' })
        const run = (code) => window.eval(code)
        const exists = (api) => run(`(() => { try { return ${api.test} } catch (e) { return false } })()`)
        for (const api of apis) {
            try {
                run(api.remove)
            } catch (error) {
                failures.push(`api: removing ${api.name} in jsdom threw: ${error.message} (fix apis.json)`)
            }
        }
        const stillThere = apis.filter(exists).map((a) => a.name)
        if (stillThere.length) failures.push(`api: could not remove ${stillThere.join(', ')} in jsdom (fix apis.json)`)

        // the core-js chunk of @vitejs/plugin-legacy is optional: a build that needs no core-js has none
        if (polyfillFile) {
            try {
                run(asts.get(polyfillFile).source)
            } catch (error) {
                failures.push(`api: ${rel(polyfillFile)} threw in jsdom: ${error.stack}`)
            }
            for (const api of apis) if (exists(api)) byCoreJs.add(api.name)
        }
        if (appPolyfills && !fs.existsSync(appPolyfills)) failures.push(`api: app polyfills ${appPolyfills} not found`)
        else if (appPolyfills) {
            let code = null
            try {
                code = await bundleAppPolyfills(appPolyfills)
            } catch (error) {
                failures.push(`api: bundling ${path.relative(repoRoot, appPolyfills)} failed: ${error.message}`)
            }
            try {
                if (code !== null) run(code)
            } catch (error) {
                failures.push(`api: ${path.relative(repoRoot, appPolyfills)} threw in jsdom: ${error.stack}`)
            }
            for (const api of apis) if (!byCoreJs.has(api.name) && exists(api)) byApp.add(api.name)
        }
        window.close()
    }

    const allowed = new Map()
    for (const entry of allowedList) {
        if (!apis.some((a) => a.name === entry.api)) {
            failures.push(`api: allowed-apis.json names ${entry.api}, which apis.json lacks`)
            continue
        }
        if (!entry.guard || !entry.chunk || !(entry.count > 0)) {
            failures.push(`api: allowed-apis.json entry ${JSON.stringify(entry)} needs api, chunk, count and guard`)
            continue
        }
        allowed.set(`${entry.api}|${entry.chunk}`, entry)
    }

    const appPolyfillName = appPolyfills ? path.relative(repoRoot, appPolyfills) : 'app polyfills'
    const report = []
    const seenAllowed = new Set()
    for (const api of apis) {
        // count per chunk name (hash stripped); worker chunks are kept apart because no polyfill reaches them
        const chunks = new Map()
        let total = 0
        for (const [file, uses] of perFile) {
            const count = uses.get(api.name)
            if (!count) continue
            total += count
            const worker = isWorker(file)
            const key = chunkName(file)
            const entry = chunks.get(key) ?? { count: 0, worker: false, files: [] }
            entry.count += count
            entry.worker ||= worker
            entry.files.push(rel(file))
            chunks.set(key, entry)
        }
        const polyfilledBy = byCoreJs.has(api.name) ? 'core-js' : byApp.has(api.name) ? appPolyfillName : null
        if (api.kind === 'required' && !polyfilledBy)
            failures.push(
                `api: ${api.name} (Safari ${api.since}) must be polyfilled (${api.why ?? 'its uses cannot be found by name'}), but neither core-js nor ${appPolyfillName} installs it`
            )
        if (!total) {
            if (api.kind === 'required')
                report.push(
                    `  ${api.name.padEnd(42)}    -   ${polyfilledBy ? `polyfilled by ${polyfilledBy}` : 'NOT POLYFILLED'}`
                )
            continue
        }
        const notes = []
        for (const [chunk, { count, worker, files }] of [...chunks].sort(([a], [b]) => a.localeCompare(b))) {
            if (polyfilledBy && !worker) continue
            const entry = allowed.get(`${api.name}|${chunk}`)
            if (entry) seenAllowed.add(`${api.name}|${chunk}`)
            const where = `${files.join(', ')}${worker ? ' (worker: no polyfills)' : ''}`
            if (!entry)
                failures.push(
                    `api: ${api.name} (Safari ${api.since}) is used ${count}x in ${where}, is not polyfilled there and ` +
                        `allowed-apis.json has no entry for chunk "${chunk}"`
                )
            else if (count > entry.count)
                failures.push(
                    `api: ${api.name} is used ${count}x in ${where}, allowed-apis.json allows ${entry.count}x in ` +
                        `chunk "${chunk}" (${entry.guard}). Check the new uses and raise the count only if they are guarded`
                )
            else {
                notes.push(`${chunk} ${count}/${entry.count}`)
                if (count < entry.count)
                    log(
                        `browser-floor: allowed-apis.json allows ${api.name} ${entry.count}x in "${chunk}", now ${count}x: lower it`
                    )
            }
        }
        const status = polyfilledBy
            ? `polyfilled by ${polyfilledBy}${notes.length ? `; allowed in workers: ${notes.join(', ')}` : ''}`
            : notes.length
              ? `allowed: ${notes.join(', ')}`
              : 'NOT ALLOWED'
        report.push(`  ${api.name.padEnd(42)} ${String(total).padStart(4)}x  ${status}`)
        if (verbose) for (const [chunk, { count }] of chunks) report.push(`      ${chunk}: ${count}x`)
    }
    for (const key of allowed.keys())
        if (!seenAllowed.has(key))
            log(`browser-floor: allowed-apis.json entry ${key.replace('|', ' in ')} is no longer needed`)
    log(
        `browser-floor: APIs newer than Safari 15.4 used in the build (${byCoreJs.size} of ${apis.length} polyfilled by core-js, ${byApp.size} by ${appPolyfillName}):`
    )
    log(report.join('\n') || '  none')

    // ---- 3. CSS (doiuse, caniuse data)
    if (!cssFiles.length)
        failures.push(`css: no CSS files in ${rel(assets) || 'assets'} or css/ (is the build complete?)`)
    const counts = {}
    for (const file of cssFiles) {
        const css = fs.readFileSync(file, 'utf8')
        await postcss([
            doiuse({
                browsers: FLOOR,
                onFeatureUsage: (usage) => {
                    counts[usage.feature] = (counts[usage.feature] ?? 0) + 1
                    if (verbose) log(`  css ${rel(file)}: ${usage.message}`)
                },
            }),
        ]).process(css, { from: file })
    }
    const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)))

    if (writeBaseline) {
        const previous = fs.existsSync(baselineFile) ? readJson(baselineFile) : null
        const data = { ...(previous?.note ? { note: previous.note } : {}), browsers: FLOOR, features: sorted }
        fs.writeFileSync(baselineFile, `${JSON.stringify(data, null, 4)}\n`)
        log(`browser-floor: wrote ${path.relative(process.cwd(), baselineFile)}`)
    } else {
        const baseline = readJson(baselineFile).features
        const rows = []
        // per feature: a rise in one feature fails even when another feature fell by the same amount
        for (const feature of new Set([...Object.keys(baseline), ...Object.keys(sorted)])) {
            const now = sorted[feature] ?? 0
            const allowedCount = baseline[feature] ?? 0
            const mark = now > allowedCount ? 'OVER' : now < allowedCount ? 'below' : ''
            rows.push(
                `  ${feature.padEnd(32)} ${String(now).padStart(5)} / ${String(allowedCount).padStart(5)} ${mark}`
            )
            if (now > allowedCount)
                failures.push(
                    `css: ${feature} is used ${now}x, the baseline allows ${allowedCount}x (css-baseline.json)`
                )
        }
        log(
            `browser-floor: CSS features without full support on ${FLOOR.join(', ')} in ${cssFiles.length} files (now / baseline):`
        )
        log(rows.sort().join('\n'))
    }

    return { failures, lines }
}
