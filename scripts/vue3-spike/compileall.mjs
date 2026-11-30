// Compiles every SFC template under a directory with the Vue 3 compiler and groups the errors.
import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'

const repo = process.argv[2]
const require = createRequire(path.join(repo, 'package.json'))
const { parse, compileTemplate } = require('@vue/compiler-sfc')
const walk = (d) =>
    fs
        .readdirSync(d, { withFileTypes: true })
        .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
const files = walk(path.join(repo, 'src')).filter((f) => f.endsWith('.vue'))
const byMsg = new Map()
let bad = 0
for (const f of files) {
    const { descriptor, errors } = parse(fs.readFileSync(f, 'utf8'), { filename: f })
    const errs = [...errors.map((e) => e.message)]
    if (descriptor.template) {
        const r = compileTemplate({ source: descriptor.template.content, filename: f, id: 'x' })
        errs.push(...r.errors.map((e) => (typeof e === 'string' ? e : e.message)))
    }
    if (errs.length) bad++
    for (const m of errs) {
        const k = m.split('\n')[0]
        if (!byMsg.has(k)) byMsg.set(k, [])
        byMsg.get(k).push(path.relative(repo, f))
    }
}
console.log('files', files.length, 'with template compile errors', bad)
for (const [k, v] of byMsg) console.log(v.length, k, '::', [...new Set(v)].slice(0, 4).join(', '))
