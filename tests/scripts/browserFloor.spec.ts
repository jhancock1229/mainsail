import { afterAll, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { checkBrowserFloor, chunkName, repoRoot } from '../../scripts/browser-floor/floor.mjs'

// Synthetic dist/ folders for scripts/browser-floor: each test builds a small "build output" and asserts what the
// check reports. The polyfill chunk stands in for core-js and installs only what a test needs.

const created: string[] = []
afterAll(() => {
    for (const dir of created) fs.rmSync(dir, { recursive: true, force: true })
})

const HASH = 'AbCd1234'
const CORE_JS = `Promise.withResolvers = function () { return {} }; Array.prototype.toSorted = function () { return this }`

interface Fixture {
    files?: Record<string, string>
    allowed?: unknown[]
    apis?: unknown[]
    corejs?: boolean
    baseline?: Record<string, number>
    css?: boolean
    appPolyfills?: string | null
    mainEntry?: string | null
}

async function run({
    files = {},
    allowed = [],
    apis,
    corejs = true,
    baseline = {},
    css = true,
    appPolyfills,
    mainEntry = null,
}: Fixture) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-floor-'))
    created.push(dir)
    const all: Record<string, string> = {
        ...(corejs ? { [`assets/polyfills-${HASH}.js`]: CORE_JS } : {}),
        ...(css ? { [`assets/index-${HASH}.css`]: 'a { color: red }' } : {}),
        ...files,
    }
    for (const [name, content] of Object.entries(all)) {
        fs.mkdirSync(path.dirname(path.join(dir, 'dist', name)), { recursive: true })
        fs.writeFileSync(path.join(dir, 'dist', name), content)
    }
    fs.mkdirSync(path.join(dir, 'dist/assets'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'allowed.json'), JSON.stringify({ allowed }))
    fs.writeFileSync(path.join(dir, 'baseline.json'), JSON.stringify({ features: baseline }))
    if (apis) fs.writeFileSync(path.join(dir, 'apis.json'), JSON.stringify({ apis }))
    const result = await checkBrowserFloor({
        dist: path.join(dir, 'dist'),
        allowedFile: path.join(dir, 'allowed.json'),
        ...(apis ? { apisFile: path.join(dir, 'apis.json') } : {}),
        baselineFile: path.join(dir, 'baseline.json'),
        appPolyfills: appPolyfills === undefined ? path.join(repoRoot, 'src/polyfills.ts') : appPolyfills,
        mainEntry,
    })
    return { ...result, text: result.failures.join('\n') }
}

const js = (code: string) => ({ [`assets/index-${HASH}.js`]: code })

