#!/usr/bin/env node
// Checks every place in src that turns a string into HTML or into a URL the browser follows, by walking the template
// AST (@vue/compiler-sfc) and the script AST (Babel) of each .vue, .ts, .tsx, .js, .jsx and .mjs file.
//
// HTML sinks: v-html, :innerHTML / .innerHTML / :innerHTML.prop / :outerHTML / :srcdoc bindings, v-bind="{ innerHTML }",
// assignments to innerHTML / outerHTML / srcdoc (also el['innerHTML']), innerHTML/outerHTML/srcdoc keys in object
// literals (h(), Object.assign), insertAdjacentHTML, setHTMLUnsafe, parseHTMLUnsafe, createContextualFragment,
// DOMParser.parseFromString, document.write(ln), setAttribute('srcdoc' | 'innerHTML'), and any import of
// vue-toast-notification (its toasts render their message with innerHTML; src/plugins/toast.ts wraps it).
// URL sinks: dynamic :href / :xlink:href on any element, :src on iframe/frame/embed/script, :data on object,
// :action / :formaction, v-bind="{ href }", assignments to .href / .action / location, setAttribute('href' | ...),
// window.open() and location.assign() / location.replace().
//
// A sink passes when its value is provably safe:
// - HTML: a constant, or a call to a sanitiser (sanitizeHtml, sanitizeHtmlWithLinks, textToHtml, escapeHtml,
//   sanitizeSvgMarkup, DOMPurify.sanitize), or a template literal / concatenation / conditional of those,
// - URL: a constant, a call to safeUrl / convertUrl / URL.createObjectURL, or a string that starts with a fixed
//   https://, http://, mailto:, /path or #fragment, or with one of TRUSTED_URL_BASES,
// and a getter, method, data field (every assignment to it) or local constant is followed to what it returns.
// Anything else must be listed in REVIEWED with its exact expression and why it is safe.
//   node scripts/checks/check-html-sinks.mjs [path...]   (default: src)
// The exit code is 1 when anything is found.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { babelParse, parse } from '@vue/compiler-sfc'

// file -> sinks whose safety the analysis cannot prove: `sink` is 'html', 'url' or 'toast', `expr` the exact
// expression (whitespace collapsed), `safe` why it is safe.
export const REVIEWED = {
    'src/components/console/ConsoleTableEntry.vue': [
        {
            sink: 'html',
            expr: 'event.formatMessage',
            safe: 'formatConsoleMessage (sanitizeHtml) in the store; the command link is added by Mainsail afterwards',
        },
    ],
    'src/plugins/toast.ts': [
        { sink: 'toast', expr: 'vue-toast-notification', safe: 'the wrapper: escapes text, sanitises HTML' },
    ],
    'src/App.vue': [
        {
            sink: 'url',
            expr: 'newVal',
            safe: 'stylesheet <link> of .theme/custom.css (a stylesheet URL runs no script)',
        },
        {
            sink: 'html',
            expr: 'attributes[name]',
            safe: 'setAttribute with a name from themeRootAttributeNames (data-*)',
        },
        { sink: 'url', expr: "canvas.toDataURL('image/png')", safe: 'favicon <link>: a PNG data URL' },
        { sink: 'url', expr: 'favicon16Path', safe: 'favicon <link> (an icon URL runs no script)' },
        { sink: 'url', expr: 'favicon32Path', safe: 'favicon <link> (an icon URL runs no script)' },
        { sink: 'url', expr: 'base64data', safe: 'favicon <link>: a data URL read from an image blob' },
        { sink: 'url', expr: 'favicon', safe: 'favicon <link> (an icon URL runs no script)' },
    ],
    'src/components/inputs/MarkdownPreview.vue': [
        { sink: 'html', expr: 'renderedMarkdown', safe: 'DOMPurify with a Markdown profile (RETURN_DOM_FRAGMENT)' },
        { sink: 'url', expr: 'this.sourceUrl', safe: '<base> of a detached document: the Markdown file URL' },
        { sink: 'url', expr: 'link.href', safe: 'an href DOMPurify kept, resolved against the file URL' },
        { sink: 'url', expr: 'image.src', safe: 'an <img> src DOMPurify kept, resolved against the file URL' },
    ],
    'src/components/panels/History/HistoryListPanelExportCsv.vue': [
        { sink: 'url', expr: 'encodeURI(csvContent)', safe: 'a data:text/csv download link' },
    ],
    'src/components/panels/HistoryListPanel.vue': [
        { sink: 'url', expr: 'encodeURI(csvContent)', safe: 'a data:text/csv download link' },
    ],
    'src/components/panels/KlippyStatePanel.vue': [
        { sink: 'url', expr: 'href', safe: 'the href of its own log download link (apiUrl + /server/files/...)' },
    ],
    'src/components/panels/Machine/LogfilesPanel/LogfilesPanelGenericLog.vue': [
        { sink: 'url', expr: 'href', safe: 'the href of its own log download link (apiUrl + /server/files/...)' },
    ],
    'src/components/ui/ErrorExplainer.vue': [
        { sink: 'url', expr: 'action.href', safe: 'actions built in the component from apiUrl' },
    ],
    'src/components/ui/SidebarItem.vue': [
        { sink: 'url', expr: 'href', safe: 'navigation points: routes and .theme/navi.json links through safeUrl' },
    ],
    'src/plugins/sanitizeHtml.ts': [
        { sink: 'url', expr: 'match[0]', safe: 'a match of TEXT_URL_PATTERN, which only matches http(s) URLs' },
    ],
    'src/store/gui/actions.ts': [
        {
            sink: 'url',
            expr: "'data:text/plain;charset=utf-8,' + encodeURIComponent(JSON.stringify(backup))",
            safe: 'a data:text/plain download link of the settings backup',
        },
    ],
}

