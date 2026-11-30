#!/usr/bin/env node
// Runs every codemod in order over the given paths, then the idiom checker, and prints one report.
//   node scripts/vue3-codemods/run-all.mjs --dry src        (default: nothing is written)
//   node scripts/vue3-codemods/run-all.mjs --write src      (B1 only)
//   node scripts/vue3-codemods/run-all.mjs --dry --report report.json src
import fs from 'node:fs'
import { collectFiles, formatReport, isMain, parseArgs, runCodemods } from './lib/run.mjs'
import { codemod as classComponents } from './class-components.mjs'
import { codemod as classFieldThis } from './class-field-this.mjs'
import { codemod as activatorSlots } from './activator-slots.mjs'
import { codemod as modelProps, scanModelComponents } from './model-props.mjs'
import { codemod as vuetifyTemplate } from './vuetify-template.mjs'
import { codemod as vuetifyRuntimeApi } from './vuetify-runtime-api.mjs'
import { codemod as templateVForKey } from './template-v-for-key.mjs'
import { codemod as privateMembers } from './private-members.mjs'
import { checkFiles } from './check-vue2-idioms.mjs'

export const CODEMODS = [
    classComponents,
    classFieldThis,
    activatorSlots,
    modelProps,
    vuetifyTemplate,
    vuetifyRuntimeApi,
    templateVForKey,
    privateMembers,
]

export function runAll(paths, { write = false } = {}) {
    const files = collectFiles(paths)
    // model-props needs the list of v-model components before it rewrites their callers
    const options = { modelComponents: scanModelComponents(files) }
    const result = runCodemods(CODEMODS, files, { write, options })
    return { ...result, files: files.length }
}

if (isMain(import.meta.url)) {
    const args = parseArgs(process.argv.slice(2))
    if (args.paths.length === 0) {
        console.error('Usage: node run-all.mjs [--dry | --write] [--report file.json] <path...>')
        process.exit(2)
    }
    const result = runAll(args.paths, { write: args.write })
    console.log(formatReport(result, args))
    const left = checkFiles(collectFiles(args.paths, /\.(vue|ts|js|tsx|css|scss)$/))
    console.log(
        '\nVue 2 idioms left after this run' +
            (args.write ? '' : " (dry run: nothing was written, so these are today's counts)") +
            ':'
    )
    for (const k of Object.keys(left.counts).sort()) console.log(`  ${k}: ${left.counts[k]}`)
    if (args.report) fs.writeFileSync(args.report, JSON.stringify({ ...result, idioms: left.counts }, null, 2))
}
