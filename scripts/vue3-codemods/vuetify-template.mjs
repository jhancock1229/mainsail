#!/usr/bin/env node
// Plan section 4: Vuetify 2 -> 3 tag, prop, event, slot and class rewrites in templates.
// Only static, unambiguous cases are rewritten. Dynamic bindings (`:dense="cond"`), props whose new value
// depends on context and removed components are reported for a hand fix, so the report is the work list.
// The append / append-outer family of text fields is only converted when the element still uses a name that
// exists in Vuetify 2 only (append-outer-icon, @click:append-outer, #append-outer). A lone `append-icon` cannot be
// told from Vuetify 3 code, so converting it would not be idempotent. It is reported instead.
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

export const name = 'vuetify-template'
export const appliesTo = (file) => file.endsWith('.vue')

const TAG_RENAMES = {
    'v-subheader': 'v-list-subheader',
    'v-simple-table': 'v-table',
    'v-simple-checkbox': 'v-checkbox-btn',
    'v-tabs-items': 'v-tabs-window',
    'v-tab-item': 'v-tabs-window-item',
    'v-expansion-panel-header': 'v-expansion-panel-title',
    'v-expansion-panel-content': 'v-expansion-panel-text',
}
const REMOVED_TAGS = {
    'v-list-item-content': 'removed: put the content in v-list-item or its title / subtitle slots (shimmed in B1)',
    'v-list-item-icon': 'removed: use prepend-icon or the #prepend slot',
    'v-list-item-avatar': 'removed: use v-avatar in the #prepend slot',
    'v-list-item-action': 'layout differs: put it in the #append slot',
    'v-data-table':
        'headers text/value -> title/key, item-key -> item-value, sort-by/sort-desc, #item slot props, :options.sync',
    'v-treeview': 'different item and activation API',
    'v-hover': 'slot { hover } becomes { isHovering, props } and needs v-bind="props"',
    'v-color-picker': 'the update:color event is gone, it emits update:modelValue',
}
const INPUT_TAGS = new Set(['v-text-field', 'v-textarea', 'v-select', 'v-autocomplete', 'v-combobox', 'v-file-input'])
const FIELD_TAGS = new Set([...INPUT_TAGS, 'v-checkbox', 'v-switch', 'v-radio-group', 'v-slider', 'v-range-slider'])
const SIZE_TAGS = new Set(['v-btn', 'v-icon', 'v-chip', 'v-avatar', 'v-timeline-item'])
const MODEL_TAGS = new Set([
    'v-dialog',
    'v-menu',
    'v-navigation-drawer',
    'v-snackbar',
    'v-tooltip',
    'v-overlay',
    'v-bottom-sheet',
])
const CHANGE_TAGS = new Set([
    ...INPUT_TAGS,
    'v-checkbox',
    'v-switch',
    'v-radio-group',
    'v-btn-toggle',
    'v-item-group',
    'v-tabs',
])
const LOCATION_TAGS = new Set(['v-tooltip', 'v-menu', 'v-snackbar'])
const LAYOUT_TAGS = new Set(['v-app-bar', 'v-navigation-drawer', 'v-footer', 'v-system-bar', 'v-bottom-navigation'])
// Vuetify 3 subtracts 16px from the height of these when density is compact
const HEIGHT_TAGS = new Set(['v-toolbar', 'v-app-bar'])
const NO_DENSE = new Set(['v-row', 'v-col', 'v-container'])
const SIZES = ['x-small', 'small', 'large', 'x-large']
const COLORS = new Set(
    'red pink purple deep-purple indigo blue light-blue cyan teal green light-green lime yellow amber orange deep-orange brown blue-grey grey'.split(
        ' '
    )
)
const TYPOGRAPHY = {
    'body-1': 'text-body-1',
    'body-2': 'text-body-2',
    caption: 'text-caption',
    overline: 'text-overline',
    'subtitle-1': 'text-subtitle-1',
    'subtitle-2': 'text-subtitle-2',
    title: 'text-h6',
    headline: 'text-h5',
}
const EMPHASIS = {
    'text--primary': 'text-high-emphasis',
    'text--secondary': 'text-medium-emphasis',
    'text--disabled': 'text-disabled',
}

const pascal = (k) => k.replace(/(^|-)([a-z0-9])/g, (_m, _d, c) => c.toUpperCase())

