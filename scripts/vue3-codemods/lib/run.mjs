// Runner shared by every codemod CLI and by run-all.mjs.
// Default is a dry run: nothing is written unless --write is passed.
import fs from 'node:fs'
import path from 'node:path'

const SKIP_DIRS = new Set(['node_modules', 'dist', 'dist-demo', '.git'])

/** Expand files and directories to the .vue / .ts / .js source files below them. */
export function collectFiles(inputs, pattern = /\.(vue|ts|js|tsx)$/) {
    const files = []
    const visit = (p) => {
        const stat = fs.statSync(p)
        if (stat.isDirectory()) {
            for (const entry of fs.readdirSync(p).sort()) {
                if (!SKIP_DIRS.has(entry)) visit(path.join(p, entry))
            }
        } else if (pattern.test(p) && !p.endsWith('.d.ts')) {
            files.push(p)
        }
    }
    for (const input of inputs) visit(input)
    return files
}

/**
 * Run codemods over files. A codemod is { name, appliesTo(file), transform(source, file, options) }.
 * Returns { changed: string[], report: ReportEntry[], counts: Record<string, number> }.
 * Counts are number of files changed per codemod plus report entries per rule.
 */
export function runCodemods(codemods, files, { write = false, options = {} } = {}) {
    const changed = new Set()
    const report = []
    /** @type {Record<string, number>} */
    const counts = {}
    for (const file of files) {
        let source = fs.readFileSync(file, 'utf8')
        const original = source
        for (const codemod of codemods) {
            if (!codemod.appliesTo(file)) continue
            const result = codemod.transform(source, file, options)
            if (result.output !== source) {
                counts[`${codemod.name}:files`] = (counts[`${codemod.name}:files`] ?? 0) + 1
                source = result.output
            }
            for (const entry of result.report) {
                report.push(entry)
                counts[entry.rule] = (counts[entry.rule] ?? 0) + 1
            }
        }
        if (source !== original) {
            changed.add(file)
            if (write) fs.writeFileSync(file, source)
        }
    }
    return { changed: [...changed], report, counts }
}

export function formatReport({ changed, report, counts }, { write }) {
    const lines = []
    lines.push(`${write ? 'Rewrote' : 'Would rewrite'} ${changed.length} file(s).`)
    for (const entry of report) {
        lines.push(`${entry.file}:${entry.line}  ${entry.severity}  ${entry.rule}  ${entry.message}`)
    }
    lines.push('', 'Counts:')
    for (const key of Object.keys(counts).sort()) lines.push(`  ${key}: ${counts[key]}`)
    return lines.join('\n')
}

/** Parse CLI arguments shared by every tool: paths, --write, --dry, --report <file>. */
export function parseArgs(argv) {
    const args = { paths: [], write: false, report: null, strict: false }
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i]
        if (a === '--write') args.write = true
        else if (a === '--dry') args.write = false
        else if (a === '--strict') args.strict = true
        else if (a === '--report') args.report = argv[++i]
        else if (a.startsWith('--')) throw new Error(`Unknown option ${a}`)
        else args.paths.push(a)
    }
    return args
}

export function main(codemods, argv, prepare) {
    const args = parseArgs(argv)
    if (args.paths.length === 0) {
        console.error('Usage: node <codemod>.mjs [--dry | --write] [--report file.json] <path...>')
        process.exit(2)
    }
    const files = collectFiles(args.paths)
    const options = prepare ? prepare(files) : {}
    const result = runCodemods(codemods, files, { write: args.write, options })
    console.log(formatReport(result, args))
    if (args.report) fs.writeFileSync(args.report, JSON.stringify(result, null, 2))
}

/** True when this module is the Node entry point. */
export function isMain(metaUrl) {
    return process.argv[1] && path.resolve(process.argv[1]) === new URL(metaUrl).pathname
}
