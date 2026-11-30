#!/usr/bin/env node
// Plan section 2.4: vue-class-component / vue-property-decorator -> vue-facing-decorator.
//
//  - imports from both old packages become one import from 'vue-facing-decorator'
//  - Mixins(...) becomes mixins(...)
//  - `import Vue from 'vue'` used only as a base class becomes the Vue export of vue-facing-decorator
//  - in .vue files `export default class X extends ...` becomes `class X extends ...` plus
//    `export default toNative(X)`. Plain .ts files (mixins) keep their decorated classes.
//  - beforeDestroy -> beforeUnmount and destroyed -> unmounted (class methods and @Component options)
//  - @PropSync and other decorators without an equivalent are left in place and reported
import { createRequire } from 'node:module'
import { applyEdits, makeReporter, mapScript } from './lib/sfc.mjs'
import { isMain, main } from './lib/run.mjs'

// Loaded through require so that Vitest does not try to transform the compiler.
const ts = createRequire(import.meta.url)('typescript')

export const name = 'class-components'
export const appliesTo = (file) => /\.(vue|ts)$/.test(file) && !file.endsWith('.d.ts')

const OLD_MODULES = new Set(['vue-class-component', 'vue-property-decorator'])
const NEW_MODULE = 'vue-facing-decorator'
const NAME_MAP = {
    Component: 'Component',
    Prop: 'Prop',
    Watch: 'Watch',
    Ref: 'Ref',
    VModel: 'VModel',
    Model: 'Model',
    Inject: 'Inject',
    Provide: 'Provide',
    Emit: 'Emit',
    Vue: 'Vue',
    Mixins: 'mixins',
}
const ORDER = [
    'Component',
    'Prop',
    'Watch',
    'Ref',
    'VModel',
    'Model',
    'Inject',
    'Provide',
    'Emit',
    'mixins',
    'toNative',
    'Vue',
]
const LIFECYCLE = { beforeDestroy: 'beforeUnmount', destroyed: 'unmounted' }

function stripLine(code, node) {
    const start = node.getStart()
    let end = node.end
    if (code[end] === '\r') end++
    if (code[end] === '\n') end++
    return { start, end, text: '' }
}