/** values that are URLs of the printer or of Mainsail itself, never a scheme from server data */
export const TRUSTED_URL_BASES = new Set([
    'apiUrl', // socket/getUrl: protocol-relative URL of the Moonraker host
    'hostUrl', // socket/getHostUrl: http(s)://hostname/
    'klipperConfigReference', // klipperRepos constants
    'spoolManagerUrl', // BaseMixin: parsed with new URL() and only http(s)
    'printerUrl', // farm printer URL built from its hostname and port
])

const HTML_SANITISERS = new Set([
    'sanitizeHtml',
    'sanitizeHtmlWithLinks',
    'textToHtml',
    'escapeHtml',
    'sanitizeSvgMarkup',
    'sanitizeSvg',
    'fallbackText',
])
const URL_SANITISERS = new Set(['safeUrl', 'convertUrl'])
const HTML_PROPS = new Set(['innerHTML', 'outerHTML', 'srcdoc'])
const URL_ATTRS_ANY = new Set(['href', 'xlink:href', 'action', 'formaction', 'formAction'])
const URL_SRC_ELEMENTS = new Set(['iframe', 'frame', 'embed', 'script'])
const SAFE_URL_PREFIX = /^(?:https?:\/\/[^/\s]|mailto:|#|\/(?![/\\])|\?|[^:/?#\s\\]+(?:[/?#]|$))/i
const MAX_DEPTH = 8
const SKIP_KEYS = new Set(['loc', 'start', 'end', 'leadingComments', 'trailingComments', 'innerComments', 'extra'])

const isNode = (value) => value !== null && typeof value === 'object' && typeof value.type === 'string'
const isFunction = (node) =>
    /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression|ClassMethod|ClassPrivateMethod|ObjectMethod)$/.test(
        node.type
    )

/** calls visit(node, ancestors) for every node, ancestors[0] being the root */
function traverse(node, visit, ancestors = []) {
    if (!isNode(node)) return
    visit(node, ancestors)
    const next = [...ancestors, node]
    for (const key of Object.keys(node)) {
        if (SKIP_KEYS.has(key)) continue
        const value = node[key]
        if (Array.isArray(value)) value.forEach((child) => traverse(child, visit, next))
        else if (isNode(value)) traverse(value, visit, next)
    }
}

const unwrap = (node) => {
    while (
        node &&
        /^(TSAsExpression|TSNonNullExpression|TSSatisfiesExpression|ParenthesizedExpression|TSTypeAssertion)$/.test(
            node.type
        )
    )
        node = node.expression
    return node
}

