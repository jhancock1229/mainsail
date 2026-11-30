#!/usr/bin/env node
// Plan sections 4.3 and 4.6: the Vuetify 2 runtime API on `$vuetify`.
//   $vuetify.breakpoint.X                      -> $vuetify.display.X                 (same property names)
//   $vuetify.theme.dark (read)                 -> $vuetify.theme.global.current.dark
//   $vuetify.theme.themes.dark.primary         -> $vuetify.theme.themes.dark.colors.primary
//   $vuetify.theme.currentTheme.warning        -> $vuetify.theme.current.colors.warning
// Optional chains (`$vuetify?.theme?.currentTheme?.warning`) keep their `?.` and are rewritten the same way.
// Writes (`$vuetify.theme.dark = x`, `vuetify.framework.theme.dark = x`) cannot be rewritten mechanically
// (they become theme.change('dark' | 'light')) and are reported for a hand fix.
import { applyEdits, makeReporter } from './lib/sfc.mjs'
import { isMain, main } from './lib/run.mjs'

export const name = 'vuetify-runtime-api'
export const appliesTo = (file) => /\.(vue|ts)$/.test(file) && !file.endsWith('.d.ts')

const WRITE_AFTER = /^\s*(?:[-+*/|&^%]|\*\*|<<|>>>?|\|\||&&|\?\?)?=(?!=)/

export function transform(source, file) {
    if (!/\$?vuetify|\.framework\./.test(source)) return { output: source, report: [] }
    const reporter = makeReporter(file, source)
    const edits = []
    // `.` or `?.`: optional-chained reads (`this.$vuetify?.theme?.currentTheme?.warning`) are rewritten too and keep
    // the separator they had.
    const D = '(\\?\\.|\\.)'
    const rules = [
        { re: new RegExp(`\\$vuetify${D}breakpoint\\b`, 'g'), to: (m) => `$vuetify${m[1]}display` },
        {
            re: new RegExp(`\\$vuetify${D}theme${D}dark\\b`, 'g'),
            to: (m, end) => {
                if (WRITE_AFTER.test(source.slice(end, end + 6))) {
                    reporter.manual(
                        m.index,
                        'vuetify-runtime-api/theme-write',
                        '$vuetify.theme.dark is written: use theme.change("dark" | "light")'
                    )
                    return null
                }
                return `$vuetify${m[1]}theme${m[2]}global${m[2]}current${m[2]}dark`
            },
        },
        {
            re: new RegExp(
                `\\$vuetify${D}theme${D}themes${D}(dark|light)${D}(?!colors\\b|variables\\b)([A-Za-z_$][\\w$]*)`,
                'g'
            ),
            to: (m) => `$vuetify${m[1]}theme${m[2]}themes${m[3]}${m[4]}${m[5]}colors${m[5]}${m[6]}`,
        },
        {
            re: new RegExp(`\\$vuetify${D}theme${D}currentTheme${D}`, 'g'),
            to: (m) => `$vuetify${m[1]}theme${m[2]}current${m[3]}colors${m[3]}`,
        },
    ]
    for (const rule of rules) {
        for (const m of source.matchAll(rule.re)) {
            const text = rule.to(m, m.index + m[0].length)
            if (text !== null) edits.push({ start: m.index, end: m.index + m[0].length, text })
        }
    }
    for (const m of source.matchAll(/\.framework\.theme\b/g)) {
        reporter.manual(
            m.index,
            'vuetify-runtime-api/framework-theme',
            'vuetify.framework.theme has no Vuetify 3 equivalent: use theme.change()'
        )
    }
    for (const m of source.matchAll(/\$vuetify(?:\?\.|\.)theme(?:\?\.|\.)currentTheme\b(?!\??\.)/g)) {
        reporter.manual(
            m.index,
            'vuetify-runtime-api/current-theme',
            '$vuetify.theme.currentTheme used without a property: use theme.current.colors'
        )
    }
    return { output: applyEdits(source, edits), report: reporter.entries }
}

export const codemod = { name, appliesTo, transform }

if (isMain(import.meta.url)) main([codemod], process.argv.slice(2))
