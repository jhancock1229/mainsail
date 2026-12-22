#!/usr/bin/env node
// Lists strings in src/locales/*.json that the vue-i18n message compiler rejects.
//   node scripts/checks/compile-locales.mjs
import fs from 'node:fs'
import path from 'node:path'
import { baseCompile } from '@intlify/message-compiler'

const dir = path.resolve('src/locales')
let strings = 0
let failed = 0

const walk = (node, prefix, file) => {
    for (const [key, value] of Object.entries(node)) {
        const id = prefix ? `${prefix}.${key}` : key
        if (value && typeof value === 'object') walk(value, id, file)
        else if (typeof value === 'string') {
            strings++
            const errors = []
            baseCompile(value, { onError: (error) => errors.push(error.message) })
            if (errors.length) {
                failed++
                console.log(`${file} ${id}: ${errors[0]}  ${JSON.stringify(value)}`)
            }
        }
    }
}

for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.json'))) {
    walk(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')), '', file)
}
console.log(`\n${strings} strings, ${failed} that do not compile`)
process.exit(failed ? 1 : 0)