describe('browser-floor check', { timeout: 60_000 }, () => {
    it('passes a clean build', async () => {
        const { failures } = await run({ files: js('export const x = [1, 2].map((v) => v * 2)') })
        expect(failures).toEqual([])
    })

    it('names chunks without their hash', () => {
        expect(chunkName('/dist/assets/index-BxpVjRIx.js')).toBe('index')
        expect(chunkName('/dist/assets/WebrtcMediaMTX--YXFbEf5.js')).toBe('WebrtcMediaMTX')
        expect(chunkName('/dist/workbox-71725de1.js')).toBe('workbox')
        expect(chunkName('/dist/sw.js')).toBe('sw')
    })

    describe('globals reached through window, self or globalThis', () => {
        it.each([
            ['new window.OffscreenCanvas(1, 1)', 'OffscreenCanvas'],
            ['new globalThis.CompressionStream("gzip")', 'CompressionStream'],
            ['self.requestIdleCallback(() => {})', 'requestIdleCallback'],
            ['window.cancelIdleCallback(1)', 'cancelIdleCallback'],
            ['window["OffscreenCanvas"]', 'OffscreenCanvas'],
        ])('reports %s', async (code, api) => {
            // no core-js stand-in and no app polyfills: nothing installs the API
            const { text } = await run({
                files: { ...js(`export default () => ${code}`), [`assets/polyfills-${HASH}.js`]: '' },
                appPolyfills: null,
            })
            expect(text).toContain(`api: ${api} (Safari`)
        })

        it('does not count a typeof feature test as a use', async () => {
            const { failures } = await run({
                files: js(
                    'export default () => typeof window.requestIdleCallback === "function" && typeof OffscreenCanvas'
                ),
            })
            expect(failures).toEqual([])
        })
    })

    describe('allow-list per chunk', () => {
        const allowed = [{ api: 'OffscreenCanvas', chunk: 'index', count: 1, guard: 'typeof check' }]

        it('accepts the reviewed uses', async () => {
            const { failures } = await run({ files: js('export default () => new OffscreenCanvas(1, 1)'), allowed })
            expect(failures).toEqual([])
        })

        it('reports a new chunk using an allowed API', async () => {
            const { text } = await run({
                files: {
                    ...js('export default () => new OffscreenCanvas(1, 1)'),
                    [`assets/other-${HASH}.js`]: 'export default new OffscreenCanvas(2, 2)',
                },
                allowed,
            })
            expect(text).toContain('no entry for chunk "other"')
        })

        it('reports a new use in an allowed chunk', async () => {
            const { text } = await run({
                files: js('export default () => [new OffscreenCanvas(1, 1), new OffscreenCanvas(2, 2)]'),
                allowed,
            })
            expect(text).toContain('allows 1x in chunk "index"')
        })

        it('rejects entries without a guard', async () => {
            const { text } = await run({
                files: js('export default () => new OffscreenCanvas(1, 1)'),
                allowed: [{ api: 'OffscreenCanvas', chunk: 'index', count: 1 }],
            })
            expect(text).toContain('needs api, chunk, count and guard')
        })
    })

    describe('syntax', () => {
        it.each([
            ['class A { static { A.x = 1 } }', 'class static block (16.4)'],
            ['export const re = /(?<=a)b/', 'regex lookbehind (16.4)'],
            ['export const re = /(?<!a)b/', 'regex lookbehind (16.4)'],
            ['export const re = /[\\p{L}--[a-z]]/v', 'regex flag /v (17)'],
            ['export const re = /(?i:a)b/', 'regex modifiers (?i:...) (18.2)'],
            ['export const re = new RegExp("(?<=a)b")', 'regex lookbehind (16.4) in RegExp()'],
            ['export const re = RegExp("(?<!a)b", "g")', 'regex lookbehind (16.4) in RegExp()'],
            ['export const re = new RegExp("a", "v")', 'regex flag /v (17) in RegExp()'],
            ["import data from './data.json' with { type: 'json' }", 'import attributes (17.2)'],
            ["export const m = () => import('./x.js', { with: { type: 'json' } })", 'import attributes (17.2)'],
        ])('reports %s', async (code, finding) => {
            const { text } = await run({ files: js(code) })
            expect(text).toContain(finding)
        })

        it('accepts syntax that Safari 15.4 parses', async () => {
            const { failures } = await run({
                files: js(
                    [
                        'class A { #m() { return 1 } static #x = 1; y = 2; static has(o) { return #x in o } get() { return this.#m() } }',
                        'export const v = a?.b ?? c',
                        'export let w; w ||= 1; w &&= 2; w ??= 3',
                        'export const big = 10n ** 2n',
                        'export const n = 1_000',
                        'export const re = /(?<name>a)\\k<name>/d',
                        'export const lit = /\\(?<=a\\)/',
                        "export * as ns from './other.js'",
                        'export const t = await Promise.resolve(1)',
                    ].join('\n')
                ),
            })
            expect(failures).toEqual([])
        })

        it('accepts a lookbehind that only feature-tests the engine, as marked does', async () => {
            const { failures } = await run({
                files: js(
                    "export const ok = (() => { try { RegExp('(?<=1)(?<!1)'); return true } catch { return false } })()"
                ),
            })
            expect(failures).toEqual([])
        })

        it('does not count an escaped parenthesis or a non-capturing group', async () => {
            const { failures } = await run({
                files: js('export const re = [/\\(?<=a/, /(?:a)(?=b)(?!c)(?<year>\\d{4})/, new RegExp("a(?:b)")]'),
            })
            expect(failures).toEqual([])
        })
    })

    describe('web APIs newer than Safari 15.4', () => {
        it.each([
            ['export default (list) => list.toSorted()', 'Array.prototype.toSorted'],
            ['export default (list) => list.with(0, 1)', 'Array.prototype.with'],
            ['export default () => AbortSignal.timeout(1)', 'AbortSignal.timeout'],
            ['export default () => Promise.withResolvers()', 'Promise.withResolvers'],
            ['export default (rows) => Object.groupBy(rows, (r) => r.type)', 'Object.groupBy'],
            ['export default (a, b) => a.isSubsetOf(b)', 'Set.prototype.isSubsetOf'],
            ['export default (el) => el.checkVisibility()', 'Element.prototype.checkVisibility'],
            ['export default () => Response.json({})', 'Response.json'],
            ['export default (t) => window.navigator.wakeLock.request(t)', 'navigator.wakeLock'],
            ['export default () => new OffscreenCanvas(1, 1)', 'OffscreenCanvas'],
            ['export default (s) => s.isWellFormed()', 'String.prototype.isWellFormed'],
        ])('reports %s without a polyfill', async (code, api) => {
            const { text } = await run({ files: js(code), appPolyfills: null, corejs: false })
            expect(text).toContain(`api: ${api} (Safari`)
        })

        it.each([
            'export default (list) => [list.at(-1), list.findLast(Boolean), structuredClone(list)]',
            'export default (o) => Object.hasOwn(o, "a") && "a".replaceAll("a", "b") && "a".at(0)',
            'export default (file) => file.text()',
            'export default (file) => file.arrayBuffer()',
            'export default (el) => el.replaceChildren()',
            'export default () => [new ResizeObserver(() => {}), new EventTarget(), new BroadcastChannel("x")]',
            'export default (d) => d.showModal()',
            'export default () => [crypto.randomUUID(), navigator.clipboard, navigator.locks]',
            'export default () => [new Intl.Segmenter(), new Intl.ListFormat(), createImageBitmap(new Blob())]',
            'export default () => [new BigInt(1), new WeakRef({}), AggregateError, Promise.any([])]',
        ])('accepts the Safari 15.4 API in %s', async (code) => {
            const { failures } = await run({ files: js(code), appPolyfills: null, corejs: false })
            expect(failures).toEqual([])
        })

        it('accepts the APIs src/polyfills.ts installs', async () => {
            const { failures } = await run({ files: js('export default () => AbortSignal.timeout(5)'), corejs: false })
            expect(failures).toEqual([])
        })

        it('accepts the APIs a core-js chunk installs, and builds without one', async () => {
            const code = 'export default (list) => [list.toSorted(), Promise.withResolvers()]'
            expect((await run({ files: js(code) })).failures).toEqual([])
            expect((await run({ files: js(code), corejs: false })).text).toContain('api: Array.prototype.toSorted')
        })

        it('requires a polyfill for an api whose uses cannot be found by name', async () => {
            const apis = [
                {
                    name: 'Window.prototype.example',
                    kind: 'required',
                    since: '16',
                    why: 'cannot be told apart',
                    remove: 'delete globalThis.example',
                    test: "typeof globalThis.example !== 'undefined'",
                },
            ]
            const { text } = await run({ files: js('export default 1'), apis, appPolyfills: null, corejs: false })
            expect(text).toContain('Window.prototype.example (Safari 16) must be polyfilled')
        })

        it('checks that src/main.ts imports the polyfills first', async () => {
            const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-floor-main-'))
            created.push(dir)
            const mainEntry = path.join(dir, 'main.ts')
            fs.writeFileSync(mainEntry, "import { createApp } from 'vue'\nimport '@/polyfills'\n")
            const { text } = await run({ files: js('export default 1'), mainEntry })
            expect(text).toContain('must be polyfills')
        })
    })

    describe('workers and files outside dist/assets', () => {
        it('parses dist/sw.js and dist/workbox-*.js', async () => {
            const { text } = await run({
                files: {
                    ...js('export default 1'),
                    'sw.js': 'self.a = class { static { self.b = 1 } }',
                    'workbox-71725de1.js': 'self.c = /(?<=a)b/',
                },
            })
            expect(text).toContain('syntax: sw.js')
            expect(text).toContain('syntax: workbox-71725de1.js')
        })

        it('does not count polyfills in a service worker', async () => {
            const { text } = await run({
                files: {
                    ...js('export default Promise.withResolvers()'),
                    'sw.js': 'self.copy = Promise.withResolvers()',
                },
            })
            expect(text).toContain('used 1x in sw.js (worker: no polyfills)')
            expect(text).not.toContain('index-')
        })

        it('does not count polyfills in worker chunks', async () => {
            const { text } = await run({
                files: {
                    ...js(`export default () => new Worker(new URL('./decoder-${HASH}.js', import.meta.url))`),
                    [`assets/decoder-${HASH}.js`]: 'self.onmessage = (e) => e.data.toSorted()',
                    [`assets/render.worker-${HASH}.js`]: 'self.onmessage = (e) => Promise.withResolvers(e.data)',
                },
            })
            expect(text).toContain(`assets/decoder-${HASH}.js (worker: no polyfills)`)
            expect(text).toContain(`assets/render.worker-${HASH}.js (worker: no polyfills)`)
        })
    })

    describe('CSS', () => {
        const contents = '.a { display: contents }'

        it('scans the theme files in dist/css', async () => {
            const { text } = await run({ files: { ...js('export default 1'), 'css/themes/t.css': contents } })
            expect(text).toContain('css: css-display-contents is used 1x, the baseline allows 0x')
        })

        it('fails a swap between features', async () => {
            const { text } = await run({
                files: { ...js('export default 1'), [`assets/a-${HASH}.css`]: `${contents} .b { display: contents }` },
                baseline: { 'css-display-contents': 1, 'css-resize': 1 },
            })
            expect(text).toContain('css: css-display-contents is used 2x, the baseline allows 1x')
        })

        it('does not flag CSS that Safari 15.4 supports', async () => {
            const { failures } = await run({
                files: {
                    ...js('export default 1'),
                    [`assets/a-${HASH}.css`]:
                        '.a { display: flex; gap: 4px; inset: 0; aspect-ratio: 16 / 9; margin-inline: 1px } .b:is(.c):focus-visible { height: 100dvh } .d:has(.e) { color: red }',
                },
            })
            expect(failures).toEqual([])
        })

        it('flags CSS that is newer than Safari 15.4', async () => {
            const { text } = await run({
                files: { ...js('export default 1'), [`assets/a-${HASH}.css`]: '.a { content-visibility: auto }' },
            })
            expect(text).toContain('css: css-content-visibility is used 1x, the baseline allows 0x')
        })

        it('fails without CSS files', async () => {
            const { text } = await run({ files: js('export default 1'), css: false })
            expect(text).toContain('css: no CSS files')
        })
    })

    it('runs from a checkout whose path contains a space', () => {
        // the command line resolves apis.json next to itself: a URL pathname would keep %20 and miss it
        const dir = path.join(repoRoot, 'node_modules/.cache/browser floor test')
        created.push(dir)
        fs.mkdirSync(path.join(dir, 'dist/assets'), { recursive: true })
        for (const file of fs.readdirSync(path.join(repoRoot, 'scripts/browser-floor')))
            fs.copyFileSync(path.join(repoRoot, 'scripts/browser-floor', file), path.join(dir, file))
        fs.writeFileSync(path.join(dir, `dist/assets/polyfills-${HASH}.js`), CORE_JS)
        fs.writeFileSync(path.join(dir, `dist/assets/index-${HASH}.css`), 'a { color: red }')
        let output: string
        try {
            output = execFileSync('node', [path.join(dir, 'check.mjs'), '--dist', path.join(dir, 'dist')], {
                encoding: 'utf8',
                stdio: 'pipe',
            })
        } catch (error) {
            output = String((error as { stdout?: string }).stdout) + String((error as { stderr?: string }).stderr)
        }
        expect(output).not.toContain('ENOENT')
        expect(output).toContain('browser-floor: syntax checked in 1 of 1 JS files')
    })
})
