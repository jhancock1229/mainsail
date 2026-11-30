#!/usr/bin/env node
// Plan section 4.5 (125 slots in 76 files):
//   #activator="{ on, attrs }" + v-bind="attrs" v-on="on"   ->   #activator="{ props }" + v-bind="props"
// Handles the long form v-slot:activator, the typo'd `{ on, attr }`, renamed bindings ({ on: onMenu }) and
// the nested menu + tooltip case. Slots are converted one at a time, outermost first, and the template is parsed
// again after each one, so edits never overlap.
import {
    applyEdits,
    attrInfo,
    attrRemovalRange,
    makeReporter,
    parseTemplate,
    valueText,
    walkElements,
} from './lib/sfc.mjs'
import { isMain, main } from './lib/run.mjs'

export const name = 'activator-slots'
export const appliesTo = (file) => file.endsWith('.vue')

const isTemplate = (el) => el.name === 'template'
const SLOT_KEYS = new Set(['on', 'attrs', 'attr'])

function activatorAttr(el) {
    if (!isTemplate(el)) return null
    return (
        el.startTag.attributes.find((a) => {
            const i = attrInfo(a)
            return i.directive && i.dir === 'slot' && i.arg === 'activator'
        }) ?? null
    )
}

/** Parse "{ on, attrs: a, other = 1 }" into entries, or null when it is not a destructure. */
function parseDestructure(text) {
    const m = /^\s*\{([\s\S]*)\}\s*$/.exec(text)
    if (!m) return null
    const parts = []
    let depth = 0
    let cur = ''
    for (const ch of m[1]) {
        if ('([{'.includes(ch)) depth++
        if (')]}'.includes(ch)) depth--
        if (ch === ',' && depth === 0) {
            parts.push(cur)
            cur = ''
        } else cur += ch
    }
    if (cur.trim()) parts.push(cur)
    const entries = []
    for (const part of parts) {
        const e = /^\s*([\w$]+)\s*(?::\s*([\w$]+))?\s*(=[\s\S]*)?$/.exec(part)
        if (!e) return null
        entries.push({ key: e[1], local: e[2] ?? e[1], raw: part.trim() })
    }
    return entries
}

const camel = (s) => s.replace(/-([a-z0-9])/g, (_m, c) => c.toUpperCase())
const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1)

function deriveName(slot, entries, tag) {
    const on = entries.find((e) => e.key === 'on')
    const attrs = entries.find((e) => e.key === 'attrs' || e.key === 'attr')
    const custom = [on, attrs].find((e) => e && e.local !== e.key)
    if (custom) {
        const base = lowerFirst(custom.local.replace(/^on(?=[A-Z])/, '').replace(/Attrs?$/, ''))
        return base ? `${base}Props` : 'props'
    }
    if (slot.nested) return `${camel(tag.replace(/^v-/, ''))}Props`
    return 'props'
}

function containsActivator(el) {
    let found = false
    for (const child of el.children) {
        if (child.type !== 'VElement') continue
        if (activatorAttr(child)) return true
        found = found || containsActivator(child)
    }
    return found
}

/** Descendant elements of el, skipping nested activator slots that rebind one of the outer names. */
function collectScope(source, el, rebound, out) {
    for (const child of el.children) {
        if (child.type !== 'VElement') continue
        const attr = activatorAttr(child)
        if (attr) {
            const ents = parseDestructure(valueText(source, attr) ?? '')
            if (ents && ents.some((e) => rebound.has(e.local))) continue
        }
        out.push(child)
        collectScope(source, child, rebound, out)
    }
    return out
}

const wordRe = (word) => new RegExp(`(?<![\\w$])(?<![^.]\\.)${word.replace(/\$/g, '\\$')}(?![\\w$])`, 'g')

