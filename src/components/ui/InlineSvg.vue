<template>
    <svg v-if="markup" v-bind="svgAttrs" v-html="markup"></svg>
</template>

<script lang="ts">
import { Component, Prop, Watch, toNative, Vue } from 'vue-facing-decorator'
import { sanitizeSvg } from '@/plugins/sanitizeSvg'

const cache = new Map<string, Promise<string>>()

/**
 * Fetches an SVG file, sanitises it and renders it inline, so it can be styled with CSS.
 * The class binding of the parent ends up on the <svg> element.
 */
@Component({ emits: ['error'] })
class InlineSvg extends Vue {
    @Prop({ type: String, required: true }) readonly src!: string

    svgAttrs: Record<string, string> = {}
    markup = ''

    mounted() {
        this.load()
    }

    @Watch('src')
    onSrcChanged() {
        this.load()
    }

    async load() {
        const src = this.src
        let request = cache.get(src)
        if (!request) {
            request = fetch(src).then((response) => {
                if (!response.ok) throw new Error(`Failed to load ${src}: ${response.status}`)
                return response.text()
            })
            cache.set(src, request)
            request.catch(() => cache.delete(src))
        }

        try {
            const text = await request
            if (src !== this.src) return

            const result = sanitizeSvg(text)
            this.svgAttrs = result?.attrs ?? {}
            this.markup = result?.markup ?? ''
        } catch (error) {
            if (src !== this.src) return

            this.svgAttrs = {}
            this.markup = ''
            this.$emit('error', error)
        }
    }
}
export default toNative(InlineSvg)
</script>