/** the name of a non-computed or literal-computed property key */
function propertyName(node, computed) {
    if (!node) return null
    if (!computed && node.type === 'Identifier') return node.name
    if (node.type === 'StringLiteral') return node.value
    if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis[0].value.cooked
    return null
}

/** `this.a.b?.c` -> 'a.b.c' (script) or `a.b.c` (template) when every step is a plain name */
function memberPath(node, template) {
    node = unwrap(node)
    const parts = []
    while (node && (node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression')) {
        const name = propertyName(node.property, node.computed)
        if (name === null) return null
        parts.unshift(name)
        node = unwrap(node.object)
    }
    if (!node) return null
    if (node.type === 'ThisExpression') return parts.join('.')
    if (template && node.type === 'Identifier') return [node.name, ...parts].join('.')
    return null
}

const calleeName = (callee) => {
    callee = unwrap(callee)
    if (callee.type === 'Identifier') return callee.name
    if (callee.type === 'MemberExpression' || callee.type === 'OptionalMemberExpression')
        return propertyName(callee.property, callee.computed)
    return null
}

/** the return values of a function: its expression body or the arguments of its own return statements */
function returnValues(fn) {
    if (fn.type === 'ArrowFunctionExpression' && fn.body.type !== 'BlockStatement') return [fn.body]
    const values = []
    traverse(fn.body, (node, ancestors) => {
        if (node.type !== 'ReturnStatement') return
        if (ancestors.slice(ancestors.indexOf(fn.body) + 1).some(isFunction)) return
        values.push(node.argument ?? { type: 'Identifier', name: 'undefined' })
    })
    return values
}

/** what a file's classes and object literals define: getters, methods, data fields and this.<path> assignments */
function collectMembers(program) {
    const getters = new Map()
    const methods = new Map()
    const fields = new Map()
    const assignments = new Map()
    const add = (map, key, value) => map.set(key, [...(map.get(key) ?? []), value])

    traverse(program, (node) => {
        if (node.type === 'ClassMethod' || node.type === 'ObjectMethod') {
            const name = propertyName(node.key, node.computed)
            if (name === null) return
            if (node.kind === 'get') add(getters, name, node)
            else if (node.kind === 'method') add(methods, name, node)
        } else if (node.type === 'ClassProperty') {
            const name = propertyName(node.key, node.computed)
            if (name !== null) add(fields, name, node.value)
        } else if (node.type === 'AssignmentExpression') {
            const pathName = memberPath(node.left, false)
            if (pathName !== null) add(assignments, pathName, node.right)
        }
    })
    return { getters, methods, fields, assignments }
}

/** the local variables of a function (or of the program): declarations and plain assignments */
function localValues(scope, name) {
    if (!scope) return null
    const values = []
    let declared = false
    traverse(scope, (node) => {
        if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.id.name === name) {
            declared = true
            if (node.init) values.push(node.init)
        } else if (node.type === 'AssignmentExpression' && node.left.type === 'Identifier' && node.left.name === name) {
            values.push(node.right)
        } else if (
            isFunction(node) &&
            node.params.some((param) => param.type === 'Identifier' && param.name === name)
        ) {
            declared = true
            values.push(null) // a parameter: its value is unknown
        }
    })
    return declared ? values : null
}

class Analysis {
    constructor(program) {
        this.program = program
        this.members = collectMembers(program)
    }

