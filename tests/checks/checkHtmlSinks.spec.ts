import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { checkPaths, findSinks } from '../../scripts/checks/check-html-sinks.mjs'

type Sink = { line: number; sink: string; expr: string; safe: boolean }
type Finding = { file: string; line: number; message: string }

const sinks = (source: string, file = 'A.vue') => findSinks(source, file) as Sink[]
const unsafe = (source: string, file = 'A.vue') =>
    sinks(source, file)
        .filter((sink) => !sink.safe)
        .map((sink) => `${sink.sink}:${sink.expr}`)

const sfc = (template: string, script = '') =>
    ['<template>', template, '</template>', '<script lang="ts">', script, '</script>'].join('\n')
const component = (
    members: string,
    imports = "import { sanitizeHtml, textToHtml, safeUrl } from '@/plugins/sanitizeHtml'"
) => [imports, '@Component', 'class A extends Vue {', members, '}'].join('\n')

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

describe('check-html-sinks: finding sinks', () => {
    // every bypass of the regex version of this check that the review found
    it.each([
        ['unquoted v-html', '<div v-html=x />'],
        ['.innerHTML shorthand', '<div .innerHTML="x" />'],
        [':innerHTML.prop', '<div :innerHTML.prop="x" />'],
        ['v-bind object', '<div v-bind="{ innerHTML: x }" />'],
        ['v-bind object with a string key', `<div v-bind="{ 'innerHTML': x }" />`],
        [':srcdoc', '<iframe :srcdoc="x" />'],
        ['dynamic argument', '<div :[name]="x" />'],
        ['v-html in a nested element and a v-if branch', '<p><span v-if="a" v-html="x" /><b v-else v-html="x" /></p>'],
    ])('reports an unsanitised %s in a template', (_name, template) => {
        expect(unsafe(sfc(template, component('')))).not.toEqual([])
    })

    it.each([
        ['a computed member', "el['innerHTML'] = x"],
        ['a template literal member', 'el[`outerHTML`] = x'],
        ['Object.assign', 'Object.assign(el, { innerHTML })'],
        ['h() props', "h('div', { 'innerHTML': x })"],
        ['setHTMLUnsafe', 'el.setHTMLUnsafe(x)'],
        ['parseHTMLUnsafe', 'Document.parseHTMLUnsafe(x)'],
        ['insertAdjacentHTML', "el.insertAdjacentHTML('beforeend', x)"],
        ['createContextualFragment', 'range.createContextualFragment(x)'],
        ['parseFromString', "new DOMParser().parseFromString(x, 'text/html')"],
        ['document.write', 'document.write(x)'],
        ['setAttribute srcdoc', "frame.setAttribute('srcdoc', x)"],
        ['setAttribute with a computed name', 'el.setAttribute(name, x)'],
        ['srcdoc property', 'frame.srcdoc = x'],
        ['+=', 'el.innerHTML += x'],
        ['code after // inside a string', "const s = 'a // b'; el.innerHTML = x"],
        ['code after // inside a regex', 'const r = /\\/\\//; el.innerHTML = x'],
        ['a sanitiser call concatenated with raw text', 'el.innerHTML = sanitizeHtml(a) + x'],
        ['a sanitiser of something else in a conditional', 'el.innerHTML = c ? sanitizeHtml(a) : x'],
    ])('reports an unsanitised HTML sink: %s', (_name, code) => {
        expect(unsafe(`import { sanitizeHtml } from '@/plugins/sanitizeHtml'\n${code}`, 'a.ts')).not.toEqual([])
    })

    it.each([
        ['static import', "import { useToast } from 'vue-toast-notification'"],
        ['dynamic import', "const m = await import('vue-toast-notification')"],
        ['require', "const m = require('vue-toast-notification')"],
    ])('reports vue-toast-notification used directly: %s', (_name, code) => {
        expect(unsafe(code, 'a.ts')).toEqual(['toast:vue-toast-notification'])
    })

    it.each(['tsx', 'jsx'])('walks .%s files', (extension) => {
        expect(unsafe('const a = <div ref={r} />; el.innerHTML = x', `a.${extension}`)).toEqual(['html:x'])
    })

    it('reports URL sinks fed with unchecked values', () => {
        const template = [
            '<a :href="item.url">a</a>',
            '<v-btn :href="link" />',
            '<iframe :src="stream" />',
            '<form :action="target" />',
            '<div v-bind="{ href: item.url }" />',
            '<img :src="item.thumbnail" />',
        ].join('\n')
        const script = component(
            'get link() { return this.repo.changelog_url }\nget stream() { return this.cam.url }\ntarget = ""\nopen() { window.open(this.repo.url); location.href = this.x; location.assign(this.y); link.setAttribute("href", this.z) }'
        )
        expect(unsafe(sfc(template, script)).sort()).toEqual(
            [
                'url:item.url',
                'url:link',
                'url:stream',
                'url:item.url',
                'url:this.repo.url',
                'url:this.x',
                'url:this.y',
                'url:this.z',
            ].sort()
        )
    })
})

