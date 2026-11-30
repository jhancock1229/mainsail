#!/usr/bin/env node
// B0 spike finding D1: class field initialisers that use `this`.
//
// vue-class-component built `data()` from the component proxy, vue-facing-decorator builds it from a bare
// `new Class()`. An initialiser that touches `this` then sees that bare object, not the component: arrow
// functions capture it for good (`rules = [(v) => !!v || this.$t('...')]` throws "this.$t is not a function"
// when the rule runs, not at startup), and `this.renderQualities` calls a getter on an object without `$t`.
//
// Which form is used (least invasive first):
//
//  1. Never written to  ->  an accessor (a cached computed in both Vue versions). Same name, same template use:
//         rules = [(v) => !!v || this.$t('x')]          get rules() { return [(v) => !!v || this.$t('x')] }
//     A field typed `name: T = ...` keeps its type: `get name(): T`. `readonly` is dropped.
//  2. Written to (`this.x = `, `x++`, `v-model="x"`, `.sync`, `this.x.push(...)`) -> data field with a neutral value,
//     assigned in `created()` (an existing `created()` gets the assignment at its start, in field order):
//         systemPrefersDark = this.q?.matches ?? true   systemPrefersDark = false      + created() { this.systemPrefersDark = ... }
//     The neutral value is derived from the annotation or from a literal in the initialiser. When no type can be
//     told (`x = this.list[2]`) the field becomes `x: any = undefined` and the report lists it for a typed fix.
//  3. `computed({ get: this.a, set: this.b })` (Vue 2.7 composition API stored as data)  ->  an accessor pair
//     `get x() { return this.a() }` / `set x(v) { this.b(v) }`. Any other `computed(...)` is reported.
//
// `this` inside a nested `function`, method or class is not the component and is not touched. Decorated fields
// (@Prop, @Provide ...) and static fields are skipped. Only classes that carry @Component are looked at.
// Assignments made by other files (a mixin writing the field of its subclass) cannot be seen: such a field is
// converted to an accessor and the write fails loudly (no setter), which is the safe direction.
import { createRequire } from 'node:module'
import { applyEdits, makeReporter, mapScript } from './lib/sfc.mjs'
import { isMain, main } from './lib/run.mjs'

// Loaded through require so that Vitest does not try to transform the compiler.
const ts = createRequire(import.meta.url)('typescript')

export const name = 'class-field-this'
export const appliesTo = (file) => /\.(vue|ts)$/.test(file) && !file.endsWith('.d.ts')

const MUTATING_METHODS = new Set(['push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill', 'copyWithin'])
const NEUTRAL = { boolean: 'false', number: '0', string: "''" }

const isAssignmentOperator = (kind) => kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment

/** Does the expression use the component's `this` (arrow functions inherit it, other functions do not)? */
function usesThis(node) {
    let found = false
    const visit = (n) => {
        if (found) return
        if (n.kind === ts.SyntaxKind.ThisKeyword) {
            found = true
            return
        }
        if (
            ts.isFunctionExpression(n) ||
            ts.isFunctionDeclaration(n) ||
            ts.isClassExpression(n) ||
            ts.isClassDeclaration(n) ||
            ts.isMethodDeclaration(n) ||
            ts.isGetAccessor(n) ||
            ts.isSetAccessor(n) ||
            ts.isConstructorDeclaration(n)
        )
            return
        ts.forEachChild(n, visit)
    }
    visit(node)
    return found
}

/** The `X` of a `this.X` expression, or null. */
function thisMemberName(node) {
    if (ts.isPropertyAccessExpression(node) && node.expression.kind === ts.SyntaxKind.ThisKeyword) return node.name.text
    return null
}

/** Walk down `this.x.y[0].z` to the `x`. */
function rootThisMember(node) {
    let cur = node
    for (;;) {
        const direct = thisMemberName(cur)
        if (direct) return direct
        if (ts.isPropertyAccessExpression(cur) || ts.isElementAccessExpression(cur)) cur = cur.expression
        else if (ts.isNonNullExpression(cur) || ts.isParenthesizedExpression(cur)) cur = cur.expression
        else return null
    }
}