    safe(node, kind, ctx, depth = 0) {
        node = unwrap(node)
        if (!node || depth > MAX_DEPTH) return false
        const next = (child, childCtx = ctx) => this.safe(child, kind, childCtx, depth + 1)

        switch (node.type) {
            case 'StringLiteral':
                return kind === 'html' || node.value === '' || SAFE_URL_PREFIX.test(node.value.trim())
            case 'NumericLiteral':
            case 'NullLiteral':
            case 'BooleanLiteral':
                return true
            case 'Identifier':
                if (node.name === 'undefined') return true
                if (kind === 'url' && ctx.template && TRUSTED_URL_BASES.has(node.name)) return true
                return this.safeName(node.name, kind, ctx, depth)
            case 'TemplateLiteral':
                if (kind === 'url') return this.safeUrlStart(node, ctx, depth)
                return node.expressions.every((child) => next(child))
            case 'BinaryExpression':
                if (node.operator !== '+') return true // arithmetic and comparisons give numbers and booleans
                if (kind === 'url') return this.safeUrlStart(node, ctx, depth)
                return next(node.left) && next(node.right)
            case 'ConditionalExpression':
                return next(node.consequent) && next(node.alternate)
            case 'LogicalExpression':
                // `a && b` is b or a falsy value ('' / 0 / null / false), which is harmless in both kinds of sink
                return node.operator === '&&' ? next(node.right) : next(node.left) && next(node.right)
            case 'UnaryExpression':
                return true // typeof, !, - and void give a type name, a boolean, a number or undefined
            case 'CallExpression':
            case 'OptionalCallExpression':
                return this.safeCall(node, kind, ctx, depth)
            case 'MemberExpression':
            case 'OptionalMemberExpression': {
                const pathName = memberPath(node, ctx.template)
                if (kind === 'url' && pathName !== null && TRUSTED_URL_BASES.has(pathName)) return true
                if (pathName !== null && this.safeMember(pathName, kind, ctx, depth)) return true
                // a property of a sanitiser's result, e.g. sanitizeSvg(text).markup
                return kind === 'html' && this.safe(node.object, kind, ctx, depth + 1) && !node.computed
            }
            default:
                return false
        }
    }

    /** a URL built from parts is safe when it starts with a fixed safe prefix or a trusted base */
    safeUrlStart(node, ctx, depth) {
        node = unwrap(node)
        if (node.type === 'TemplateLiteral') {
            const head = node.quasis[0].value.cooked ?? ''
            if (head.trim() !== '') return SAFE_URL_PREFIX.test(head.trim())
            return node.expressions.length > 0 && this.safeUrlStart(node.expressions[0], ctx, depth + 1)
        }
        if (node.type === 'BinaryExpression' && node.operator === '+')
            return this.safeUrlStart(node.left, ctx, depth + 1)
        // base.replace(/\/$/, '') and the like keep the start of a trusted base
        if (
            (node.type === 'CallExpression' || node.type === 'OptionalCallExpression') &&
            /^(replace|trim|trimEnd|toString)$/.test(calleeName(node.callee) ?? '') &&
            /MemberExpression$/.test(unwrap(node.callee).type)
        )
            return this.safeUrlStart(unwrap(node.callee).object, ctx, depth + 1)
        const base = memberPath(node, ctx.template) ?? (node.type === 'Identifier' ? node.name : null)
        if (base !== null && TRUSTED_URL_BASES.has(base)) return true
        return this.safe(node, 'url', ctx, depth + 1)
    }

    safeCall(node, kind, ctx, depth) {
        const name = calleeName(node.callee)
        const callee = unwrap(node.callee)
        const sanitisers = kind === 'html' ? HTML_SANITISERS : URL_SANITISERS
        if (name !== null && sanitisers.has(name)) return true
        if (kind === 'html' && name === 'sanitize' && callee.type !== 'Identifier') {
            const object = unwrap(callee.object)
            return (
                (object.type === 'Identifier' && /^(DOMPurify|purifier)$/.test(object.name)) ||
                (object.type === 'CallExpression' && calleeName(object.callee) === 'getPurifier')
            )
        }
        if (kind === 'url' && name === 'createObjectURL') return true
        // a method of this component (template: `m(x)`, script: `this.m(x)`)
        const isOwn =
            (ctx.template && callee.type === 'Identifier') ||
            ((callee.type === 'MemberExpression' || callee.type === 'OptionalMemberExpression') &&
                unwrap(callee.object).type === 'ThisExpression')
        if (isOwn && name !== null && this.members.methods.has(name))
            return this.members.methods
                .get(name)
                .every((fn) => returnValues(fn).every((value) => this.safe(value, kind, { scope: fn }, depth + 1)))
        // a function declared in this file
        if (callee.type === 'Identifier') {
            const fns = []
            traverse(this.program, (child) => {
                if (child.type === 'FunctionDeclaration' && child.id?.name === name) fns.push(child)
            })
            if (fns.length)
                return fns.every((fn) =>
                    returnValues(fn).every((value) => this.safe(value, kind, { scope: fn }, depth + 1))
                )
        }
        return false
    }

