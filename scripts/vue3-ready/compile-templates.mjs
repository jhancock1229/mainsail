#!/usr/bin/env node
// Compiles every SFC template under src/ with the Vue 3 compiler and lists the errors with their location.
// The build stops at the first few; this shows all of them at once.
//   node scripts/vue3-ready/compile-templates.mjs [dir]
import fs from 'node:fs'
import path from 'node:path'
import { parse, compileTemplate } from '@vue/compiler-sfc'

const root = path.resolve(process.argv[2] ?? 'src')
const walk = (d) =>
    fs
        .readdirSync(d, { withFileTypes: true })
        .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))

const files = walk(root).filter((f) => f.endsWith('.vue'))
let bad = 0
for (const file of files) {
    const rel = path.relative(process.cwd(), file)
    const { descriptor, errors } = parse(fs.readFileSync(file, 'utf8'), { filename: file })
    const found = errors.map((e) => ({ message: e.message, line: e.loc?.start.line }))
    if (descriptor.template) {
        const offset = descriptor.template.loc.start.line - 1
        const result = compileTemplate({ source: descriptor.template.content, filename: file, id: 'x' })
        for (const e of result.errors) {
            if (typeof e === 'string') found.push({ message: e })
            else found.push({ message: e.message, line: e.loc ? e.loc.start.line + offset : undefined })
        }
    }
    if (found.length) bad++
    for (const e of found) console.log(`${rel}:${e.line ?? '?'}  ${e.message.split('\n')[0]}`)
}
console.log(`\n${files.length} files, ${bad} with template compile errors`)
process.exit(bad ? 1 : 0)
