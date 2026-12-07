import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { checkPaths, findSinks } from '../../scripts/checks/check-html-sinks.mjs'

type Sink = { line: number; sink: string; expr: string }
type Finding = { file: string; line: number; message: string }

const sinks = (source: string, file = 'A.vue') =>
    (findSinks(source, file) as Sink[]).map((s) => `${s.line}:${s.sink}:${s.expr}`)

const sfc = (template: string, script = '') =>
    ['<template>', template, '</template>', '<script lang="ts">', script, '</script>'].join('\n')

let dir = ''
const write = (name: string, source: string) => {
    if (!dir) dir = fs.mkdtempSync(path.join(os.tmpdir(), 'html-sinks-'))
    const file = path.join(dir, name)
    fs.writeFileSync(file, source)
    return file.split(path.sep).join('/')
}

afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
    dir = ''
})

describe('check-html-sinks', () => {
    it('finds v-html, :innerHTML and srcdoc bindings in templates, but not in comments', () => {
        const source = sfc(
            [
                '<div v-html="note" />',
                '<!-- <div v-html="commented" /> -->',
                '<p :innerHTML="raw"></p>',
                '<iframe :srcdoc="page" />',
            ].join('\n')
        )
        expect(sinks(source)).toEqual(['2:v-html:note', '4:v-html:raw', '5:srcdoc:page'])
    })

    it('finds HTML sinks in scripts, but not in comments or reads', () => {
        const source = [
            'el.innerHTML = text',
            'el.outerHTML += more',
            "el.insertAdjacentHTML('beforeend', html)",
            'document.write(html)',
            'range.createContextualFragment(html)',
            "new DOMParser().parseFromString(html, 'text/html')",
            'frame.srcdoc = page',
            "h('div', { innerHTML: html })",
            "import { useToast } from 'vue-toast-notification'",
            '// el.innerHTML = commented',
            'const read = el.innerHTML',
            'if (el.innerHTML === x) {}',
        ].join('\n')
        expect(sinks(source, 'a.ts')).toEqual([
            '1:innerHTML:text',
            '2:innerHTML:more',
            '8:innerHTML:html',
            "3:insertAdjacentHTML:'beforeend', html)",
            '4:document.write:html)',
            '5:createContextualFragment:html)',
            "6:parseFromString:html, 'text/html')",
            '7:srcdoc:page',
            '9:vue-toast-notification:vue-toast-notification',
        ])
    })

    it('reports a sink that is not reviewed, and a reviewed one in a file without a sanitiser', () => {
        write('A.vue', sfc('<div v-html="note" />'))
        const unsanitised = write('B.vue', sfc('<div v-html="note" />'))
        const sanitised = write(
            'C.vue',
            sfc('<div v-html="note" />', "import { sanitizeHtml } from '@/plugins/sanitizeHtml'")
        )
        const reviewed = {
            [unsanitised]: [{ sink: 'v-html', expr: 'note', safe: '' }],
            [sanitised]: [{ sink: 'v-html', expr: 'note', safe: '' }],
        }

        const messages = (checkPaths([dir], reviewed) as Finding[]).map((f) => `${path.basename(f.file)}: ${f.message}`)
        expect(messages).toEqual([
            expect.stringMatching(/^A\.vue: unreviewed v-html "note"/),
            'B.vue: v-html "note": the file imports no sanitiser',
        ])
    })

    it('matches expressions exactly, except a call prefix ending in "("', () => {
        const file = write(
            'A.ts',
            "import DOMPurify from 'dompurify'\nel.innerHTML = noteRaw\nel.innerHTML = clean(\n  x)"
        )
        const reviewed = {
            [file]: [
                { sink: 'innerHTML', expr: 'note', safe: '' },
                { sink: 'innerHTML', expr: 'clean(', safe: '' },
            ],
        }
        const messages = (checkPaths([dir], reviewed) as Finding[]).map((f) => f.message)
        expect(messages).toEqual([
            expect.stringMatching(/^unreviewed innerHTML "noteRaw"/),
            'innerHTML "note" is gone: remove it from REVIEWED',
        ])
    })

    // the guard itself: every HTML sink in src renders the output of a sanitiser
    it('finds no unreviewed HTML sink in src', () => {
        expect(checkPaths(['src'])).toEqual([])
    })
})