    safeName(name, kind, ctx, depth) {
        if (!ctx.template) {
            const values = localValues(ctx.scope ?? this.program, name)
            if (values !== null)
                return values.every((value) => value !== null && this.safe(value, kind, ctx, depth + 1))
            return false
        }
        return this.safeMember(name, kind, ctx, depth)
    }

    /** a getter, a data field (initial value and every assignment) or a nested path of a data field */
    safeMember(pathName, kind, ctx, depth) {
        const { getters, fields, assignments } = this.members
        const ownCtx = (scope) => ({ scope })
        if (getters.has(pathName))
            return getters
                .get(pathName)
                .every((fn) => returnValues(fn).every((value) => this.safe(value, kind, ownCtx(fn), depth + 1)))

        const root = pathName.split('.')[0]
        if (!fields.has(root) && !assignments.has(pathName)) return false
        const assigned = assignments.get(pathName) ?? []
        const initial = pathName === root ? (fields.get(root) ?? []) : this.nestedInitial(fields.get(root), pathName)
        const values = [...initial.filter(Boolean), ...assigned]
        if (values.length === 0) return false
        return values.every((value) => {
            const scope = this.enclosingFunction(value)
            return this.safe(value, kind, ownCtx(scope), depth + 1)
        })
    }

    nestedInitial(roots = [], pathName) {
        const keys = pathName.split('.').slice(1)
        return roots.map((value) => {
            for (const key of keys) {
                value = unwrap(value)
                if (!value || value.type !== 'ObjectExpression') return null
                value = value.properties.find((prop) => propertyName(prop.key, prop.computed) === key)?.value
            }
            return value ?? null
        })
    }

    enclosingFunction(target) {
        let found = null
        traverse(this.program, (node, ancestors) => {
            if (node === target) found = [...ancestors].reverse().find(isFunction) ?? null
        })
        return found
    }
}

const parseScript = (code, file) =>
    babelParse(code, {
        sourceType: 'module',
        plugins: [
            ...(/\.(ts|tsx|vue)$/.test(file) ? ['typescript'] : []),
            ...(/\.(tsx|jsx)$/.test(file) ? ['jsx'] : []),
            'decorators-legacy',
        ],
        errorRecovery: true,
    })

const parseExpression = (exp) => {
    const program = babelParse(`(${exp})`, { plugins: ['typescript'], errorRecovery: true }).program
    return program.body[0]?.expression ?? null
}

const collapse = (text) => text.replace(/\s+/g, ' ').trim()

