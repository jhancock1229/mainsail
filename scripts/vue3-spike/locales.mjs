// Compiles every string of every Mainsail locale with the vue-i18n 9 and 11 message compilers.
import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'

const repo = process.argv[2]
const require = createRequire(path.join(repo, 'package.json'))
const mc9 = require('@intlify/message-compiler')
const mc11 = await import('mc11')

const dir = path.join(repo, 'src/locales')
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'))
const result = { files: files.length, strings: 0, v9: [], v11: [] }
const walk = (o, p, cb) => {
    for (const [k, v] of Object.entries(o)) {
        if (v && typeof v === 'object') walk(v, p + k + '.', cb)
        else if (typeof v === 'string') cb(p + k, v)
    }
}
for (const f of files) {
    const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
    walk(data, '', (key, msg) => {
        result.strings++
        for (const [name, mc] of [
            ['v9', mc9],
            ['v11', mc11],
        ]) {
            const errs = []
            mc.baseCompile(msg, { onError: (e) => errs.push(e.message), warnHtmlMessage: false })
            if (errs.length) result[name].push(`${f} ${key}: ${errs[0]} :: ${JSON.stringify(msg).slice(0, 80)}`)
        }
    })
}
console.log('locale files', result.files, 'strings', result.strings)
console.log('v9 compile errors', result.v9.length)
console.log(result.v9.slice(0, 15).join('\n'))
console.log('v11 compile errors', result.v11.length)
console.log(result.v11.slice(0, 15).join('\n'))