function convertOne(source, file) {
    const reporter = makeReporter(file, source)
    const root = parseTemplate(source)
    if (!root) return null

    let target = null
    walkElements(root, (el, ancestors) => {
        if (target) return
        const attr = activatorAttr(el)
        if (!attr) return
        const entries = parseDestructure(valueText(source, attr) ?? '')
        if (!entries) {
            return
        }
        if (!entries.some((e) => SLOT_KEYS.has(e.key))) return
        target = { el, attr, entries, ancestors }
    })
    if (!target) return null

    const { el, attr, entries, ancestors } = target
    const parent = ancestors[ancestors.length - 1]
    const tag = parent ? (parent.rawName ?? parent.name) : 'slot'
    const nested = ancestors.some((a) => activatorAttr(a)) || containsActivator(el)
    const newName = deriveName({ nested }, entries, tag)

    const onEntry = entries.find((e) => e.key === 'on')
    const attrsEntry = entries.find((e) => e.key === 'attrs' || e.key === 'attr')
    if (entries.some((e) => e.key === 'attr')) {
        reporter.info(
            attr.range[0],
            'activator-slots/typo',
            'activator scope destructures `attr` (typo for attrs); treated as attrs'
        )
    }
    const aliases = [onEntry?.local, attrsEntry?.local].filter(Boolean)

    const edits = []
    const quote = source[attr.value.range[0]]
    const others = entries.filter((e) => !SLOT_KEYS.has(e.key)).map((e) => e.raw)
    const propsEntry = newName === 'props' ? 'props' : `props: ${newName}`
    edits.push({
        start: attr.value.range[0],
        end: attr.value.range[1],
        text: `${quote}{ ${[propsEntry, ...others].join(', ')} }${quote}`,
    })

    const rebound = new Set(entries.map((e) => e.local))
    for (const child of collectScope(source, el, rebound, [])) {
        const handled = new Set()
        const attrs = child.startTag.attributes
        const bindSimple = attrs.find((a) => {
            const i = attrInfo(a)
            return (
                i.directive &&
                i.dir === 'bind' &&
                i.arg === null &&
                !i.dynamicArg &&
                attrsEntry &&
                valueText(source, a)?.trim() === attrsEntry.local
            )
        })
        const onSimple = attrs.find((a) => {
            const i = attrInfo(a)
            return (
                i.directive &&
                i.dir === 'on' &&
                i.arg === null &&
                !i.dynamicArg &&
                onEntry &&
                valueText(source, a)?.trim() === onEntry.local
            )
        })
        const complexOn = attrs.find((a) => {
            const i = attrInfo(a)
            return i.directive && i.dir === 'on' && i.arg === null && a !== onSimple && refs(valueText(source, a) ?? '')
        })

        function refs(text) {
            return aliases.some((al) => wordRe(al).test(text))
        }
        const rewrite = (text) => aliases.reduce((t, al) => t.replace(wordRe(al), newName), text)

        if (complexOn) {
            handled.add(complexOn)
            edits.push({
                start: complexOn.range[0],
                end: complexOn.range[1],
                text: `v-bind="${rewrite(valueText(source, complexOn))}"`,
            })
            reporter.manual(
                complexOn.range[0],
                'activator-slots/merge',
                'v-on object merged into v-bind: check that merged handlers and attributes do not collide (use mergeProps if they do)'
            )
            if (bindSimple) {
                handled.add(bindSimple)
                const [s, e] = attrRemovalRange(source, bindSimple)
                edits.push({ start: s, end: e, text: '' })
            }
            if (onSimple) {
                handled.add(onSimple)
                const [s, e] = attrRemovalRange(source, onSimple)
                edits.push({ start: s, end: e, text: '' })
            }
        } else if (bindSimple && onSimple) {
            handled.add(bindSimple).add(onSimple)
            edits.push({ start: bindSimple.value.range[0], end: bindSimple.value.range[1], text: `"${newName}"` })
            const [s, e] = attrRemovalRange(source, onSimple)
            edits.push({ start: s, end: e, text: '' })
        } else if (bindSimple) {
            handled.add(bindSimple)
            edits.push({ start: bindSimple.value.range[0], end: bindSimple.value.range[1], text: `"${newName}"` })
        } else if (onSimple) {
            handled.add(onSimple)
            edits.push({ start: onSimple.range[0], end: onSimple.range[1], text: `v-bind="${newName}"` })
        }

        for (const a of attrs) {
            if (handled.has(a) || !a.directive || !a.value) continue
            if (attrInfo(a).dir === 'slot') continue
            const text = valueText(source, a)
            if (text !== null && refs(text)) {
                edits.push({ start: a.value.range[0] + 1, end: a.value.range[1] - 1, text: rewrite(text) })
                reporter.manual(
                    a.range[0],
                    'activator-slots/expression',
                    `expression uses the old activator scope (${aliases.join(', ')}): check it by hand`
                )
            }
        }
    }
    return { output: applyEdits(source, edits), report: reporter.entries }
}

/** Report slots that look like activator slots but cannot be converted mechanically. */
function reportSkipped(source, file) {
    const reporter = makeReporter(file, source)
    const root = parseTemplate(source)
    walkElements(root, (el) => {
        const attr = activatorAttr(el)
        if (!attr) return
        const text = valueText(source, attr)
        if (text === null || text.trim() === '') return
        const entries = parseDestructure(text)
        if (!entries)
            reporter.manual(
                attr.range[0],
                'activator-slots/scope',
                `activator scope "${text.trim()}" is not a destructure: convert by hand`
            )
    })
    return reporter.entries
}

/** @returns {{ output: string, report: import('./lib/sfc.mjs').ReportEntry[] }} */
export function transform(source, file) {
    if (!/activator/.test(source)) return { output: source, report: [] }
    const report = []
    let current = source
    for (let i = 0; i < 500; i++) {
        const step = convertOne(current, file)
        if (!step) break
        current = step.output
        report.push(...step.report)
    }
    report.push(...reportSkipped(current, file))
    return { output: current, report }
}

export const codemod = { name, appliesTo, transform }

if (isMain(import.meta.url)) main([codemod], process.argv.slice(2))