function transformScript(code, isVue, file, offsetInFile, reporter) {
    const sf = ts.createSourceFile('x.ts', code, ts.ScriptTarget.ES2020, true, ts.ScriptKind.TS)
    const report = (node, kind, rule, msg) => reporter[kind](offsetInFile + node.getStart(sf), rule, msg)

    const oldImports = sf.statements.filter((s) => ts.isImportDeclaration(s) && OLD_MODULES.has(s.moduleSpecifier.text))
    const newImport = sf.statements.find((s) => ts.isImportDeclaration(s) && s.moduleSpecifier.text === NEW_MODULE)
    if (oldImports.length === 0 && !newImport) return code

    const needed = new Map() // new name -> local alias (or same)
    const leftovers = [] // unsupported import specifiers, kept on the old module
    const edits = []

    for (const imp of oldImports) {
        const mod = imp.moduleSpecifier.text
        const clause = imp.importClause
        if (!clause) continue
        if (clause.name) needed.set('Component', clause.name.text)
        const bindings = clause.namedBindings
        if (bindings && ts.isNamedImports(bindings)) {
            for (const el of bindings.elements) {
                const imported = (el.propertyName ?? el.name).text
                const local = el.name.text
                const target = NAME_MAP[imported]
                if (target) needed.set(target, target === 'mixins' ? 'mixins' : local)
                else {
                    leftovers.push({ mod, text: el.getText(sf) })
                    report(
                        el,
                        'manual',
                        'class-components/unsupported',
                        `${imported} has no vue-facing-decorator equivalent`
                    )
                }
            }
        }
    }

    // `import Vue from 'vue'` used only as a base class
    const vueImport = sf.statements.find(
        (s) =>
            ts.isImportDeclaration(s) &&
            s.moduleSpecifier.text === 'vue' &&
            s.importClause?.name &&
            !s.importClause.namedBindings &&
            !s.importClause.isTypeOnly
    )
    if (vueImport) {
        const local = vueImport.importClause.name.text
        let onlyBase = true
        let usedAsBase = false
        const check = (n) => {
            if (ts.isIdentifier(n) && n.text === local && n !== vueImport.importClause.name) {
                if (
                    n.parent &&
                    ts.isExpressionWithTypeArguments(n.parent) &&
                    n.parent.parent.token === ts.SyntaxKind.ExtendsKeyword
                ) {
                    usedAsBase = true
                } else onlyBase = false
            }
            ts.forEachChild(n, check)
        }
        check(sf)
        if (usedAsBase && onlyBase) {
            needed.set('Vue', local)
            edits.push(stripLine(code, vueImport))
        } else if (usedAsBase) {
            report(
                vueImport,
                'manual',
                'class-components/vue-import',
                'Vue is used beyond `extends Vue`; replace it by hand'
            )
        }
    }

    // classes
    const renames = []
    const visit = (node) => {
        if (
            ts.isIdentifier(node) &&
            node.text === 'Mixins' &&
            !(node.parent && ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)
        ) {
            if (!(node.parent && ts.isImportSpecifier(node.parent))) renames.push(node)
        }
        if (ts.isDecorator(node)) {
            const expr = ts.isCallExpression(node.expression) ? node.expression.expression : node.expression
            if (
                ts.isIdentifier(expr) &&
                expr.text === 'Model' &&
                ts.isCallExpression(node.expression) &&
                node.expression.arguments.length > 1
            ) {
                report(
                    node,
                    'manual',
                    'class-components/model-event',
                    '@Model(event, options): the event name no longer applies, use update:modelValue'
                )
            }
            if (ts.isIdentifier(expr) && ['PropSync', 'ModelSync'].includes(expr.text)) {
                report(
                    node,
                    'manual',
                    'class-components/propsync',
                    `@${expr.text} has no equivalent: convert to a prop plus an update: event by hand`
                )
            }
        }
        const members = ts.isClassDeclaration(node)
            ? node.members
            : ts.isObjectLiteralExpression(node) &&
                node.parent &&
                ts.isCallExpression(node.parent) &&
                ts.isDecorator(node.parent.parent)
              ? node.properties
              : null
        if (members) {
            const names = new Set(members.map((m) => m.name?.getText?.(sf)).filter(Boolean))
            for (const m of members) {
                const n = m.name
                if (
                    n &&
                    ts.isIdentifier(n) &&
                    LIFECYCLE[n.text] &&
                    (ts.isMethodDeclaration(m) || ts.isPropertyAssignment(m) || ts.isMethodSignature(m))
                ) {
                    if (names.has(LIFECYCLE[n.text])) {
                        report(
                            m,
                            'manual',
                            'class-components/lifecycle-clash',
                            `${n.text} cannot be renamed, ${LIFECYCLE[n.text]} already exists: merge them by hand`
                        )
                    } else edits.push({ start: n.getStart(sf), end: n.end, text: LIFECYCLE[n.text] })
                }
            }
        }
        ts.forEachChild(node, visit)
    }
    visit(sf)
    for (const id of renames) edits.push({ start: id.getStart(sf), end: id.end, text: 'mixins' })

    // export default class -> class + toNative
    if (isVue) {
        for (const stmt of sf.statements) {
            if (!ts.isClassDeclaration(stmt)) continue
            const mods = ts.getModifiers(stmt) ?? []
            const exp = mods.find((m) => m.kind === ts.SyntaxKind.ExportKeyword)
            const def = mods.find((m) => m.kind === ts.SyntaxKind.DefaultKeyword)
            if (!exp || !def) continue
            if (!stmt.name) {
                report(
                    stmt,
                    'manual',
                    'class-components/anonymous',
                    'anonymous default class: name it and export it with toNative() by hand'
                )
                continue
            }
            const classKw = stmt.getChildren(sf).find((c) => c.kind === ts.SyntaxKind.ClassKeyword)
            edits.push({ start: exp.getStart(sf), end: classKw.getStart(sf), text: '' })
            if (!stmt.heritageClauses?.some((h) => h.token === ts.SyntaxKind.ExtendsKeyword)) {
                edits.push({ start: stmt.name.end, end: stmt.name.end, text: ' extends Vue' })
                needed.set('Vue', 'Vue')
            }
            edits.push({ start: stmt.end, end: stmt.end, text: `\nexport default toNative(${stmt.name.text})` })
            needed.set('toNative', 'toNative')
        }
    }

    // imports
    if (oldImports.length > 0) {
        const semi = oldImports[0].getText(sf).endsWith(';') ? ';' : ''
        const specs = ORDER.filter((n) => needed.has(n)).map((n) =>
            needed.get(n) === n ? n : `${n} as ${needed.get(n)}`
        )
        let first = specs.length > 0
        for (const imp of oldImports) {
            const mine = leftovers.filter((l) => l.mod === imp.moduleSpecifier.text)
            let text = ''
            if (first && specs.length) text += `import { ${specs.join(', ')} } from '${NEW_MODULE}'${semi}`
            if (mine.length)
                text += `${text ? '\n' : ''}import { ${mine.map((l) => l.text).join(', ')} } from '${imp.moduleSpecifier.text}'${semi}`
            if (text) edits.push({ start: imp.getStart(sf), end: imp.end, text })
            else edits.push(stripLine(code, imp))
            first = false
        }
    }
    return applyEdits(code, edits)
}

/** @returns {{ output: string, report: import('./lib/sfc.mjs').ReportEntry[] }} */
export function transform(source, file) {
    const reporter = makeReporter(file, source)
    const isVue = file.endsWith('.vue')
    const output = mapScript(source, file, (code, offset) => transformScript(code, isVue, file, offset, reporter))
    return { output, report: reporter.entries }
}

export const codemod = { name, appliesTo, transform }

if (isMain(import.meta.url)) main([codemod], process.argv.slice(2))
