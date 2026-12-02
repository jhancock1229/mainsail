<template>
    <div class="vue-codemirror">
        <div ref="editor" v-observe-visibility="visibilityChanged"></div>
    </div>
</template>

<script lang="ts">
// Inspired by this repo: https://github.com/surmon-china/vue-codemirror

import { Component, Prop, Watch, Ref, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import ThemeMixin from '@/components/mixins/theme'
import { basicSetup } from 'codemirror'
import { EditorView, keymap } from '@codemirror/view'
import { EditorState, Prec } from '@codemirror/state'
import { markRaw } from 'vue'
import { vscodeDark, vscodeLight } from '@uiw/codemirror-theme-vscode'
import { indentUnit, syntaxHighlighting } from '@codemirror/language'
import { klipperConfig, gcode } from '@/plugins/codemirror/lezer'
import { KlipperDocsTooltip } from '@/plugins/codemirror/KlipperDocsTooltip'
import { indentLess } from '@codemirror/commands'
import { json } from '@codemirror/lang-json'
import { markdown } from '@codemirror/lang-markdown'
import { css } from '@codemirror/lang-css'
import { yaml } from '@codemirror/lang-yaml'
import { insertSmartTab } from '@/plugins/codemirror/insertSmartTab'
import {
    klipperConfigDarkHighlightStyle,
    klipperConfigLightHighlightStyle,
    yamlDarkHighlightStyle,
    yamlLightHighlightStyle,
} from '@/plugins/codemirror/highlightStyles'

@Component({ emits: ['ready', 'lineChange', 'update:modelValue'] })
class Codemirror extends mixins(BaseMixin, ThemeMixin) {
    private content = ''
    private codemirror: null | EditorView = null
    private cminstance: null | EditorView = null

    @Ref('editor') editor!: HTMLElement

    @Prop({ required: false, default: '' })
    declare readonly code: string

    // `v-model` in Vue 3: `modelValue` / `update:modelValue` (Vue 2: `value` / `input`)
    @Prop({ required: false, default: '' })
    declare modelValue: string

    @Prop({ required: false, default: 'codemirror' })
    declare readonly name: string

    @Prop({ required: false, default: '' })
    declare readonly fileExtension: string

    @Watch('modelValue')
    valueChanged(newVal: string) {
        const cm_value = this.cminstance?.state?.doc.toString()
        if (newVal !== cm_value) {
            this.setCmValue(newVal)
        }
    }

    mounted(): void {
        this.initialize()
    }

    beforeUnmount() {
        this.destroy()
    }

    destroy() {
        this.cminstance?.destroy()
    }

    initialize() {
        // markRaw: a reactive proxy around the view breaks CodeMirror's identity checks (no syntax highlighting) and
        // slows every access down
        this.codemirror = markRaw(
            new EditorView({
                parent: this.editor,
            })
        )
        this.cminstance = this.codemirror

        this.$nextTick(() => {
            this.setCmValue(this.code || this.modelValue || this.content)

            this.$emit('ready', this.codemirror)
        })
    }

    setCmValue(content: string) {
        this.cminstance?.setState(EditorState.create({ doc: content, extensions: this.cmExtensions }))
    }

    get cmExtensions() {
        const extensions = [
            EditorView.theme({}, { dark: this.themeMode === 'dark' }),
            basicSetup,
            this.vscodeTheme,
            indentUnit.of(' '.repeat(this.tabSize)),
            keymap.of([
                { key: 'Tab', run: insertSmartTab },
                { key: 'Shift-Tab', run: indentLess },
            ]),
            EditorView.updateListener.of((update) => {
                if (update.selectionSet) {
                    const line = this.cminstance?.state?.doc.lineAt(this.cminstance?.state?.selection.main.head).number
                    this.$emit('lineChange', line)
                }
                this.content = update.state?.doc.toString()
                if (this.$emit) {
                    this.$emit('update:modelValue', this.content)
                }
            }),
        ]

        if (this.klipperDocsTooltips && this.fileExtension === 'cfg') {
            extensions.push(KlipperDocsTooltip(this.klipperConfigReference))
        }

        if (['cfg', 'conf'].includes(this.fileExtension))
            extensions.push(
                klipperConfig(),
                Prec.highest(syntaxHighlighting(klipperConfigDarkHighlightStyle)),
                Prec.highest(syntaxHighlighting(klipperConfigLightHighlightStyle))
            )
        else if (['gcode'].includes(this.fileExtension)) extensions.push(gcode())
        else if (['json'].includes(this.fileExtension)) extensions.push(json())
        else if (['md'].includes(this.fileExtension)) extensions.push(markdown())
        else if (['yaml', 'yml'].includes(this.fileExtension)) {
            extensions.push(
                yaml(),
                Prec.highest(syntaxHighlighting(yamlDarkHighlightStyle)),
                Prec.highest(syntaxHighlighting(yamlLightHighlightStyle))
            )
        } else if (['css', 'scss', 'sass'].includes(this.fileExtension)) extensions.push(css())

        return extensions
    }

    visibilityChanged(isVisible: boolean) {
        if (isVisible) this.cminstance?.focus()
    }

    get tabSize() {
        return this.$store.state.gui.editor.tabSize || 2
    }

    get vscodeTheme() {
        return this.themeMode === 'dark' ? vscodeDark : vscodeLight
    }

    gotoLine(line: number) {
        const l = this.cminstance?.state?.doc.line(line)
        if (!l) return

        this.cminstance?.dispatch({
            selection: { head: l.from, anchor: l.to },
            scrollIntoView: true,
        })
    }

    get klipperDocsTooltips() {
        return this.$store.state.gui.editor.klipperDocsTooltips ?? true
    }
}
export default toNative(Codemirror)
</script>