/** Rewrite the tokens of a static class attribute, or return null when nothing changes. */
export function rewriteClasses(value, onAmbiguous = () => {}) {
    const tokens = value.split(/\s+/).filter(Boolean)
    const out = new Map(tokens.map((t) => [t, t]))
    const textColors = tokens.filter((t) => /^[a-z]+(-[a-z]+)*--text$/.test(t) && !/^(text|theme)--/.test(t))
    const mods = tokens.filter(
        (t) => /^(lighten|darken|accent)-\d$/.test(t) || /^text--(lighten|darken|accent)-\d$/.test(t)
    )
    const bgColors = tokens.filter((t) => COLORS.has(t))
    const textMods = mods.filter((t) => t.startsWith('text--'))
    const bareMods = mods.filter((t) => !t.startsWith('text--'))
    for (const t of tokens) {
        if (EMPHASIS[t]) out.set(t, EMPHASIS[t])
        if (TYPOGRAPHY[t]) out.set(t, TYPOGRAPHY[t])
    }
    if (textColors.length === 1 && textMods.length <= 1) {
        const color = textColors[0].replace(/--text$/, '')
        const mod = textMods[0]?.replace(/^text--/, '')
        out.set(textColors[0], mod ? `text-${color}-${mod}` : `text-${color}`)
        if (textMods[0]) out.set(textMods[0], '')
    } else if (textColors.length > 0 || textMods.length > 0) {
        if (textColors.length !== 0 || textMods.length !== 0) onAmbiguous('several text color classes: convert by hand')
    }
    if (bareMods.length === 1 && bgColors.length === 1 && textColors.length === 0) {
        out.set(bgColors[0], `bg-${bgColors[0]}-${bareMods[0]}`)
        out.set(bareMods[0], '')
    } else if (bareMods.length > 0 && !(bareMods.length === 1 && textColors.length > 0)) {
        onAmbiguous('color modifier class without a single color class: convert by hand')
    }
    const next = [...out.values()].filter(Boolean).join(' ')
    return next === tokens.join(' ') ? null : next
}

