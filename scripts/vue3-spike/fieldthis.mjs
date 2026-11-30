// Counts decorated-class field initializers that use `this` (broken under vue-facing-decorator).
import ts from 'typescript'
import fs from 'fs'
import path from 'path'

const root = process.argv[2]
const walk = (d) =>
    fs
        .readdirSync(d, { withFileTypes: true })
        .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
const files = walk(root).filter((f) => /\.(vue|ts)$/.test(f) && !f.includes('/spike/'))
const hits = []
const vfiles = new Set()
const propInit = []
for (const f of files) {
    let src = fs.readFileSync(f, 'utf8')
    if (f.endsWith('.vue')) {
        const m = src.match(/<script[^>]*>([\s\S]*?)<\/script>/)
        if (!m) continue
        src = m[1]
    }
    if (!/@Component/.test(src)) continue
    const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true)
    const visit = (n) => {
        if (ts.isClassDeclaration(n) && ts.getDecorators(n)?.length) {
            for (const m of n.members) {
                if (ts.isPropertyDeclaration(m) && m.initializer) {
                    let usesThis = false
                    const w = (x) => {
                        if (x.kind === ts.SyntaxKind.ThisKeyword) usesThis = true
                        ts.forEachChild(x, w)
                    }
                    w(m.initializer)
                    const decos = ts.getDecorators(m)?.map((d) => d.expression.getText(sf).split('(')[0]) ?? []
                    if (usesThis) {
                        hits.push(`${f}: ${m.name.getText(sf)}`)
                        vfiles.add(f)
                    }
                    if (decos.length) propInit.push(`${f}: @${decos.join(',@')} ${m.name.getText(sf)}`)
                }
            }
        }
        ts.forEachChild(n, visit)
    }
    visit(sf)
}
console.log('field initializers using this:', hits.length, 'in', vfiles.size, 'files')
console.log(hits.join('\n'))
console.log('decorated fields with an initializer:', propInit.length)
console.log(propInit.slice(0, 15).join('\n'))
