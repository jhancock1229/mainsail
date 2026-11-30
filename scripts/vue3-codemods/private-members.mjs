#!/usr/bin/env node
// B0 spike finding D2: `private` class members used in templates.
//
// vue-tsc checks a template against the component class, so a member that is `private` (or `protected`) and read
// in the template is an error (TS2341 / TS2445). It works at runtime. The rule is the least invasive one:
//
//  - in a .vue file, a `private` / `protected` member of the component class that the template references loses
//    the modifier. Members the template does not use stay private.
//  - a `private` / `protected` member of a decorated class in a plain .ts file (a mixin) is only reported:
//    the codemod cannot see which component templates use it. Each such member is one info entry, so the report
//    is the list to check if vue-tsc complains in a consumer.
//
// "References" means an identifier in any template expression that is not a template-scope variable (v-for,
// slot props), plus `$data`-free plain names. Names used only through `this` in other members are unaffected.
import { createRequire } from 'node:module'
import { applyEdits, makeReporter, mapScript, parseTemplate } from './lib/sfc.mjs'
import { isMain, main } from './lib/run.mjs'

// Loaded through require so that Vitest does not try to transform the compiler.
const ts = createRequire(import.meta.url)('typescript')

export const name = 'private-members'
export const appliesTo = (file) => /\.(vue|ts)$/.test(file) && !file.endsWith('.d.ts')

/** Names of template-global identifiers used anywhere in a parsed template. */
export function templateReferences(root) {
    const names = new Set()
    const fromContainer = (c) => {
        if (!c) return
        for (const ref of c.references ?? []) if (!ref.variable) names.add(ref.id.name)
    }
    const visit = (el) => {
        for (const a of el.startTag.attributes) {
            if (a.directive) {
                fromContainer(a.value)
                if (a.key.argument?.type === 'VExpressionContainer') fromContainer(a.key.argument)
            }
        }
        for (const c of el.children) {
            if (c.type === 'VElement') visit(c)
            else if (c.type === 'VExpressionContainer') fromContainer(c)
        }
    }
    if (root) visit(root)
    return names
}

const ACCESS = [ts.SyntaxKind.PrivateKeyword, ts.SyntaxKind.ProtectedKeyword]

function decorated(cls) {
    return (ts.getDecorators(cls) ?? []).some((d) => {
        const e = ts.isCallExpression(d.expression) ? d.expression.expression : d.expression
        return ts.isIdentifier(e) && e.text === 'Component'
    })
}

function transformScript(code, offsetInFile, reporter, used, isVue) {
    if (!/\b(private|protected)\b/.test(code)) return code
    const sf = ts.createSourceFile('x.ts', code, ts.ScriptTarget.ES2020, true, ts.ScriptKind.TS)
    const edits = []
    const visit = (n) => {
        if (ts.isClassDeclaration(n) && decorated(n)) {
            for (const m of n.members) {
                if (!m.name || !(ts.isIdentifier(m.name) || ts.isStringLiteral(m.name))) continue
                if (ts.isConstructorDeclaration(m)) continue
                const mods = ts.getModifiers(m) ?? []
                if (mods.some((x) => x.kind === ts.SyntaxKind.StaticKeyword)) continue
                const access = mods.find((x) => ACCESS.includes(x.kind))
                if (!access) continue
                const member = m.name.text
                const at = offsetInFile + m.getStart(sf)
                if (isVue) {
                    if (!used.has(member)) continue
                    let end = access.end
                    while (end < code.length && /[ \t]/.test(code[end])) end++
                    edits.push({ start: access.getStart(sf), end, text: '' })
                    reporter.info(
                        at,
                        'private-members/made-public',
                        `${member}: ${access.getText(sf)} dropped, the template uses it`
                    )
                } else {
                    reporter.info(
                        at,
                        'private-members/mixin',
                        `${member}: ${access.getText(sf)} member of a decorated class: make it public if a component template uses it`
                    )
                }
            }
        }
        ts.forEachChild(n, visit)
    }
    visit(sf)
    return applyEdits(code, edits)
}

/** @returns {{ output: string, report: import('./lib/sfc.mjs').ReportEntry[] }} */
export function transform(source, file) {
    if (!/\b(private|protected)\b/.test(source)) return { output: source, report: [] }
    const isVue = file.endsWith('.vue')
    const reporter = makeReporter(file, source)
    const used = isVue ? templateReferences(parseTemplate(source)) : new Set()
    const output = mapScript(source, file, (code, offset) => transformScript(code, offset, reporter, used, isVue))
    return { output, report: reporter.entries }
}

export const codemod = { name, appliesTo, transform }

if (isMain(import.meta.url)) main([codemod], process.argv.slice(2))
