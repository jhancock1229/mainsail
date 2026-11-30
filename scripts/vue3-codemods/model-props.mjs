#!/usr/bin/env node
// Plan section 2.4 / 4.4: custom components that use @VModel / @Model move from value + input to
// modelValue + update:modelValue, so parents that bind `:value` and listen to `@input` are rewritten:
//   <settings-row :value="x" @input="x = $event">   ->   <settings-row v-model="x">
//   <settings-row :value="x" @input="onInput">      ->   <settings-row :model-value="x" @update:model-value="onInput">
// Vuetify (`v-*`) tags are not touched, see vuetify-template.mjs. A component that emits its own `input`
// event (ShellTabs) is not touched either, as long as the caller passes the set of v-model components.
import fs from 'node:fs'
import path from 'node:path'
import {
    applyEdits,
    attrInfo,
    attrRemovalRange,
    kebab,
    makeReporter,
    parseTemplate,
    valueText,
    walkElements,
} from './lib/sfc.mjs'
import { isMain, main } from './lib/run.mjs'

export const name = 'model-props'
export const appliesTo = (file) => file.endsWith('.vue')

const BUILTIN = new Set(['router-link', 'router-view', 'transition-group', 'keep-alive', 'transition', 'teleport'])

const normalise = (tag) => kebab(tag).replace(/-/g, '')

export function isCustomComponent(rawName) {
    if (BUILTIN.has(kebab(rawName))) return false
    if (/^v-/.test(rawName) || /^V[A-Z]/.test(rawName)) return false
    return rawName.includes('-') || /^[A-Z]/.test(rawName)
}

/** Names (lowercase, no dashes) of the components in these files that declare @VModel or @Model. */
export function scanModelComponents(files) {
    const set = new Set()
    for (const file of files) {
        if (!file.endsWith('.vue')) continue
        if (/@(VModel|Model)\(/.test(fs.readFileSync(file, 'utf8'))) set.add(normalise(path.basename(file, '.vue')))
    }
    return set
}

/**
 * @param {string} source
 * @param {string} file
 * @param {{ modelComponents?: Set<string> }} [options] components known to use v-model. Without it every custom tag is converted.
 */
export function transform(source, file, options = {}) {
    if (!/:value|v-bind:value|@input|v-on:input/.test(source)) return { output: source, report: [] }
    const reporter = makeReporter(file, source)
    const root = parseTemplate(source)
    const edits = []
    walkElements(root, (el) => {
        const raw = el.rawName ?? el.name
        if (!isCustomComponent(raw)) return
        const attrs = el.startTag.attributes
        const bind = attrs.find((a) => {
            const i = attrInfo(a)
            return i.directive && i.dir === 'bind' && i.arg === 'value' && i.modifiers.length === 0
        })
        const on = attrs.find((a) => {
            const i = attrInfo(a)
            return i.directive && i.dir === 'on' && i.arg === 'input'
        })
        if (!bind && !on) return
        if (on && attrInfo(on).modifiers.length > 0) {
            reporter.manual(on.range[0], 'model-props/modifier', `<${raw}> @input with modifiers: convert by hand`)
            return
        }
        const known = options.modelComponents
        if (known && !known.has(normalise(raw))) {
            if (bind && on)
                reporter.info(
                    el.range[0],
                    'model-props/skipped',
                    `<${raw}> does not use @VModel/@Model, :value and @input left unchanged`
                )
            return
        }
        if (!known && (!bind || !on)) {
            reporter.manual(
                el.range[0],
                'model-props/lone',
                `<${raw}> has only ${bind ? ':value' : '@input'}: convert by hand if the child uses v-model`
            )
            return
        }
        const val = bind ? valueText(source, bind)?.trim() : null
        const handler = on ? valueText(source, on)?.trim() : null
        if (bind && on) {
            const m = /^([\s\S]+?)\s*=\s*\$event$/.exec(handler ?? '')
            if (m && val && m[1].trim() === val) {
                edits.push({ start: bind.range[0], end: bind.range[1], text: `v-model="${val}"` })
                const [s, e] = attrRemovalRange(source, on)
                edits.push({ start: s, end: e, text: '' })
                return
            }
        }
        if (bind) edits.push({ start: bind.range[0], end: bind.range[1], text: `:model-value="${val}"` })
        if (on) edits.push({ start: on.range[0], end: on.range[1], text: `@update:model-value="${handler}"` })
        if (bind && on) {
            reporter.info(
                el.range[0],
                'model-props/split',
                `<${raw}> :value + @input became :model-value + @update:model-value`
            )
        }
    })
    return { output: applyEdits(source, edits), report: reporter.entries }
}

export const codemod = { name, appliesTo, transform }

if (isMain(import.meta.url))
    main([codemod], process.argv.slice(2), (files) => ({ modelComponents: scanModelComponents(files) }))