describe('check-html-sinks: proving values safe', () => {
    it('follows getters, methods, data fields and local constants to a sanitiser', () => {
        const template = [
            '<div v-html="noteHtml" />',
            '<div v-html="render(item.text)" />',
            '<div v-html="dialog.svg" />',
            '<div v-html="joined(item)" />',
        ].join('\n')
        const script = component(
            [
                'dialog = { svg: null }',
                'get noteHtml() { return textToHtml(this.item.note) }',
                'render(text) { return sanitizeHtml(text) }',
                'joined(item) { const value = textToHtml(item.a); if (!item.b) return value; return `${value}<br />${textToHtml(item.b)}` }',
                'load(svg) { this.dialog.svg = sanitizeHtml(svg) }',
            ].join('\n')
        )
        expect(sinks(sfc(template, script)).map((sink) => sink.safe)).toEqual([true, true, true, true])
    })

    it('does not trust a reviewed-looking name: the getter must return sanitised output', () => {
        const script = component('get noteHtml() { return this.item.note }')
        expect(unsafe(sfc('<div v-html="noteHtml" />', script))).toEqual(['html:noteHtml'])
    })

    it('reports a data field when one assignment is not sanitised', () => {
        const script = component(
            'dialog = { svg: null }\na(s) { this.dialog.svg = sanitizeHtml(s) }\nb(s) { this.dialog.svg = s }'
        )
        expect(unsafe(sfc('<div v-html="dialog.svg" />', script))).toEqual(['html:dialog.svg'])
    })

    it('does not mix up locals of different functions', () => {
        const script = component(
            'a(x) { let value = x; return value }\nb(x) { const value = sanitizeHtml(x); return value }'
        )
        expect(unsafe(sfc('<div v-html="a(1)" /><div v-html="b(1)" />', script))).toEqual(['html:a(1)'])
    })

    it('accepts URLs through safeUrl, fixed https prefixes and trusted bases', () => {
        const template = [
            '<a :href="safe">a</a>',
            '<a :href="commitHref">a</a>',
            '<a :href="apiUrl + \'/server/files/klippy.log\'">a</a>',
            '<a :href="`https://github.com/${repo.owner}`">a</a>',
            '<a :href="spoolUrl">a</a>',
        ].join('\n')
        const script = component(
            [
                'get safe() { return safeUrl(this.entry.url) }',
                'get commitHref() { return `https://github.com/${this.repo.owner}/commit/${this.sha}` }',
                "get spoolUrl() { return `${this.spoolManagerUrl.replace(/\\/$/, '')}/spool/${this.id}` }",
            ].join('\n')
        )
        expect(unsafe(sfc(template, script))).toEqual([])
    })

    it('reports a URL that only looks prefixed', () => {
        const script = component('get a() { return `${this.repo.url}/releases` }\nget b() { return "//" + this.host }')
        expect(unsafe(sfc('<a :href="a">a</a><a :href="b">b</a>', script))).toEqual(['url:a', 'url:b'])
    })

    it('reports the line of the sink', () => {
        const source = sfc(
            '<p>\n    <span v-html="x" />\n</p>',
            component('mounted() {\n    this.$el.innerHTML = y\n}')
        )
        expect(sinks(source).map((sink) => sink.line)).toEqual([11, 3])
    })
})

describe('check-html-sinks: allow list', () => {
    it('reports unproven sinks, accepts exact REVIEWED entries and reports stale ones', () => {
        const a = write('A.vue', sfc('<div v-html="event.formatMessage" /><div v-html="other" />', component('')))
        const reviewed = {
            [a]: [
                { sink: 'html', expr: 'event.formatMessage', safe: 'reviewed' },
                { sink: 'html', expr: 'gone', safe: 'reviewed' },
            ],
        }
        const messages = (checkPaths([dir], reviewed) as Finding[]).map((f) => f.message)
        expect(messages).toEqual([
            expect.stringMatching(/^unproven html sink "other"/),
            'html sink "gone" is gone: remove it from REVIEWED',
        ])
    })

    it('matches REVIEWED expressions exactly, not by prefix', () => {
        const a = write('a.ts', 'el.innerHTML = event.formatMessage + x')
        const reviewed = { [a]: [{ sink: 'html', expr: 'event.formatMessage', safe: 'reviewed' }] }
        const messages = (checkPaths([dir], reviewed) as Finding[]).map((f) => f.message)
        expect(messages[0]).toMatch(/^unproven html sink "event.formatMessage \+ x"/)
    })

    // the guard itself: every HTML and URL sink in src is proven safe or reviewed
    it('finds no unproven sink in src', () => {
        expect(checkPaths(['src'])).toEqual([])
    })
})
