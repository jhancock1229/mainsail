<template>
    <v-textarea
        ref="gcodeCommandField"
        v-model="gcode"
        :label="$t('Panels.MiniconsolePanel.SendCode')"
        class="gcode-command-field"
        autocomplete="off"
        no-resize
        auto-grow
        :rows="rows"
        hide-details
        variant="outlined"
        density="compact"
        :prepend-icon="isTouchDevice ? mdiChevronDoubleRight : ''"
        :append-inner-icon="mdiSend"
        @keydown.enter.prevent.stop="doSend"
        @keydown.up="onKeyUp"
        @keydown.down="onKeyDown"
        @keydown.tab="onAutocomplete"
        @click:prepend="onAutocomplete"
        @click:append-inner="doSend" />
</template>
<script lang="ts">
import { Component, Ref, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import ConsoleMixin from '@/components/mixins/console'
import { mdiSend, mdiChevronDoubleRight } from '@mdi/js'
import type { VTextarea } from 'vuetify/components/VTextarea'
import { strLongestEqual } from '@/plugins/helpers'

@Component
class ConsoleTextarea extends mixins(BaseMixin, ConsoleMixin) {
    mdiSend = mdiSend
    mdiChevronDoubleRight = mdiChevronDoubleRight

    @Ref() readonly gcodeCommandField!: InstanceType<typeof VTextarea>

    gcode = ''
    lastCommandNumber: number | null = null

    get rows(): number {
        return this.gcode?.split('\n').length ?? 1
    }

    // Vuetify 3 keeps the native element in a setup ref, so `$refs.input` (Vuetify 2) no longer exists
    getTextarea(): HTMLTextAreaElement {
        return (this.gcodeCommandField.$el as HTMLElement).querySelector('textarea') as HTMLTextAreaElement
    }

    getCurrentLine(): number {
        const textarea = this.getTextarea()
        const textBeforeCursor = textarea.value.substring(0, textarea.selectionStart)
        return textBeforeCursor.split('\n').length
    }

    setGcode(gcode: string): void {
        this.gcode = gcode

        this.$nextTick(() => {
            this.gcodeCommandField.focus()
        })
    }

    onKeyUp(event: KeyboardEvent): void {
        const currentLine = this.getCurrentLine()
        if (this.rows > 1 && currentLine > 1) return

        event.preventDefault()
        if (this.lastCommandNumber === null && this.lastCommands.length) {
            this.lastCommandNumber = this.lastCommands.length - 1
            this.gcode = this.lastCommands[this.lastCommandNumber]
        } else if (this.lastCommandNumber && this.lastCommandNumber > 0) {
            this.lastCommandNumber--
            this.gcode = this.lastCommands[this.lastCommandNumber]
        }
    }

    onKeyDown(event: KeyboardEvent): void {
        const currentLine = this.getCurrentLine()
        if (this.rows > currentLine) return

        event.preventDefault()

        if (this.lastCommandNumber === null) return

        if (this.lastCommandNumber < this.lastCommands.length - 1) {
            this.lastCommandNumber++
            this.gcode = this.lastCommands[this.lastCommandNumber]
        } else if (this.lastCommandNumber === this.lastCommands.length - 1) {
            this.lastCommandNumber = null
            this.gcode = ''
        }
    }

    // Enter in the field, or a click on the send icon (`click:append-inner`)
    doSend(cmd: KeyboardEvent | MouseEvent) {
        if (cmd.shiftKey) {
            this.gcode += '\n'
            return
        }

        if (this.gcode === '') return

        this.$store.dispatch('printer/sendGcode', this.gcode)
        this.$store.dispatch('gui/gcodehistory/addToHistory', this.gcode)
        this.gcode = ''
        this.lastCommandNumber = null
    }

    onAutocomplete(e: Event): void {
        e.preventDefault()

        if (!this.gcode.length) return

        const textarea = this.getTextarea()
        const currentPosition = textarea.selectionStart
        const beforeCursor = this.gcode.substring(0, currentPosition)
        const lastNewlineIndex = beforeCursor.lastIndexOf('\n')
        const currentLine = beforeCursor.substring(lastNewlineIndex + 1)

        const currentLineUpperCase = currentLine.toUpperCase()
        const commands = this.helplist.filter((element) => element.command.startsWith(currentLineUpperCase))

        if (commands.length === 0) return

        if (commands?.length === 1) {
            this.updateGcode(commands[0].command, lastNewlineIndex, currentPosition)
            return
        }

        const longestCommon = commands.reduce((acc, val) => {
            return strLongestEqual(acc, val.command)
        }, commands[0].command)

        // plain text: the console sanitises the help texts and turns the command names into links
        const output = commands.map((command) => `${command.command}: ${command.help}`).join('\n')
        const names = commands.map((command) => command.command)

        this.$store.dispatch('server/addEvent', { message: output, type: 'autocomplete', commands: names })

        this.updateGcode(longestCommon, lastNewlineIndex, currentPosition)
    }

    updateGcode(text: string, start: number, end: number) {
        this.gcode = this.gcode.substring(0, start + 1) + text + this.gcode.substring(end)
    }
}
export default toNative(ConsoleTextarea)
</script>

<style scoped>
.gcode-command-field {
    font-family: 'Roboto Mono', monospace;
}
</style>
