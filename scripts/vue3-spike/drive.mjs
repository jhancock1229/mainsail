// Drives the B0 spike build in headless Chrome and prints a JSON result.
// node drive.mjs <url> [safari13] [screenshot.png]
import puppeteer from 'puppeteer-core'

const url = process.argv[2]
const floor = process.argv[3] === 'safari13'
const shot = process.argv[4]

const SAFARI13_REMOVE = `
  const del = (o, k) => { try { delete o[k] } catch (e) {}  }
  del(window, 'ResizeObserver'); del(window, 'ResizeObserverEntry');
  del(String.prototype, 'replaceAll'); del(Promise, 'any'); del(window, 'AggregateError');
  del(window, 'WeakRef'); del(window, 'FinalizationRegistry');
  del(Array.prototype, 'at'); del(String.prototype, 'at');
  del(Array.prototype, 'findLast'); del(Array.prototype, 'findLastIndex'); del(Object, 'hasOwn');
  del(window, 'structuredClone'); del(Array.prototype, 'toSorted'); del(Array.prototype, 'toReversed');
  del(Array.prototype, 'toSpliced'); del(Array.prototype, 'with');
  del(window, 'requestIdleCallback'); del(window, 'cancelIdleCallback');
`

const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--window-size=1500,1100'],
})
const page = await browser.newPage()
await page.setViewport({ width: 1500, height: 1100 })
const errors = []
const warnings = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text())
    if (m.type() === 'warn' || m.type() === 'warning') warnings.push(m.text().slice(0, 300))
})
if (floor) await page.evaluateOnNewDocument(SAFARI13_REMOVE)

const out = { url, floor }
const text = async (sel) =>
    await page.$eval(sel, (el) => el.textContent.replace(/\s+/g, ' ').trim()).catch((e) => 'MISSING ' + e.message)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const click = async (sel) => {
    await page.click(sel)
    await sleep(250)
}

try {
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 })
    await page.waitForSelector('[data-test=store]', { timeout: 15000 })
    // wait for the websocket init to settle
    await page
        .waitForFunction(() => /klippy=ready/.test(document.querySelector('[data-test=store]')?.textContent ?? ''), {
            timeout: 15000,
        })
        .catch(() => {})
    out.initial = {
        store: await text('[data-test=store]'),
        plural: await text('[data-test=plural]'),
        label: await text('[data-test=label]'),
        count: await text('[data-test=count]'),
        level: await text('[data-test=level]'),
        klipper: await text('[data-test=klipper]'),
        route: await text('[data-test=route]'),
        toolButtons: await page.$$eval('.spike-real .v-btn', (els) => els.map((e) => e.textContent.trim())),
        shimListItemContent: await page.$$eval('.v-list-item-content', (els) => els.length),
        subheader: await page.$$eval('.v-list-subheader', (els) => els.length),
        tableRows: await page.$$eval('[data-test=table] tbody tr', (els) => els.length),
        tableHeaders: await page.$$eval('[data-test=table] thead th', (els) => els.map((e) => e.textContent.trim())),
        svgIcons: await page.$$eval('.v-icon svg', (els) => els.length),
        osInitialized: await page.$$eval('[data-overlayscrollbars]', (els) => els.length),
        panelToolbarHeight: await page
            .$eval('.spike-real .panel-toolbar', (el) => el.getBoundingClientRect().height)
            .catch(() => -1),
    }
    await click('[data-test=bump]')
    await click('[data-test=bump]')
    out.afterBump = {
        parent: await text('[data-test=parent]'),
        count: await text('[data-test=count]'),
        label: await text('[data-test=label]'),
    }
    await click('[data-test=level1]')
    out.afterLevel1 = await text('[data-test=level]')
    await click('[data-test=open]')
    out.afterOpen = { parent: await text('[data-test=parent]'), child: await text('[data-test=dialog]') }
    await page.click('[data-test=debounce]')
    await page.click('[data-test=debounce]')
    await page.click('[data-test=debounce]')
    await sleep(300)
    out.debounce = await text('[data-test=debounced]')
    await click('[data-test=rule]')
    out.rule = await text('[data-test=rules]')
    await page.type('.spike-decorated input', 'x')
    await sleep(100)
    await page.$eval('.spike-decorated input', (el) => {
        el.value = ''
        el.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await sleep(250)
    out.ruleMessage = await page.$$eval('.spike-decorated .v-messages', (els) =>
        els.map((e) => e.textContent.trim()).join('|')
    )
    await click('[data-test=scroll-bottom]')
    out.scroll = await text('[data-test=scroll-top]')
    await click('[data-test=menu]')
    out.menuOpen = await page.$$eval('.v-overlay--active .v-list-item', (els) => els.length)
    await page.click('.v-overlay--active .v-list-item')
    await sleep(300)
    await page.hover('[data-test=tooltip]')
    await sleep(600)
    out.tooltip = await page.$$eval('.v-tooltip .v-overlay__content', (els) => els.map((e) => e.textContent.trim()))
    await click('[data-test=theme]')
    out.themeAfterToggle = await text('[data-test=theme-state]')
    out.vThemeClass = await page.$eval('.v-application', (el) => el.className)
    await click('[data-test=theme]')
    await click('[data-test=primary]')
    await sleep(200)
    out.themeAfterPrimary = await text('[data-test=theme-state]')
    out.primaryCssVar = await page.evaluate(() => {
        const el = document.querySelector('.v-application')
        return getComputedStyle(el).getPropertyValue('--v-theme-primary').trim()
    })
    out.tabs = await page.$$eval('.v-window-item', (els) => els.length)
    await click('[data-test=toast]')
    out.toasts = await page.$$eval('.v-toast__item', (els) =>
        els.map((e) => e.className + ' :: ' + e.textContent.trim())
    )
    await page.click('[data-test=link-about]')
    await sleep(500)
    out.about = { route: await text('[data-test=route]'), card: await text('[data-test=about]'), path: page.url() }
    await page.goBack()
    await sleep(500)
    out.back = await text('[data-test=route]')
    if (shot) {
        await page.screenshot({ path: shot })
    }
} catch (e) {
    out.driverError = e.message
}
out.errors = errors
out.warnings = [...new Set(warnings)].slice(0, 25)
console.log(JSON.stringify(out, null, 2))
await browser.close()
