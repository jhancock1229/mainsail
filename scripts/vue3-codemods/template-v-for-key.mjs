#!/usr/bin/env node
// B0 spike finding C1: `<template v-for>` with the key on a child element.
//
// Vue 2 could not key a <template>, so the key sat on the children. Vue 3 refuses to compile that:
// "<template v-for> key should be placed on the <template> tag". The compiler checks the direct child elements
// of the <template v-for>.
//
//   <template v-for="item in items">                <template v-for="item in items" :key="item.id">
//       <v-divider :key="item.id" />          ->        <v-divider />
//       <v-list-item :key="item.id" />                  <v-list-item />
//   </template>                                     </template>
//
//  - The key moves up with its own spelling (`:key`, `v-bind:key` or a static `key`) and is removed from every
//    direct child.
//  - Children that disagree (`:key="'a' + i"` and `:key="'b' + i"`): the first key wins, the others are removed
//    and the case is reported, because the template key now has to stay unique for both children.
//  - A direct child with its own `v-for` or a `v-if` / `v-else-if` / `v-else` keeps its key: Vue 3 accepts it
//    there (checked against @vue/compiler-sfc 3.5, which only rejects keys on plain children).
//  - A <template v-for> that already has a key only has the child keys removed when they are identical to it.
// Nested <template v-for> are handled one by one. Keys on deeper descendants are valid Vue 3 and stay.
import { applyEdits, attrInfo, attrRemovalRange, makeReporter, parseTemplate, walkElements } from './lib/sfc.mjs'
import { isMain, main } from './lib/run.mjs'

export const name = 'template-v-for-key'
export const appliesTo = (file) => file.endsWith('.vue')

const isKey = (a) => {
    const i = attrInfo(a)
    return i.directive ? i.dir === 'bind' && i.arg === 'key' && !i.dynamicArg : i.name === 'key'
}
const isDir = (a, dir) => {
    const i = attrInfo(a)
    return i.directive && i.dir === dir
}
const normalise = (text) => text.replace(/\s+/g, ' ').trim()

export function transform(source, file) {
    if (!/<template\b/.test(source) || !/\bv-for\b/.test(source)) return { output: source, report: [] }
    const reporter = makeReporter(file, source)
    const root = parseTemplate(source)
    const edits = []

    walkElements(root, (el) => {
        if (el === root || el.name !== 'template') return
        const attrs = el.startTag.attributes
        const vFor = attrs.find((a) => isDir(a, 'for'))
        if (!vFor) return

        const children = el.children.filter((c) => c.type === 'VElement')
        const keyed = []
        for (const child of children) {
            const key = child.startTag.attributes.find(isKey)
            if (key) keyed.push({ child, key })
        }
        if (keyed.length === 0) return

        // Only plain children are a compile error. Vue 3 accepts a key on a child that has its own v-for (the key
        // belongs to the inner loop) or a v-if / v-else-if / v-else (it becomes a branch of a conditional), so those
        // keys stay where they are (checked against @vue/compiler-sfc 3.5).
        const KEEP = ['for', 'if', 'else-if', 'else']
        const movable = keyed.filter(
            ({ child }) => !child.startTag.attributes.some((a) => KEEP.some((d) => isDir(a, d)))
        )
        if (movable.length === 0) return

        const text = (a) => source.slice(a.range[0], a.range[1])
        const own = attrs.find(isKey)
        const first = movable[0].key
        const firstText = normalise(text(first))
        const distinct = new Set(movable.map(({ key }) => normalise(text(key))))

        if (own) {
            const ownText = normalise(text(own))
            for (const { key } of movable) {
                if (normalise(text(key)) === ownText) {
                    const [s, e] = attrRemovalRange(source, key)
                    edits.push({ start: s, end: e, text: '' })
                } else {
                    reporter.manual(
                        key.range[0],
                        'template-v-for-key/conflict',
                        '<template v-for> already has a key that differs from the key on this child: merge by hand'
                    )
                }
            }
            return
        }

        // new key on the <template>, placed right after v-for and keeping the layout of the start tag
        const before = source.slice(0, vFor.range[0])
        const lineStartIdx = before.lastIndexOf('\n') + 1
        const ownLine = /^[ \t]*$/.test(before.slice(lineStartIdx))
        const insertion = ownLine ? `\n${before.slice(lineStartIdx)}${text(first)}` : ` ${text(first)}`
        edits.push({ start: vFor.range[1], end: vFor.range[1], text: insertion })
        for (const { key } of movable) {
            const [s, e] = attrRemovalRange(source, key)
            edits.push({ start: s, end: e, text: '' })
        }
        if (distinct.size > 1) {
            // Fine when the first key still contains a v-for variable: it is then unique per iteration.
            const loopVars = new Set(
                source
                    .slice(vFor.value.range[0] + 1, vFor.value.expression.right.range[0])
                    .match(/[A-Za-z_$][\w$]*/g) ?? []
            )
            const unique = (firstText.match(/[A-Za-z_$][\w$]*/g) ?? []).some((id) => loopVars.has(id))
            reporter[unique ? 'info' : 'manual'](
                el.range[0],
                unique ? 'template-v-for-key/differing' : 'template-v-for-key/multiple',
                `<template v-for> children had ${distinct.size} different keys: the first one (${firstText}) now keys the template${unique ? '' : ', it does not use the v-for variables: check that it is unique'}`
            )
        } else {
            reporter.info(
                el.range[0],
                'template-v-for-key/moved',
                `key moved from ${movable.length} child element(s) to <template v-for>`
            )
        }
    })
    return { output: applyEdits(source, edits), report: reporter.entries }
}

export const codemod = { name, appliesTo, transform }

if (isMain(import.meta.url)) main([codemod], process.argv.slice(2))
