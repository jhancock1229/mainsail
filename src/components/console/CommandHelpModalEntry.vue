<template>
    <v-list-item class="px-0" :lines="twoLine ? 'two' : undefined">
        <v-list-item-content class="px-0">
            <v-list-item-title class="text-primary font-weight-bold cursor-pointer" @click="onCommand">
                {{ command }}
            </v-list-item-title>
            <v-list-item-subtitle v-if="description" class="text-wrap">{{ description }}</v-list-item-subtitle>
        </v-list-item-content>
    </v-list-item>
</template>

<script lang="ts">
import BaseMixin from '@/components/mixins/base'
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'

@Component
class CommandHelpModalEntry extends mixins(BaseMixin) {
    @Prop({ required: true, type: String }) readonly command!: string

    get commands(): { [key: string]: { help?: string } } {
        return this.$store.state.printer.gcode?.commands ?? {}
    }

    get commandObject(): { help?: string } {
        return this.commands[this.command] ?? {}
    }

    get description(): string | null {
        return this.commandObject.help ?? null
    }

    get twoLine(): boolean {
        return this.description !== null
    }

    onCommand() {
        this.$emit('click-on-command', this.command)
    }
}
export default toNative(CommandHelpModalEntry)
</script>
