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
const CORE_JS = `globalThis.structuredClone = function (v) { return v }; Array.prototype.at = function (i) { return this[i] }`

interface Fixture {
    files?: Record<string, string>
    allowed?: unknown[]
    baseline?: Record<string, number>
    css?: boolean
    appPolyfills?: string | null
    mainEntry?: string | null
}

async function run({ files = {}, allowed = [], baseline = {}, css = true, appPolyfills, mainEntry = null }: Fixture) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-floor-'))
    created.push(dir)
    const all: Record<string, string> = {
        [`assets/polyfills-${HASH}.js`]: CORE_JS,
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
    const result = await checkBrowserFloor({
        dist: path.join(dir, 'dist'),
        allowedFile: path.join(dir, 'allowed.json'),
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
            ['window.structuredClone({})', 'structuredClone'],
            ['globalThis.BigInt(1)', 'BigInt'],
            ['new window.WeakRef({})', 'WeakRef'],
            ['self.requestIdleCallback(() => {})', 'requestIdleCallback'],
            ['new window.ResizeObserver(() => {})', 'ResizeObserver'],
            ['window["BigInt"](1)', 'BigInt'],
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
                files: js('export default () => typeof window.requestIdleCallback === "function" && typeof BigInt'),
            })
            expect(failures).toEqual([])
        })
    })

    describe('allow-list per chunk', () => {
        const allowed = [{ api: 'BigInt', chunk: 'index', count: 1, guard: 'typeof check' }]

        it('accepts the reviewed uses', async () => {
            const { failures } = await run({ files: js('export default () => BigInt(1)'), allowed })
            expect(failures).toEqual([])
        })

        it('reports a new chunk using an allowed API', async () => {
            const { text } = await run({
                files: {
                    ...js('export default () => BigInt(1)'),
                    [`assets/other-${HASH}.js`]: 'export default BigInt(2)',
                },
                allowed,
            })
            expect(text).toContain('no entry for chunk "other"')
        })

        it('reports a new use in an allowed chunk', async () => {
            const { text } = await run({ files: js('export default () => BigInt(1) + BigInt(2)'), allowed })
            expect(text).toContain('allows 1x in chunk "index"')
        })

        it('rejects entries without a guard', async () => {
            const { text } = await run({
                files: js('export default () => BigInt(1)'),
                allowed: [{ api: 'BigInt', chunk: 'index', count: 1 }],
            })
            expect(text).toContain('needs api, chunk, count and guard')
        })
    })

    describe('syntax', () => {
        it.each([
            ['class A { #m() {} run() { return this.#m() } }', 'private method #m() (15)'],
            ['class A { static #x = 1; get() { return A.#x } }', 'private class field #x (14.1)'],
            ['class A { static #x = 1; static has(o) { return #x in o } }', 'private brand check #x in obj (15)'],
            ['class A { constructor() { this.#y() } #y() {} }', 'private name access .#x (14.1)'],
            ["export * as ns from './other.js'", 'export * as ns from (14.1)'],
            ['export const v = a?.b', 'optional chaining ?. (13.1)'],
        ])('reports %s', async (code, finding) => {
            const { text } = await run({ files: js(code) })
            expect(text).toContain(finding)
        })
    })

    describe('web APIs newer than Safari 13', () => {
        it.each([
            ['export default (file) => file.text()', 'Blob.prototype.text'],
            ['export default (file) => file.arrayBuffer()', 'Blob.prototype.arrayBuffer'],
            ['export default () => AbortSignal.timeout(1)', 'AbortSignal.timeout'],
            ['export default (el) => el.replaceChildren()', 'Element.prototype.replaceChildren'],
            ['export default () => new EventTarget()', 'EventTarget constructor'],
            ['export class Bus extends EventTarget {}', 'EventTarget constructor'],
            ['export default (t) => window.navigator.clipboard.writeText(t)', 'navigator.clipboard'],
            ['export default () => new Intl.Segmenter()', 'Intl.Segmenter'],
            ['export default () => crypto.randomUUID()', 'Crypto.prototype.randomUUID'],
            ['export default (d) => d.showModal()', 'HTMLDialogElement.prototype.showModal'],
        ])('reports %s without a polyfill', async (code, api) => {
            const { text } = await run({ files: js(code), appPolyfills: null })
            expect(text).toContain(`api: ${api} (Safari`)
        })

        it('accepts the APIs src/polyfills.ts installs', async () => {
            const { failures } = await run({
                files: js(
                    'export default async (file, el) => [await file.text(), await file.arrayBuffer(), AbortSignal.timeout(5), new ResizeObserver(() => {})]'
                ),
            })
            expect(failures).toEqual([])
        })

        it('requires the MediaQueryList polyfill even without a use found by name', async () => {
            const { text } = await run({ files: js('export default 1'), appPolyfills: null })
            expect(text).toContain('MediaQueryList.prototype.addEventListener (Safari 14) must be polyfilled')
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
                files: { ...js('export default 1'), 'sw.js': 'self.a = self.b?.c', 'workbox-71725de1.js': 'x ??= 1' },
            })
            expect(text).toContain('syntax: sw.js')
            expect(text).toContain('syntax: workbox-71725de1.js')
        })

        it('does not count polyfills in a service worker', async () => {
            const { text } = await run({
                files: { ...js('export default structuredClone({})'), 'sw.js': 'self.copy = structuredClone({})' },
            })
            expect(text).toContain('used 1x in sw.js (worker: no polyfills)')
            expect(text).not.toContain('index-')
        })

        it('does not count polyfills in worker chunks', async () => {
            const { text } = await run({
                files: {
                    ...js(`export default () => new Worker(new URL('./decoder-${HASH}.js', import.meta.url))`),
                    [`assets/decoder-${HASH}.js`]: 'self.onmessage = (e) => e.data.at(-1)',
                    [`assets/render.worker-${HASH}.js`]: 'self.onmessage = (e) => structuredClone(e.data)',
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