/** sinks in a script AST: [{ line, sink, expr, node, scope }] */
function scriptSinks(program, code, lineOffset) {
    const found = []
    const source = (node) => collapse(code.slice(node.start, node.end))
    const add = (sink, value, ancestors, at) =>
        found.push({
            line: (at ?? value).loc.start.line + lineOffset,
            sink,
            expr: value ? source(value) : '',
            node: value,
            scope: [...ancestors].reverse().find(isFunction) ?? null,
        })

    traverse(program, (node, ancestors) => {
        if (node.type === 'ImportDeclaration' && node.source.value === 'vue-toast-notification')
            return found.push({ line: node.loc.start.line + lineOffset, sink: 'toast', expr: node.source.value })
        if (
            (node.type === 'ImportExpression' ||
                (node.type === 'CallExpression' && /^(Import|Identifier)$/.test(node.callee.type))) &&
            ((node.type === 'ImportExpression' && node.source?.value === 'vue-toast-notification') ||
                ((node.callee?.type === 'Import' || node.callee?.name === 'require') &&
                    node.arguments?.[0]?.value === 'vue-toast-notification'))
        )
            return found.push({ line: node.loc.start.line + lineOffset, sink: 'toast', expr: 'vue-toast-notification' })

        if (node.type === 'AssignmentExpression') {
            const left = unwrap(node.left)
            if (left.type === 'Identifier' && left.name === 'location') return add('url', node.right, ancestors)
            if (left.type !== 'MemberExpression' && left.type !== 'OptionalMemberExpression') return
            const name = propertyName(left.property, left.computed)
            if (HTML_PROPS.has(name)) return add('html', node.right, ancestors)
            if (name === 'location' || name === 'href' || name === 'action' || name === 'formAction')
                return add('url', node.right, ancestors)
            return
        }
        if (node.type === 'ObjectProperty') {
            const name = propertyName(node.key, node.computed)
            if (HTML_PROPS.has(name)) add('html', node.value, ancestors)
            return
        }
        if (node.type !== 'CallExpression' && node.type !== 'OptionalCallExpression') return

        const name = calleeName(node.callee)
        const callee = unwrap(node.callee)
        const object =
            callee.type === 'MemberExpression' || callee.type === 'OptionalMemberExpression'
                ? unwrap(callee.object)
                : null
        const objectName = object
            ? object.type === 'Identifier'
                ? object.name
                : propertyName(object.property, object.computed)
            : null
        const args = node.arguments

        if (name === 'insertAdjacentHTML' && args[1]) return add('html', args[1], ancestors)
        if (/^(setHTMLUnsafe|parseHTMLUnsafe|createContextualFragment|parseFromString)$/.test(name ?? '') && args[0])
            return add('html', args[0], ancestors)
        if (/^(write|writeln)$/.test(name ?? '') && objectName === 'document' && args[0])
            return add('html', args[0], ancestors)
        if (name === 'setAttribute' && args.length >= 2) {
            const attr = propertyName(args[0], true)
            if (attr === null) return add('html', args[1], ancestors) // a computed attribute name: could be anything
            const lower = attr.toLowerCase()
            if (HTML_PROPS.has(attr) || lower === 'srcdoc') return add('html', args[1], ancestors)
            if (URL_ATTRS_ANY.has(lower) || lower === 'src' || lower === 'data') return add('url', args[1], ancestors)
            return
        }
        if (name === 'open' && args[0] && object !== null && /^(window|globalThis|self)$/.test(objectName ?? ''))
            return add('url', args[0], ancestors)
        if ((name === 'assign' || name === 'replace') && objectName === 'location' && args[0])
            return add('url', args[0], ancestors)
    })
    return found
}

/** sinks in a template AST: [{ line, sink, expr, node }] */
function templateSinks(root) {
    const found = []
    const add = (sink, exp, line) => {
        const node = exp === null ? null : parseExpression(exp)
        found.push({ line, sink, expr: collapse(exp ?? ''), node, template: true })
    }
    const visit = (element) => {
        for (const prop of element.props ?? []) {
            if (prop.type !== 7) continue
            const line = prop.loc.start.line
            const exp = prop.exp?.content ?? null
            if (prop.name === 'html') {
                add('html', exp, line)
                continue
            }
            if (prop.name !== 'bind') continue
            if (!prop.arg) {
                // v-bind="{ innerHTML: x, href: y }"
                const object = exp === null ? null : unwrap(parseExpression(exp))
                if (object?.type !== 'ObjectExpression') continue
                for (const property of object.properties) {
                    const name =
                        property.type === 'ObjectProperty' ? propertyName(property.key, property.computed) : null
                    const valueExp = property.value ? exp.slice(property.value.start - 1, property.value.end - 1) : null
                    if (HTML_PROPS.has(name)) add('html', valueExp, line)
                    else if (URL_ATTRS_ANY.has(name)) add('url', valueExp, line)
                }
                continue
            }
            if (!prop.arg.isStatic) {
                add('html', exp, line) // :[name]="value" could bind innerHTML or href
                continue
            }
            const name = prop.arg.content
            const lower = name.toLowerCase()
            if (HTML_PROPS.has(name) || lower === 'srcdoc' || lower === 'innerhtml' || lower === 'outerhtml')
                add('html', exp, line)
            else if (URL_ATTRS_ANY.has(name) || URL_ATTRS_ANY.has(lower)) add('url', exp, line)
            else if (lower === 'src' && URL_SRC_ELEMENTS.has(element.tag)) add('url', exp, line)
            else if (lower === 'data' && element.tag === 'object') add('url', exp, line)
        }
        for (const child of element.children ?? []) visit(child)
        for (const branch of element.branches ?? []) visit(branch)
    }
    visit(root)
    return found
}

