#!/usr/bin/env node
// Lists events a component emits with $emit() but does not declare in `@Component({ emits: [...] })`.
// In Vue 3 an undeclared event is also bound to the component's root element as a native listener, so
// `@submit` on a component whose root is a <form> runs the handler twice: once with the payload and once with
// the SubmitEvent (the same for click, input, change, focus ...). eslint's vue/require-explicit-emits does not
// read vue-facing-decorator classes, hence this check.
//   node scripts/checks/check-emits.mjs [path...]   (default: src)
// The exit code is 1 when anything is found.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from '@vue/compiler-sfc'

// files that may not be edited right now, with the events they still emit undeclared. Remove an entry once the file
// declares its events; an entry that no longer matches a finding is reported too.
//   'click-spool' is not a DOM event, so it cannot run a handler twice.
export const PENDING = {
    'src/components/panels/Afc/AfcFilamentReel.vue': ['click-spool'],
}

const EMIT_RE = /\$emit\(\s*(['"`])([^'"`]*)\1/g
const DYNAMIC_EMIT_RE = /\$emit\(\s*(?!['"`])/g

const lineOf = (source, offset) => source.slice(0, offset).split('\n').length

/** the events a vue-facing-decorator class declares: `emits`, @VModel and @Emit */
export function declaredEmits(script) {
    const declared = new Set()
    const componentArgs = script.match(/@Component\(\s*\{([\s\S]*?)\}\s*\)\s*(?:export\s+default\s+)?class\b/)
    const emitsList = componentArgs?.[1].match(/\bemits\s*:\s*\[([\s\S]*?)\]/)
    for (const [, , name] of emitsList?.[1].matchAll(/(['"`])([^'"`]+)\1/g) ?? []) declared.add(name)

    for (const match of script.matchAll(/@VModel\(\s*(\{[\s\S]*?\})?\s*\)/g)) {
        const name = match[1]?.match(/\bname\s*:\s*(['"`])([^'"`]+)\1/)?.[2] ?? 'modelValue'
        declared.add(`update:${name}`)
    }
    for (const match of script.matchAll(/@Emit\(\s*(?:(['"`])([^'"`]+)\1)?\s*\)\s*(\w+)/g)) {
        declared.add(match[2] ?? match[3])
    }

    return declared
}

/** returns [{ line, event, message }] */
export function checkSource(source, file) {
    const { descriptor } = parse(source, { filename: file })
    const script = descriptor.script ?? descriptor.scriptSetup
    const regions = [descriptor.template, script].filter(Boolean)
    const declared = declaredEmits(script?.content ?? '')
    const findings = []

    for (const region of regions) {
        const offset = region.loc.start.offset
        for (const match of region.content.matchAll(EMIT_RE)) {
            const event = match[2]
            if (declared.has(event)) continue
            findings.push({
                line: lineOf(source, offset + match.index),
                event,
                message: `emits '${event}' without declaring it in @Component({ emits: [...] })`,
            })
        }
        for (const match of region.content.matchAll(DYNAMIC_EMIT_RE)) {
            findings.push({
                line: lineOf(source, offset + match.index),
                event: '',
                message: 'emits an event with a computed name: use a string literal so it can be declared and checked',
            })
        }
    }

    return findings
}

/** checks every .vue file under the paths; returns [{ file, line, event, message }] */
export function checkPaths(targets, pending = PENDING) {
    const findings = []
    const files = targets.flatMap(walk).sort()
    for (const file of files) {
        const allowed = pending[file.split(path.sep).join('/')] ?? []
        for (const finding of checkSource(fs.readFileSync(file, 'utf8'), file)) {
            if (!allowed.includes(finding.event)) findings.push({ file, ...finding })
        }
    }
    for (const [file, events] of Object.entries(pending)) {
        if (!files.some((f) => f.split(path.sep).join('/') === file)) continue
        const emitted = new Set(checkSource(fs.readFileSync(file, 'utf8'), file).map((finding) => finding.event))
        for (const event of events.filter((name) => !emitted.has(name)))
            findings.push({ file, line: 1, event, message: `'${event}' is declared now: remove it from PENDING` })
    }

    return findings
}

function walk(target) {
    const stat = fs.statSync(target)
    if (stat.isFile()) return target.endsWith('.vue') ? [target] : []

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
        console.log(`\n${count} undeclared event(s)`)
        process.exit(1)
    }
    console.log('check-emits: every emitted event is declared')
}
