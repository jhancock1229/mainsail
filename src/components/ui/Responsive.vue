<template>
    <div>
        <div v-if="!noHide && !init" style="visibility: hidden">
            <slot :el="el"></slot>
        </div>

        <slot :el="el"></slot>
    </div>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import ResponsiveMixin from '@/components/mixins/responsive'

@Component
class Responsive extends mixins(ResponsiveMixin) {
    @Prop({ default: false }) declare noHide: boolean

    init = false

    // ResponsiveMixin already has a `mounted` hook, which the typing of `mixins()` does not let a subclass redeclare.
    // A tick after `created` is after the first mount, which is when the Vue 2 version set the flag.
    created() {
        this.$nextTick(() => (this.init = true))
    }
}
export default toNative(Responsive)
</script>