/** returns [{ line, sink, expr, safe }] for every sink in a source file */
export function findSinks(source, file) {
    if (!file.endsWith('.vue')) {
        const program = parseScript(source, file).program
        const analysis = new Analysis(program)
        return scriptSinks(program, source, 0).map((sink) => ({
            line: sink.line,
            sink: sink.sink,
            expr: sink.expr,
            safe: sink.sink !== 'toast' && analysis.safe(sink.node, sink.sink, { scope: sink.scope }),
        }))
    }

    const { descriptor } = parse(source, { filename: file })
    const scripts = [descriptor.script, descriptor.scriptSetup].filter(Boolean)
    const sinks = []
    const programs = scripts.map((script) => {
        const program = parseScript(script.content, file).program
        const lineOffset = script.loc.start.line - 1
        sinks.push(...scriptSinks(program, script.content, lineOffset).map((sink) => ({ ...sink, program })))
        return program
    })
    const merged = { type: 'Program', body: programs.flatMap((program) => program.body) }
    const analysis = new Analysis(merged)
    if (descriptor.template?.ast) sinks.push(...templateSinks(descriptor.template.ast))

    return sinks.map((sink) => ({
        line: sink.line,
        sink: sink.sink,
        expr: sink.expr,
        safe:
            sink.sink !== 'toast' &&
            sink.node !== null &&
            analysis.safe(sink.node, sink.sink, sink.template ? { template: true } : { scope: sink.scope }),
    }))
}

/**
 * checks every source file under the paths; returns [{ file, line, message }]
 * @param {string[]} targets
 * @param {Record<string, { sink: string, expr: string, safe: string }[]>} [reviewed]
 */
export function checkPaths(targets, reviewed = REVIEWED) {
    const findings = []
    const files = targets.flatMap(walk).sort()
    const used = new Set()

    for (const file of files) {
        const key = file.split(path.sep).join('/')
        const entries = reviewed[key] ?? []
        for (const sink of findSinks(fs.readFileSync(file, 'utf8'), file)) {
            if (sink.safe) continue
            const entry = entries.find((candidate) => candidate.sink === sink.sink && candidate.expr === sink.expr)
            if (entry) {
                used.add(entry)
                continue
            }
            const fix =
                sink.sink === 'url'
                    ? 'wrap it in safeUrl() (src/plugins/sanitizeHtml.ts)'
                    : sink.sink === 'toast'
                      ? "use '@/plugins/toast' instead"
                      : 'render the output of sanitizeHtml, textToHtml or escapeHtml (src/plugins/sanitizeHtml.ts)'
            findings.push({
                file,
                line: sink.line,
                message: `unproven ${sink.sink} sink "${sink.expr}": ${fix}, or list it in REVIEWED in this script`,
            })
        }
    }
    for (const [file, entries] of Object.entries(reviewed)) {
        if (!files.some((f) => f.split(path.sep).join('/') === file)) continue
        for (const entry of entries.filter((candidate) => !used.has(candidate)))
            findings.push({
                file,
                line: 1,
                message: `${entry.sink} sink "${entry.expr}" is gone: remove it from REVIEWED`,
            })
    }

    return findings
}

function walk(target) {
    const stat = fs.statSync(target)
    if (stat.isFile()) return /\.(vue|ts|tsx|js|jsx|mjs)$/.test(target) && !target.endsWith('.d.ts') ? [target] : []

    return fs
        .readdirSync(target)
        .filter((name) => !name.startsWith('.') && name !== 'node_modules')
        .flatMap((name) => walk(path.join(target, name)))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const targets = process.argv.length > 2 ? process.argv.slice(2) : ['src']
    const findings = checkPaths(targets)
    for (const finding of findings) console.log(`${finding.file}:${finding.line}  ${finding.message}`)
    const count = findings.length
    if (count) {
        console.log(`\n${count} unproven HTML or URL sink(s)`)
        process.exit(1)
    }
    console.log('check-html-sinks: every HTML and URL sink renders sanitised output')
}
