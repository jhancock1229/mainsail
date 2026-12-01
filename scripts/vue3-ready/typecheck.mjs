#!/usr/bin/env node
// Typecheck gate during the Vue 3 migration (plan 3.3). Runs vue-tsc over the whole project and fails on errors in
// .ts files and in files matched by the globs in scripts/vue3-ready/*.txt. Errors in .vue files that no phase has
// finished yet are only counted. B11 replaces this with a plain `vue-tsc --noEmit -p .`.
//   node scripts/vue3-ready/typecheck.mjs [--list]     (--list prints the counted errors too)
import { spawnSync } from 'node:child_process'
import { matcher } from './globs.mjs'

const list = process.argv.includes('--list')
const result = spawnSync('npx', ['vue-tsc', '--noEmit', '-p', '.'], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
})
const output = `${result.stdout ?? ''}${result.stderr ?? ''}`

const isReady = matcher()
const enforced = []
const counted = []
const perFile = new Map()
for (const line of output.split('\n')) {
    const m = /^(.+?)\(\d+,\d+\): error TS\d+/.exec(line)
    if (!m) continue
    const file = m[1]
    if (!file.endsWith('.vue') || isReady(file)) enforced.push(line)
    else {
        counted.push(line)
        perFile.set(file, (perFile.get(file) ?? 0) + 1)
    }
}

if (list) for (const line of counted) console.log(line)
for (const line of enforced) console.error(line)
console.log(
    `vue-tsc: ${counted.length} error(s) in ${perFile.size} .vue file(s) that are not on the ready list (counted)`
)
if (enforced.length) {
    console.error(`vue-tsc: ${enforced.length} error(s) in .ts files or ready files (see scripts/vue3-ready/*.txt)`)
    process.exit(1)
}
if (result.status !== 0 && counted.length === 0) {
    // vue-tsc failed without reporting any error line we understand
    console.error(output)
    process.exit(result.status ?? 1)
}
