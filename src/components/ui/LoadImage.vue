<template>
    <div class="vue-load-image">
        <slot v-if="status === 'loaded'" name="image" />
        <slot v-else-if="status === 'failed'" name="error" />
        <slot v-else-if="status === 'loading'" name="preloader" />
    </div>
</template>

<script lang="ts">
import { Component, Watch, toNative, Vue } from 'vue-facing-decorator'

type Status = 'pending' | 'loading' | 'loaded' | 'failed'

/**
 * Preloads the image rendered by the #image slot and shows #preloader while loading
 * and #error when it failed. The #image slot must contain an element with a src (or data-src) attribute.
 */
@Component
class LoadImage extends Vue {
    status: Status = 'pending'
    src: string | null = null
    crossOrigin: string | undefined = undefined
    private loader: HTMLImageElement | null = null

    getImageAttrs(): Record<string, string> {
        const vnode = this.$slots.image?.find((node) => node.data?.attrs)
        return (vnode?.data?.attrs ?? {}) as Record<string, string>
    }

    created() {
        this.readSource()
    }

    updated() {
        const attrs = this.getImageAttrs()
        const received = attrs.src || attrs['data-src'] || null
        if (this.status === 'loading' && !this.loader) {
            this.createLoader()
            return
        }
        if (this.src !== received) this.readSource()
    }

    beforeUnmount() {
        this.destroyLoader()
    }

    @Watch('src')
    onSrcChanged(value: string | null) {
        this.status = value ? 'loading' : 'pending'
    }

    readSource() {
        const attrs = this.getImageAttrs()
        this.src = attrs.src || attrs['data-src'] || null
        this.crossOrigin = attrs.crossorigin
        if (this.src) {
            this.status = 'loading'
            this.createLoader()
        } else {
            this.status = 'pending'
        }
    }

    createLoader() {
        this.destroyLoader()
        if (!this.src) return

        const img = new Image()
        img.onload = () => {
            this.destroyLoader()
            this.status = 'loaded'
            this.$emit('onLoad')
        }
        img.onerror = (error) => {
            this.destroyLoader()
            this.status = 'failed'
            this.$emit('onError', error)
        }
        if (this.crossOrigin !== undefined) img.crossOrigin = this.crossOrigin
        img.src = this.src
        this.loader = img
    }

    destroyLoader() {
        if (this.loader) {
            this.loader.onload = null
            this.loader.onerror = null
            this.loader = null
        }
    }
}
export default toNative(LoadImage)
</script>
