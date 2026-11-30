#!/usr/bin/env node
// Lists every Vue 2 idiom that is still left in the code. It never changes a file.
// Used after the codemods in B1 and as the ratchet for the area phases: the count per rule only goes down.
//   node scripts/vue3-codemods/check-vue2-idioms.mjs [--strict] [--report out.json] src
// With --strict the exit code is 1 when anything is found.
import fs from 'node:fs'
import { collectFiles, isMain, parseArgs } from './lib/run.mjs'
import { findScriptBlocks, lineOf } from './lib/sfc.mjs'

/** where: 'any' = whole file, 'script' = script blocks and .ts files, 'template' = <template> of .vue, 'style' = <style> blocks and .css/.scss */
export const RULES = [
    {
        id: 'class-component-import',
        where: 'script',
        re: /from\s+['"](vue-class-component|vue-property-decorator)['"]/g,
        message: 'import from vue-class-component / vue-property-decorator (use vue-facing-decorator)',
    },
    {
        id: 'mixins-call',
        where: 'script',
        re: /\bMixins\s*\(/g,
        message: 'Mixins() (use mixins() from vue-facing-decorator)',
    },
    {
        id: 'export-default-class',
        where: 'script',
        file: /\.vue$/,
        re: /export\s+default\s+class\b/g,
        message: 'export default class in a .vue file (use class X + export default toNative(X))',
    },
    {
        id: 'prop-sync',
        where: 'script',
        re: /@PropSync\s*\(/g,
        message: '@PropSync has no vue-facing-decorator equivalent',
    },
    {
        id: 'vue-import',
        where: 'script',
        re: /import\s+Vue\b[^;\n]*from\s+['"]vue['"]/g,
        message: 'default import of Vue (Vue 3 has no default export)',
    },
    {
        id: 'vue-global-api',
        where: 'script',
        re: /\bVue\.(use|extend|component|directive|filter|mixin|prototype|config|set|delete|observable|nextTick)\b/g,
        message: 'global Vue API (Vue.use, Vue.extend, Vue.set ...)',
    },
    { id: 'new-vue', where: 'script', re: /\bnew\s+Vue\s*\(/g, message: 'new Vue() (use createApp)' },
    {
        id: 'instance-set-delete',
        where: 'script',
        re: /\$(set|delete)\s*\(/g,
        message: 'this.$set / this.$delete (assign directly in Vue 3)',
    },
    {
        id: 'event-bus',
        where: 'script',
        re: /\$(on|off|once)\s*\(/g,
        message: 'instance $on / $off / $once were removed',
    },
    { id: 'listeners', where: 'any', re: /\$listeners\b/g, message: '$listeners was removed (it is part of $attrs)' },
    { id: 'scoped-slots', where: 'any', re: /\$scopedSlots\b/g, message: '$scopedSlots was removed (use $slots)' },
    { id: 'children', where: 'script', re: /\$children\b/g, message: '$children was removed' },
    {
        id: 'destroy-hooks',
        where: 'script',
        re: /\b(beforeDestroy|destroyed)\s*\(/g,
        message: 'beforeDestroy / destroyed (use beforeUnmount / unmounted)',
    },
    { id: 'destroy-method', where: 'script', re: /\$destroy\s*\(/g, message: 'instance $destroy() was removed' },
    {
        id: 'functional',
        where: 'any',
        re: /<template\s+functional\b|\bfunctional\s*:\s*true/g,
        message: 'functional component syntax',
    },
    {
        id: 'render-h',
        where: 'script',
        re: /\brender\s*:?\s*\(\s*h\s*[,)]|\bcreateElement\b/g,
        message: 'render(h) / createElement (import h from vue)',
    },
    {
        id: 'sync-modifier',
        where: 'template',
        re: /(?:v-bind)?:[\w-]+\.sync\b/g,
        message: '.sync modifier (use v-model:name)',
    },
    {
        id: 'native-modifier',
        where: 'template',
        re: /@[\w:-]+\.native\b|v-on:[\w:-]+\.native\b/g,
        message: '.native modifier was removed',
    },
    {
        id: 'slot-attribute',
        where: 'template',
        re: /\sslot-scope\s*=|\sslot\s*=\s*["']/g,
        message: 'slot= / slot-scope= (use v-slot)',
    },
    {
        id: 'template-filter',
        where: 'template',
        re: /\{\{[^}|]*[^|}]\|[^|}][^}]*\}\}/g,
        message: 'template filter {{ x | f }} (filters were removed)',
    },
    { id: 'filters-option', where: 'script', re: /\bfilters\s*:\s*\{/g, message: 'filters option was removed' },
    {
        id: 'key-code',
        where: 'template',
        re: /@key(?:up|down|press)\.\d+/g,
        message: 'numeric key code modifier was removed',
    },
    {
        id: 'v-model-value-input',
        where: 'template',
        re: /:value=["'][^"']*["'][^>]*@input=/g,
        message: ':value + @input (use v-model / modelValue)',
    },
    {
        id: 'activator-slot',
        where: 'template',
        re: /(?:#|v-slot:)activator\s*=\s*["']\{[^}"']*\bon\b/g,
        message: 'Vuetify 2 activator slot { on, attrs } (use { props })',
    },
    {
        id: 'vuetify-breakpoint',
        where: 'any',
        re: /\$vuetify\.breakpoint\b/g,
        message: '$vuetify.breakpoint (use $vuetify.display)',
    },
    {
        id: 'vuetify-theme-dark',
        where: 'any',
        re: /\$vuetify\.theme\.dark\b|\.framework\.theme\b/g,
        message: '$vuetify.theme.dark (use theme.global.current.dark / theme.change)',
    },
    {
        id: 'vuetify-v2-tag',
        where: 'template',
        re: /<v-(list-item-content|list-item-icon|list-item-avatar|subheader|simple-table|simple-checkbox|tabs-items|tab-item|expansion-panel-header|expansion-panel-content)\b/g,
        message: 'Vuetify 2 only component',
    },
    {
        id: 'vuetify-v2-prop',
        where: 'template',
        re: /<v-[\w-]+[^>]*\s(?:outlined|dense|depressed|tile)(?=[\s/>])/g,
        message: 'Vuetify 2 boolean prop (outlined, dense, depressed, tile)',
    },
    {
        id: 'theme-class',
        where: 'any',
        re: /\.theme--(dark|light)\b/g,
        message: '.theme--dark / .theme--light (Vuetify 3 uses .v-theme--*; Mainsail own html.theme--* classes stay)',
    },
    {
        id: 'vuetify-v2-class',
        where: 'any',
        re: /\b(?:[a-z]+(?:-[a-z]+)*--text|text--(?:primary|secondary|disabled|lighten-\d|darken-\d))\b/g,
        message: 'Vuetify 2 color / text class (red--text, text--primary)',
    },
    {
        id: 'vuetify-v2-var',
        where: 'style',
        re: /--v-[a-z]+-(?:base|lighten\d|darken\d)\b/g,
        message: '--v-*-base CSS variable (use rgb(var(--v-theme-*)))',
    },
    {
        id: 'deep-selector',
        where: 'style',
        re: />>>|\/deep\/|::v-deep/g,
        message: '>>> / /deep/ / ::v-deep (use :deep())',
    },
    {
        id: 'transition-class',
        where: 'style',
        re: /\.[\w-]*-(?:enter|leave)(?:-active|-to)?\b|\.v-(?:enter|leave)\b/g,
        message: 'check transition class names (v-enter -> v-enter-from, v-leave -> v-leave-from)',
    },
    {
        id: 'vuetify-internal-class',
        where: 'style',
        re: /\.v-(?:input__slot|toolbar__(?:title|content)|text-field__slot|menu__content|data-table__wrapper|input__control|select__selections|card__(?:text|actions)|alert__(?:icon|border)|tooltip__content)\b/g,
        message: 'Vuetify 2 internal class in styles',
    },
    {
        id: 'vue-template-compiler',
        where: 'any',
        re: /vue-template-compiler|vue-loader\b/g,
        message: 'Vue 2 only tooling',
    },
]

function regions(source, file) {
    const out = { script: [], template: [], style: [] }
    if (file.endsWith('.vue')) {
        for (const b of findScriptBlocks(source)) out.script.push([b.start, b.end])
        const t = /<template[\s>][\s\S]*<\/template>/.exec(source)
        const scriptStart = source.search(/<script/)
        if (t)
            out.template.push([
                t.index,
                scriptStart > t.index ? Math.min(t.index + t[0].length, scriptStart) : t.index + t[0].length,
            ])
        const re = /<style[^>]*>([\s\S]*?)<\/style>/g
        let m
        while ((m = re.exec(source))) out.style.push([m.index, m.index + m[0].length])
    } else if (/\.(css|scss)$/.test(file)) out.style.push([0, source.length])
    else out.script.push([0, source.length])
    return out
}

export function checkSource(source, file) {
    const found = []
    const reg = regions(source, file)
    for (const rule of RULES) {
        if (rule.file && !rule.file.test(file)) continue
        const ranges = rule.where === 'any' ? [[0, source.length]] : reg[rule.where]
        for (const [from, to] of ranges) {
            const text = source.slice(from, to)
            for (const m of text.matchAll(rule.re)) {
                found.push({
                    file,
                    line: lineOf(source, from + m.index),
                    rule: rule.id,
                    message: rule.message,
                    text: m[0].trim().slice(0, 60),
                })
            }
        }
    }
    return found.sort((a, b) => a.line - b.line)
}

export function checkFiles(files) {
    const findings = []
    const counts = {}
    for (const file of files) {
        for (const f of checkSource(fs.readFileSync(file, 'utf8'), file)) {
            findings.push(f)
            counts[f.rule] = (counts[f.rule] ?? 0) + 1
        }
    }
    return { findings, counts }
}

if (isMain(import.meta.url)) {
    const args = parseArgs(process.argv.slice(2))
    if (args.paths.length === 0) {
        console.error('Usage: node check-vue2-idioms.mjs [--strict] [--report file.json] <path...>')
        process.exit(2)
    }
    const files = collectFiles(args.paths, /\.(vue|ts|js|tsx|css|scss)$/)
    const result = checkFiles(files)
    for (const f of result.findings) console.log(`${f.file}:${f.line}  ${f.rule}  ${f.message}  [${f.text}]`)
    console.log('\nCounts:')
    for (const k of Object.keys(result.counts).sort()) console.log(`  ${k}: ${result.counts[k]}`)
    console.log(`\n${result.findings.length} finding(s) in ${files.length} file(s).`)
    if (args.report) fs.writeFileSync(args.report, JSON.stringify(result, null, 2))
    if (args.strict && result.findings.length > 0) process.exit(1)
}