/** Names of `this.X` members that the class body writes to or mutates. */
function writtenMembers(classNode) {
    const written = new Set()
    const visit = (n) => {
        if (ts.isBinaryExpression(n) && isAssignmentOperator(n.operatorToken.kind)) {
            const root = rootThisMember(n.left)
            if (root) written.add(root)
        } else if (
            (ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) &&
            (n.operator === ts.SyntaxKind.PlusPlusToken || n.operator === ts.SyntaxKind.MinusMinusToken)
        ) {
            const root = rootThisMember(n.operand)
            if (root) written.add(root)
        } else if (ts.isDeleteExpression(n)) {
            const root = rootThisMember(n.expression)
            if (root) written.add(root)
        } else if (
            ts.isCallExpression(n) &&
            ts.isPropertyAccessExpression(n.expression) &&
            MUTATING_METHODS.has(n.expression.name.text)
        ) {
            const root = rootThisMember(n.expression.expression)
            if (root) written.add(root)
        } else if (ts.isBindingElement(n) || ts.isShorthandPropertyAssignment(n)) {
            // destructuring assignment targets are rare for class members: fall through
        }
        ts.forEachChild(n, visit)
    }
    visit(classNode)
    return written
}

/** True when a template assigns to, v-models or syncs the identifier. */
export function templateWrites(templateText, id) {
    const e = id.replace(/[$]/g, '\\$')
    const lead = `(?<![\\w$.:@#-])`
    const patterns = [
        new RegExp(`\\bv-model(?:[:.][\\w.:-]*)?\\s*=\\s*"\\s*${e}(?![\\w$])`),
        new RegExp(`\\bv-model(?:[:.][\\w.:-]*)?\\s*=\\s*'\\s*${e}(?![\\w$])`),
        new RegExp(`\\.sync\\s*=\\s*["']\\s*${e}(?![\\w$])`),
        new RegExp(
            `${lead}${e}(?:\\s*(?:\\.|\\[)[^=;"'<>]*?)?\\s*(?:[-+*/%|&^]|\\*\\*|<<|>>>?|\\|\\||&&|\\?\\?)?=(?![=>])`
        ),
        new RegExp(`${lead}${e}\\s*(?:\\+\\+|--)`),
        new RegExp(`(?:\\+\\+|--)\\s*${e}(?![\\w$])`),
        new RegExp(`${lead}${e}\\s*\\.\\s*(?:${[...MUTATING_METHODS].join('|')})\\s*\\(`),
    ]
    return patterns.some((p) => p.test(templateText))
}

/** A primitive type name for a simple initialiser, or null when it cannot be told from the syntax. */
function inferPrimitive(expr) {
    if (!expr) return null
    if (ts.isParenthesizedExpression(expr)) return inferPrimitive(expr.expression)
    switch (expr.kind) {
        case ts.SyntaxKind.TrueKeyword:
        case ts.SyntaxKind.FalseKeyword:
            return 'boolean'
        case ts.SyntaxKind.NumericLiteral:
            return 'number'
        case ts.SyntaxKind.StringLiteral:
        case ts.SyntaxKind.NoSubstitutionTemplateLiteral:
        case ts.SyntaxKind.TemplateExpression:
            return 'string'
    }
    if (ts.isPrefixUnaryExpression(expr)) {
        if (expr.operator === ts.SyntaxKind.ExclamationToken) return 'boolean'
        if (expr.operand.kind === ts.SyntaxKind.NumericLiteral) return 'number'
    }
    if (ts.isBinaryExpression(expr)) {
        const k = expr.operatorToken.kind
        if (
            [
                ts.SyntaxKind.EqualsEqualsEqualsToken,
                ts.SyntaxKind.ExclamationEqualsEqualsToken,
                ts.SyntaxKind.EqualsEqualsToken,
                ts.SyntaxKind.ExclamationEqualsToken,
                ts.SyntaxKind.LessThanToken,
                ts.SyntaxKind.GreaterThanToken,
                ts.SyntaxKind.LessThanEqualsToken,
                ts.SyntaxKind.GreaterThanEqualsToken,
            ].includes(k)
        )
            return 'boolean'
        if (k === ts.SyntaxKind.QuestionQuestionToken || k === ts.SyntaxKind.BarBarToken)
            return inferPrimitive(expr.right)
    }
    if (ts.isConditionalExpression(expr)) {
        const a = inferPrimitive(expr.whenTrue)
        const b = inferPrimitive(expr.whenFalse)
        return a && a === b ? a : null
    }
    return null
}

/** Rebuild a multi-line initialiser so it sits one indentation level deeper. */
function indentContinuation(text, by) {
    return text.replace(/\n(?=[^\n])/g, '\n' + by).replace(/\n[ \t]+(?=\n)/g, '\n')
}

