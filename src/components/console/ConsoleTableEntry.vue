<template>
    <v-row :class="entryStyle">
        <v-col cols="auto" class="pr-0 text-disabled console-cell console-time">{{ entryFormatTime }}</v-col>
        <v-col
            v-if="!rawOutput"
            :class="messageClass"
            style="min-width: 0"
            @click.capture="commandClick"
            v-html="event.formatMessage" />
        <v-col v-else :class="messageClass" style="min-width: 0" @click.capture="commandClick" v-text="event.message" />
    </v-row>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import { ServerStateEvent } from '@/store/server/types'
import BaseMixin from '@/components/mixins/base'

@Component({ emits: ['command-click'] })
class ConsoleTableEntry extends mixins(BaseMixin) {
    @Prop({ required: true }) readonly event!: ServerStateEvent

    get entryStyle() {
        const classes = ['ma-0', 'flex-nowrap']
        classes.push(this.$store.state.gui.console.entryStyle ?? 'default')
        if (['action', 'debug'].includes(this.event.type)) classes.push('text-disabled')

        return classes
    }

    get entryFormatTime() {
        return this.formatTime(this.event.date.getTime(), true)
    }

    get messageClass() {
        const classes = ['console-cell', 'console-message']

        if (['action', 'debug'].includes(this.event.type)) classes.push('text-disabled')
        else if (this.event.message.startsWith('!! ')) classes.push('text-error')
        else classes.push('text-high-emphasis')

        return classes
    }

    get rawOutput() {
        return this.$store.state.gui.console.rawOutput ?? false
    }

    commandClick(event: Event) {
        const eventTarget = event.target as Element
        if (eventTarget.localName === 'a' && eventTarget.className.indexOf('command') !== -1) {
            const command = eventTarget.innerHTML.replace(/<br>/g, '\n')

            this.$emit('command-click', command)
        }
    }
}
export default toNative(ConsoleTableEntry)
</script>

<style scoped>
.consoleTableRow {
    font-family: 'Roboto Mono', monospace;
    font-size: 0.95em;
    white-space: pre-wrap;
    content-visibility: auto;
    contain-intrinsic-size: auto 36px;

    &.default {
        .console-cell {
            padding-top: 8px !important;
            padding-bottom: 8px !important;
        }

        & + .consoleTableRow .console-cell {
            border-top: 1px solid rgba(255, 255, 255, 0.12);
        }
    }

    &.compact {
        .console-cell {
            padding-top: 2px !important;
            padding-bottom: 2px !important;
        }
    }
}

html.theme--light .consoleTableRow.default + .consoleTableRow .console-cell {
    border-top: 1px solid rgba(0, 0, 0, 0.12);
}
</style>
