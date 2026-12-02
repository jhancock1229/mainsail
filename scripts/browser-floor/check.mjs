#!/usr/bin/env node
// Browser floor gate: checks the build output in dist/ against the Safari 15.4 / iOS 15.4 floor (syntax, APIs and CSS).
// The checks live in floor.mjs, which describes them; this file is the command line.
//
//   npm run build && npm run check:browser-floor
//   node scripts/browser-floor/check.mjs [--dist dist] [--write-baseline] [--verbose]
import path from 'node:path'
import { checkBrowserFloor } from './floor.mjs'

const args = process.argv.slice(2)
const distArg = args.indexOf('--dist')

const { failures, lines, missingDist } = await checkBrowserFloor({
    dist: path.resolve(distArg >= 0 ? args[distArg + 1] : 'dist'),
    writeBaseline: args.includes('--write-baseline'),
    verbose: args.includes('--verbose'),
})

for (const line of lines) console.log(line)
if (missingDist) {
    console.error(`browser-floor: ${failures[0]}`)
    process.exit(2)
}
if (failures.length) {
    console.error(`\nbrowser-floor: ${failures.length} problem(s):`)
    for (const failure of failures) console.error(`  ${failure}`)
    process.exit(1)
}
console.log('browser-floor: ok')