function transformScript(code, offsetInFile, reporter, templateText) {
    if (!/\bthis\b/.test(code) || !/\bComponent\b/.test(code)) return code
    const sf = ts.createSourceFile('x.ts', code, ts.ScriptTarget.ES2020, true, ts.ScriptKind.TS)
    const report = (node, kind, rule, msg) => reporter[kind](offsetInFile + node.getStart(sf), rule, msg)
    const edits = []
    const removedComputedUse = { count: 0 }

    const classes = []
    const find = (n) => {
        if ((ts.isClassDeclaration(n) || ts.isClassExpression(n)) && hasComponentDecorator(n)) classes.push(n)
        ts.forEachChild(n, find)
    }
    const hasComponentDecorator = (n) =>
        (ts.getDecorators(n) ?? []).some((d) => {
            const e = ts.isCallExpression(d.expression) ? d.expression.expression : d.expression
            return ts.isIdentifier(e) && e.text === 'Component'
        })
    find(sf)

    for (const cls of classes) {
        const written = writtenMembers(cls)
        const lineStart = (pos) => code.lastIndexOf('\n', pos - 1) + 1
        const created = []
        let lastProperty = null

        for (const m of cls.members) {
            if (ts.isPropertyDeclaration(m)) lastProperty = m
            if (!ts.isPropertyDeclaration(m) || !m.initializer) continue
            if (ts.getModifiers(m)?.some((x) => x.kind === ts.SyntaxKind.StaticKeyword)) continue
            if (!usesThis(m.initializer)) continue
            if (!(ts.isIdentifier(m.name) || ts.isStringLiteral(m.name))) continue
            if ((ts.getDecorators(m) ?? []).length > 0) {
                report(
                    m,
                    'manual',
                    'class-field-this/decorated',
                    `${m.name.getText(sf)}: decorated field whose initialiser uses this: convert by hand`
                )
                continue
            }
            const field = ts.isIdentifier(m.name) ? m.name.text : m.name.text
            const start = m.getStart(sf)
            const ind = code.slice(lineStart(start), start).match(/^\s*/)[0]
            const unit = '    '
            const init = m.initializer
            const initText = init.getText(sf)
            const access = (ts.getModifiers(m) ?? [])
                .filter((x) =>
                    [
                        ts.SyntaxKind.PrivateKeyword,
                        ts.SyntaxKind.ProtectedKeyword,
                        ts.SyntaxKind.PublicKeyword,
                    ].includes(x.kind)
                )
                .map((x) => x.getText(sf) + ' ')
                .join('')

            // 3. computed({ get: this.a, set: this.b })
            if (ts.isCallExpression(init) && ts.isIdentifier(init.expression) && init.expression.text === 'computed') {
                const arg = init.arguments[0]
                const prop = (n) =>
                    arg && ts.isObjectLiteralExpression(arg)
                        ? arg.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText(sf) === n)
                        : null
                const getP = prop('get')
                const setP = prop('set')
                const getName = getP && thisMemberName(getP.initializer)
                const setName = setP && thisMemberName(setP.initializer)
                if (
                    arg &&
                    ts.isObjectLiteralExpression(arg) &&
                    getName &&
                    (!setP || setName) &&
                    init.arguments.length === 1
                ) {
                    const type = init.typeArguments?.[0]?.getText(sf)
                    let text = `${access}get ${field}()${type ? `: ${type}` : ''} {\n${ind}${unit}return this.${getName}()\n${ind}}`
                    if (setName)
                        text += `\n\n${ind}${access}set ${field}(value${type ? `: ${type}` : ''}) {\n${ind}${unit}this.${setName}(value)\n${ind}}`
                    edits.push({ start, end: m.end, text })
                    removedComputedUse.count++
                    report(
                        m,
                        'info',
                        'class-field-this/computed',
                        `${field}: computed({ get, set }) became an accessor pair`
                    )
                } else {
                    report(
                        m,
                        'manual',
                        'class-field-this/computed-unsupported',
                        `${field}: computed(...) stored as a field and built from this: convert to a getter by hand`
                    )
                }
                continue
            }

            const isWritten = written.has(field) || (templateText && templateWrites(templateText, field))
            if (!isWritten) {
                // 1. accessor
                const type = m.type ? `: ${m.type.getText(sf)}` : ''
                const body = indentContinuation(initText, unit)
                edits.push({
                    start,
                    end: m.end,
                    text: `${access}get ${field}()${type} {\n${ind}${unit}return ${body}\n${ind}}`,
                })
                report(m, 'info', 'class-field-this/getter', `${field}: initialiser uses this, converted to a getter`)
                continue
            }

            // 2. data field + created()
            let neutral
            let decl
            const annotation = m.type?.getText(sf)
            if (annotation) {
                neutral = NEUTRAL[annotation] ?? (/\bnull\b/.test(annotation) ? 'null' : null)
                if (neutral === null && /\[\]$/.test(annotation)) neutral = '[]'
                if (neutral === null) neutral = `undefined as unknown as ${annotation}`
                decl = `${field}: ${annotation} = ${neutral}`
            } else {
                const prim = inferPrimitive(init)
                if (prim) decl = `${field} = ${NEUTRAL[prim]}`
                else {
                    decl = `${field}: any = undefined`
                    report(
                        m,
                        'manual',
                        'class-field-this/untyped',
                        `${field}: moved to created() and typed any, because its type cannot be told from the syntax: give it a type`
                    )
                }
            }
            edits.push({ start, end: m.end, text: `${access}${decl}` })
            created.push({ field, text: `this.${field} = ${indentContinuation(initText, unit)}` })
            report(
                m,
                'info',
                'class-field-this/created',
                `${field}: initialiser uses this and the field is written, moved to created()`
            )
        }

        if (created.length > 0) {
            const hook = cls.members.find(
                (m) => ts.isMethodDeclaration(m) && m.name.getText(sf) === 'created' && m.body
            )
            const memberIndent = (() => {
                const first = cls.members[0]
                const s = first.getStart(sf)
                return code.slice(lineStart(s), s).match(/^\s*/)[0]
            })()
            const lines = created.map((c) => `${memberIndent}    ${c.text}`)
            if (hook) {
                const open = hook.body.getStart(sf) + 1
                edits.push({ start: open, end: open, text: `\n${lines.join('\n')}` })
            } else {
                const anchor = lastProperty ?? cls.members[cls.members.length - 1]
                edits.push({
                    start: anchor.end,
                    end: anchor.end,
                    text: `\n\n${memberIndent}created(): void {\n${lines.join('\n')}\n${memberIndent}}`,
                })
            }
        }
    }

    // `computed` import that nothing uses any more
    if (removedComputedUse.count > 0) {
        const uses = []
        const scan = (n) => {
            if (ts.isIdentifier(n) && n.text === 'computed' && !ts.isImportSpecifier(n.parent)) uses.push(n)
            ts.forEachChild(n, scan)
        }
        scan(sf)
        const insideEdits = (n) => edits.some((e) => n.getStart(sf) >= e.start && n.end <= e.end)
        if (uses.every(insideEdits)) {
            for (const imp of sf.statements) {
                if (!ts.isImportDeclaration(imp) || imp.moduleSpecifier.text !== 'vue') continue
                const nb = imp.importClause?.namedBindings
                if (!nb || !ts.isNamedImports(nb)) continue
                const spec = nb.elements.find((el) => el.name.text === 'computed' && !el.propertyName)
                if (!spec) continue
                if (nb.elements.length === 1 && !imp.importClause.name) {
                    let end = imp.end
                    if (code[end] === '\n') end++
                    edits.push({ start: imp.getStart(sf), end, text: '' })
                } else {
                    const i = nb.elements.indexOf(spec)
                    const s = i > 0 ? nb.elements[i - 1].end : spec.getStart(sf)
                    const e = i > 0 ? spec.end : nb.elements[i + 1].getStart(sf)
                    edits.push({ start: s, end: e, text: '' })
                }
            }
        }
    }

    return applyEdits(code, edits)
}

/** @returns {{ output: string, report: import('./lib/sfc.mjs').ReportEntry[] }} */
export function transform(source, file) {
    if (!/\bthis\b/.test(source) || !/@Component\b/.test(source)) return { output: source, report: [] }
    const reporter = makeReporter(file, source)
    const templateText = file.endsWith('.vue')
        ? source.replace(
              /(<script(?:\s[^>]*)?>)([\s\S]*?)(<\/script>)/g,
              (_m, a, b, c) => a + b.replace(/[^\n]/g, ' ') + c
          )
        : ''
    const output = mapScript(source, file, (code, offset) => transformScript(code, offset, reporter, templateText))
    return { output, report: reporter.entries }
}

export const codemod = { name, appliesTo, transform }

if (isMain(import.meta.url)) main([codemod], process.argv.slice(2))