export function transform(source, file) {
    if (!/<(template|v-|V[A-Z])/.test(source) && !/class=/.test(source)) return { output: source, report: [] }
    const reporter = makeReporter(file, source)
    const root = parseTemplate(source)
    const edits = []

    walkElements(root, (el, ancestors) => {
        const raw = el.rawName ?? el.name
        const tag = kebab(raw)
        const isVuetify = tag.startsWith('v-')
        const attrs = el.startTag.attributes
        const touched = new Set()
        const info = new Map(attrs.map((a) => [a, attrInfo(a)]))
        const edit = (attr, text) => {
            touched.add(attr)
            edits.push({ start: attr.range[0], end: attr.range[1], text })
        }
        const remove = (attr) => {
            touched.add(attr)
            const [s, e] = attrRemovalRange(source, attr)
            edits.push({ start: s, end: e, text: '' })
        }
        const free = (a) => a && !touched.has(a)
        const flag = (n) => attrs.find((a) => !info.get(a).directive && info.get(a).name === n && !a.value)
        const staticAttr = (n) => attrs.find((a) => !info.get(a).directive && info.get(a).name === n)
        const bound = (n) =>
            attrs.find((a) => info.get(a).directive && info.get(a).dir === 'bind' && info.get(a).arg === n)
        const listener = (n) =>
            attrs.find((a) => info.get(a).directive && info.get(a).dir === 'on' && info.get(a).arg === n)
        const anyProp = (n) => staticAttr(n) ?? bound(n)
        const hasAttr = (n) => !!anyProp(n)
        /** rename a static attribute or the argument of a bound one, keeping its value */
        const rename = (attr, to) => {
            touched.add(attr)
            const target = info.get(attr).directive ? attr.key.argument : attr.key
            edits.push({ start: target.range[0], end: target.range[1], text: to })
        }
        const renameListener = (attr, to) => {
            touched.add(attr)
            edits.push({ start: attr.key.argument.range[0], end: attr.key.argument.range[1], text: to })
        }
        const dynamic = (n, why = 'dynamic binding') => {
            const b = bound(n)
            if (b && free(b)) {
                touched.add(b)
                reporter.manual(b.range[0], `vuetify-template/dynamic-${n}`, `<${raw}> :${n}: ${why}, convert by hand`)
            }
        }

        // ---- tags
        if (TAG_RENAMES[tag]) {
            const to = /^[A-Z]/.test(raw) ? pascal(TAG_RENAMES[tag]) : TAG_RENAMES[tag]
            edits.push({ start: el.startTag.range[0] + 1, end: el.startTag.range[0] + 1 + raw.length, text: to })
            if (el.endTag)
                edits.push({ start: el.endTag.range[0] + 2, end: el.endTag.range[0] + 2 + raw.length, text: to })
        }
        if (REMOVED_TAGS[tag]) reporter.manual(el.range[0], `vuetify-template/${tag}`, `<${raw}> ${REMOVED_TAGS[tag]}`)

        // ---- classes (any element)
        const cls = staticAttr('class')
        if (cls?.value) {
            const next = rewriteClasses(valueText(source, cls), (msg) =>
                reporter.manual(cls.range[0], 'vuetify-template/class', msg)
            )
            if (next !== null) edits.push({ start: cls.value.range[0] + 1, end: cls.value.range[1] - 1, text: next })
        }

        if (!isVuetify) return

        // ---- variant
        const variantFlags = []
        if (flag('outlined')) variantFlags.push(['outlined', 'outlined'])
        if (tag === 'v-btn' && flag('text')) variantFlags.push(['text', 'text'])
        if (flag('depressed')) variantFlags.push(['depressed', 'flat'])
        if (INPUT_TAGS.has(tag) && flag('filled')) variantFlags.push(['filled', 'filled'])
        if (INPUT_TAGS.has(tag) && flag('solo')) variantFlags.push(['solo', 'solo'])
        if (variantFlags.length === 1 && !hasAttr('variant')) {
            edit(flag(variantFlags[0][0]), `variant="${variantFlags[0][1]}"`)
        } else if (variantFlags.length > 0) {
            reporter.manual(
                el.range[0],
                'vuetify-template/variant',
                `<${raw}> has several variant props (${variantFlags.map((v) => v[0]).join(', ')}) or a variant already: convert by hand`
            )
        }
        for (const n of ['outlined', 'depressed', 'filled', 'solo']) dynamic(n)
        if (tag === 'v-btn') dynamic('text')

        // ---- density, size, rounded
        if (!NO_DENSE.has(tag)) {
            const d = flag('dense')
            const height = HEIGHT_TAGS.has(tag) ? anyProp('height') : null
            // Vuetify 2 let an explicit height win over dense. Vuetify 3 takes 16px off the height for
            // density="compact" (a 48px toolbar renders 32px), so the converted prop would shrink it silently.
            // Dropping dense keeps the rendered height, which is what the Vuetify 2 template showed.
            if (height && d) {
                remove(d)
                reporter.info(
                    d.range[0],
                    'vuetify-template/dense-height',
                    `<${raw}> dense dropped instead of density="compact": it has an explicit height (${height.value ? valueText(source, height) : 'bare'}), and compact would subtract 16px from it`
                )
            } else if (height && bound('dense')) {
                touched.add(bound('dense'))
                reporter.manual(
                    bound('dense').range[0],
                    'vuetify-template/dense-height',
                    `<${raw}> :dense with an explicit height: density="compact" would subtract 16px from the height, drop :dense or fold it into the height by hand`
                )
            } else if (d && !hasAttr('density')) edit(d, 'density="compact"')
            else if (d)
                reporter.manual(
                    d.range[0],
                    'vuetify-template/density',
                    `<${raw}> has dense and density: convert by hand`
                )
            dynamic('dense')
        }
        if (SIZE_TAGS.has(tag)) {
            const found = SIZES.filter((s) => flag(s))
            if (found.length === 1 && !hasAttr('size')) edit(flag(found[0]), `size="${found[0]}"`)
            else if (found.length > 0)
                reporter.manual(
                    el.range[0],
                    'vuetify-template/size',
                    `<${raw}> has several size props or a size already: convert by hand`
                )
            for (const s of SIZES) dynamic(s)
        }
        if (flag('tile')) {
            if (hasAttr('rounded'))
                reporter.manual(el.range[0], 'vuetify-template/tile', `<${raw}> has tile and rounded: convert by hand`)
            else edit(flag('tile'), 'rounded="0"')
        }
        dynamic('tile')

        // ---- location
        if (tag === 'v-icon') {
            if (flag('left')) rename(flag('left'), 'start')
            if (flag('right')) rename(flag('right'), 'end')
        }
        if (LOCATION_TAGS.has(tag)) {
            const sides = ['top', 'bottom', 'left', 'right'].filter((s) => flag(s))
            if (sides.length > 0 && !hasAttr('location')) {
                const first = flag(sides[0])
                edit(first, `location="${sides.join(' ')}"`)
                for (const s of sides.slice(1)) remove(flag(s))
                if (sides.length > 1)
                    reporter.info(
                        first.range[0],
                        'vuetify-template/location',
                        `<${raw}> ${sides.join(' ')} merged into location: check the placement`
                    )
            } else if (sides.length > 0) {
                reporter.manual(
                    el.range[0],
                    'vuetify-template/location',
                    `<${raw}> has side props and location: convert by hand`
                )
            }
            for (const s of ['top', 'bottom', 'left', 'right']) dynamic(s)
            if (tag === 'v-menu') {
                const oy = anyProp('offset-y')
                if (oy) {
                    const inf = info.get(oy)
                    if (!inf.directive || valueText(source, oy)?.trim() === 'true') remove(oy)
                    else dynamic('offset-y')
                }
                if (hasAttr('offset-x'))
                    reporter.manual(
                        el.range[0],
                        'vuetify-template/offset-x',
                        '<v-menu> offset-x: use location="end" or "start" by hand'
                    )
            }
        }

        // ---- renamed props
        if (anyProp('background-color') && free(anyProp('background-color')))
            rename(anyProp('background-color'), 'bg-color')
        if (['v-select', 'v-autocomplete', 'v-combobox'].includes(tag) && free(anyProp('item-text')))
            rename(anyProp('item-text'), 'item-title')
        if (tag === 'v-list' || tag === 'v-list-item') {
            if (flag('two-line')) edit(flag('two-line'), 'lines="two"')
            if (flag('three-line')) edit(flag('three-line'), 'lines="three"')
        }
        if (LAYOUT_TAGS.has(tag)) {
            for (const n of ['app', 'clipped', 'clipped-left', 'clipped-right']) {
                const a = anyProp(n)
                if (!a || !free(a)) continue
                if (!info.get(a).directive || valueText(source, a)?.trim() === 'true') remove(a)
                else dynamic(n)
            }
            const mini = anyProp('mini-variant')
            if (mini && free(mini)) {
                if (info.get(mini).modifiers.length > 0)
                    reporter.manual(
                        mini.range[0],
                        'vuetify-template/mini-variant',
                        '<v-navigation-drawer> :mini-variant.sync: use v-model:rail by hand'
                    )
                else rename(mini, 'rail')
            }
        }
        if (tag === 'v-overlay' && flag('absolute')) rename(flag('absolute'), 'contained')
        if (tag === 'v-tab') {
            const href = staticAttr('href')
            const v = href && valueText(source, href)
            if (v && v.startsWith('#')) edit(href, `value="${v.slice(1)}"`)
        }

        // ---- v-model and events
        if (MODEL_TAGS.has(tag)) {
            const val = bound('value')
            if (val && free(val)) {
                if (info.get(val).modifiers.length > 0)
                    reporter.manual(
                        val.range[0],
                        'vuetify-template/value-sync',
                        `<${raw}> :value with a modifier: convert by hand`
                    )
                else rename(val, 'model-value')
            }
            const inp = listener('input')
            if (inp && free(inp)) renameListener(inp, 'update:model-value')
        }
        const change = listener('change')
        if (change && free(change) && info.get(change).modifiers.length === 0) {
            if (CHANGE_TAGS.has(tag)) {
                renameListener(change, 'update:model-value')
                if (INPUT_TAGS.has(tag))
                    reporter.info(
                        change.range[0],
                        'vuetify-template/change',
                        `<${raw}> @change became @update:model-value: it now fires on every edit, not on commit`
                    )
            } else if (tag === 'v-slider' || tag === 'v-range-slider') renameListener(change, 'end')
        }
        const inputValue = bound('input-value')
        if (inputValue && free(inputValue)) {
            if (['v-checkbox', 'v-switch', 'v-simple-checkbox', 'v-checkbox-btn'].includes(tag))
                rename(inputValue, 'model-value')
            else if (tag === 'v-list-item') rename(inputValue, 'active')
            else
                reporter.manual(
                    inputValue.range[0],
                    'vuetify-template/input-value',
                    `<${raw}> :input-value: use :model-value or :active by hand`
                )
        }

        // ---- text field append family (only when a Vuetify 2-only name is present)
        if (INPUT_TAGS.has(tag)) {
            const outerSlot = el.children.find(
                (c) =>
                    c.type === 'VElement' &&
                    c.name === 'template' &&
                    c.startTag.attributes.some((a) => {
                        const i = attrInfo(a)
                        return i.directive && i.dir === 'slot' && i.arg === 'append-outer'
                    })
            )
            const v2 = hasAttr('append-outer-icon') || listener('click:append-outer') || outerSlot
            if (v2) {
                if (anyProp('append-icon') && free(anyProp('append-icon')))
                    rename(anyProp('append-icon'), 'append-inner-icon')
                if (anyProp('append-outer-icon')) rename(anyProp('append-outer-icon'), 'append-icon')
                if (listener('click:append') && free(listener('click:append')))
                    renameListener(listener('click:append'), 'click:append-inner')
                if (listener('click:append-outer')) renameListener(listener('click:append-outer'), 'click:append')
                for (const c of el.children) {
                    if (c.type !== 'VElement' || c.name !== 'template') continue
                    for (const a of c.startTag.attributes) {
                        const i = attrInfo(a)
                        if (!i.directive || i.dir !== 'slot') continue
                        if (i.arg === 'append')
                            edits.push({
                                start: a.key.argument.range[0],
                                end: a.key.argument.range[1],
                                text: 'append-inner',
                            })
                        else if (i.arg === 'append-outer')
                            edits.push({ start: a.key.argument.range[0], end: a.key.argument.range[1], text: 'append' })
                    }
                }
            } else if (hasAttr('append-icon') || listener('click:append')) {
                reporter.info(
                    el.range[0],
                    'vuetify-template/append',
                    `<${raw}> append-icon / @click:append: in Vuetify 3 these are append-inner-icon / @click:append-inner (not converted, a lone append-icon is ambiguous)`
                )
            }
        }
        if (hasAttr('mobile-breakpoint'))
            reporter.manual(
                el.range[0],
                'vuetify-template/mobile-breakpoint',
                `<${raw}> mobile-breakpoint: check it in the owning area phase`
            )

        // ---- timeline
        if (tag === 'v-timeline-item' && (flag('left') || flag('right'))) {
            reporter.manual(
                el.range[0],
                'vuetify-template/timeline-side',
                '<v-timeline-item> left/right become side="start" / "end" on the timeline'
            )
        }

        // ---- snackbar #action
        if (tag === 'v-snackbar') {
            for (const c of el.children) {
                if (c.type !== 'VElement' || c.name !== 'template') continue
                const slot = c.startTag.attributes.find((a) => {
                    const i = attrInfo(a)
                    return i.directive && i.dir === 'slot' && i.arg === 'action'
                })
                if (!slot) continue
                const keyText = source.slice(slot.key.range[0], slot.key.range[1])
                const val = valueText(source, slot)?.trim()
                if (val === undefined || val === null || val === '' || /^\{\s*attrs\s*\}$/.test(val)) {
                    edits.push({ start: slot.range[0], end: slot.range[1], text: `${keyText}s` })
                    const drop = (n) => {
                        for (const child of n.children) {
                            if (child.type !== 'VElement') continue
                            for (const a of child.startTag.attributes) {
                                const i = attrInfo(a)
                                if (
                                    i.directive &&
                                    i.dir === 'bind' &&
                                    i.arg === null &&
                                    valueText(source, a)?.trim() === 'attrs'
                                ) {
                                    const [s, e] = attrRemovalRange(source, a)
                                    edits.push({ start: s, end: e, text: '' })
                                }
                            }
                            drop(child)
                        }
                    }
                    if (val) drop(c)
                } else {
                    edits.push({ start: slot.key.range[0], end: slot.key.range[1], text: `${keyText}s` })
                    reporter.manual(
                        slot.range[0],
                        'vuetify-template/snackbar-actions',
                        '<v-snackbar> #action scope renamed to #actions: its slot props are { isActive }, fix the scope by hand'
                    )
                }
            }
        }
        void FIELD_TAGS
        void ancestors
    })
    return { output: applyEdits(source, edits), report: reporter.entries }
}

export const codemod = { name, appliesTo, transform }

if (isMain(import.meta.url)) main([codemod], process.argv.slice(2))
