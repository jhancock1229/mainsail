#!/usr/bin/env node
// Wrapper that runs `eslint --fix` with the eslint-plugin-vuetify `recommended` config over a glob and
// collects what is left. The plugin is not a dependency of Mainsail today (it is added in B1, together with
// Vuetify 3), so the wrapper loads it lazily and exits with a clear message when it is missing.
//   node scripts/vue3-codemods/run-eslint-vuetify.mjs [--write] [--report out.json] "src/**/*.vue"
// Without --write nothing is fixed: the report then lists every finding, fixable or not.
import fs from 'node:fs'
import { parseArgs, isMain } from './lib/run.mjs'

export const MISSING_PLUGIN_MESSAGE =
    'eslint-plugin-vuetify is not installed. It needs Vuetify 3 and is added in phase B1: npm install -D eslint-plugin-vuetify'

export async function loadPlugin(importer = (name) => import(name)) {
    try {
        const mod = await importer('eslint-plugin-vuetify')
        return mod.default ?? mod
    } catch {
        return null
    }
}

/** Flat config for the vuetify plugin: parser setup plus the recommended rules. */
export function buildConfig(plugin) {
    const configs = plugin.configs ?? {}
    const base = configs['flat/base'] ?? []
    const recommended = configs['flat/recommended'] ?? []
    return [...base, ...recommended]
}

/** Turn ESLint results into report entries. Only messages that are left after fixing are manual work. */
export function summarize(results) {
    const report = []
    /** @type {Record<string, number>} */
    const counts = {}
    for (const result of results) {
        for (const message of result.messages) {
            const rule = `eslint-vuetify/${message.ruleId ?? 'parse-error'}`
            counts[rule] = (counts[rule] ?? 0) + 1
            report.push({
                file: result.filePath,
                line: message.line ?? 0,
                rule,
                severity: 'manual',
                message: message.message,
            })
        }
    }
    const fixed = results.filter((r) => r.output !== undefined).length
    return { report, counts, fixedFiles: fixed }
}

/**
 * @param {string[]} patterns
 * @param {{ write?: boolean, importer?: (name: string) => Promise<any> }} [options]
 */
export async function runEslintVuetify(patterns, { write = false, importer } = {}) {
    const plugin = await loadPlugin(importer)
    if (!plugin) throw new Error(MISSING_PLUGIN_MESSAGE)
    const { ESLint } = await import('eslint')
    // The plugin's flat configs carry no parser or `files`, so on their own every .vue file is ignored.
    // Only the vuetify rules run here, so every other eslint-disable comment looks unused; do not report or
    // (with --fix) delete them.
    const parserSetup = {
        files: ['**/*.vue'],
        linterOptions: { reportUnusedDisableDirectives: 'off' },
        languageOptions: {
            parser: (await import('vue-eslint-parser')).default,
            parserOptions: { parser: (await import('@typescript-eslint/parser')).default, sourceType: 'module' },
        },
    }
    const eslint = new ESLint({
        overrideConfigFile: true,
        overrideConfig: [parserSetup, ...buildConfig(plugin).map((c) => ({ files: ['**/*.vue'], ...c }))],
        fix: write,
    })
    const results = await eslint.lintFiles(patterns)
    if (write) await ESLint.outputFixes(results)
    return summarize(results)
}

if (isMain(import.meta.url)) {
    const args = parseArgs(process.argv.slice(2))
    if (args.paths.length === 0) {
        console.error('Usage: node run-eslint-vuetify.mjs [--write] [--report file.json] <glob...>')
        process.exit(2)
    }
    try {
        const result = await runEslintVuetify(args.paths, { write: args.write })
        for (const e of result.report) console.log(`${e.file}:${e.line}  ${e.rule}  ${e.message}`)
        console.log(`\n${result.report.length} finding(s) left, ${result.fixedFiles} file(s) fixed.`)
        if (args.report) fs.writeFileSync(args.report, JSON.stringify(result, null, 2))
    } catch (error) {
        console.error(error.message)
        process.exit(2)
    }
}
