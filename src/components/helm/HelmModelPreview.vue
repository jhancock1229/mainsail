<template>
    <div class="helm-preview" role="img" :aria-label="altText">
        <div v-if="thumbnail && !thumbnailFailed" class="helm-preview__frame">
            <img class="helm-preview__base" :src="thumbnail" alt="" @error="thumbnailFailed = true" />
            <img class="helm-preview__fill" :src="thumbnail" alt="" :style="{ clipPath: fillClip }" />
            <span v-if="showEdge" class="helm-preview__edge" :style="{ top: 100 - reveal + '%' }" />
        </div>
        <svg v-else class="helm-preview__stack" viewBox="0 0 200 120" aria-hidden="true">
            <rect x="30" y="104" width="140" height="5" rx="2" class="helm-preview__bed" />
            <ellipse
                v-for="layer in printedLayers"
                :key="layer.index"
                cx="100"
                :cy="layer.y"
                :rx="layer.rx"
                :ry="layer.ry"
                class="helm-preview__layer-shape"
                :class="{ 'helm-preview__layer-shape--odd': layer.index % 2 === 1 }" />
            <path v-if="outline !== ''" :d="outline" class="helm-preview__outline" />
            <ellipse
                v-if="topOutline !== null"
                cx="100"
                :cy="topOutline.y"
                :rx="topOutline.rx"
                :ry="topOutline.ry"
                class="helm-preview__outline" />
        </svg>
        <span class="helm-preview__label">{{ label }}</span>
    </div>
</template>

<script lang="ts">
import Vue from 'vue'
import Component from 'vue-class-component'
import { Prop, Watch } from 'vue-property-decorator'
import { helmPreviewReveal } from '@/plugins/helmPrint'

interface StackLayer {
    index: number
    y: number
    rx: number
    ry: number
}

const STACK_LAYERS = 40
const LAYER_STEP = 1.9
const BASE_Y = 104
const BASE_RADIUS = 52
const WAIST = 8
const TAPER = 0.35
const ELLIPSE_RATIO = 0.3

/**
 * The model fills up as it prints. With the slicer's thumbnail the picture is revealed from the bottom up;
 * without one, a generic stack of layers is drawn instead.
 */
@Component
export default class HelmModelPreview extends Vue {
    /** Share of the print that is done, 0 to 100. */
    @Prop({ type: Number, required: true }) declare readonly percent: number
    @Prop({ type: Boolean, default: false }) declare readonly finished: boolean
    @Prop({ type: String, default: '' }) declare readonly thumbnail: string
    @Prop({ type: String, default: '' }) declare readonly label: string
    @Prop({ type: String, default: '' }) declare readonly altText: string

    thumbnailFailed = false

    @Watch('thumbnail')
    onThumbnailChange(): void {
        this.thumbnailFailed = false
    }

    get reveal(): number {
        return this.finished ? 100 : helmPreviewReveal(this.percent)
    }

    /** A thin line marks the layer being printed; it is not needed before the first layer or after the last. */
    get showEdge(): boolean {
        return !this.finished && this.reveal > 0 && this.reveal < 100
    }

    get fillClip(): string {
        return `inset(${100 - this.reveal}% 0 0 0)`
    }

    get doneLayers(): number {
        return Math.round((this.reveal / 100) * STACK_LAYERS)
    }

    layer(index: number): StackLayer {
        const rx = BASE_RADIUS + Math.sin((index / STACK_LAYERS) * Math.PI) * WAIST - index * TAPER

        return { index, y: BASE_Y - index * LAYER_STEP, rx, ry: rx * ELLIPSE_RATIO }
    }

    get printedLayers(): StackLayer[] {
        return Array.from({ length: this.doneLayers }, (_, index) => this.layer(index))
    }

    get topOutline(): StackLayer | null {
        return this.doneLayers < STACK_LAYERS ? this.layer(STACK_LAYERS - 1) : null
    }

    get outline(): string {
        if (this.topOutline === null) return ''

        const low = this.layer(Math.max(this.doneLayers - 1, 0))
        const high = this.topOutline

        return `M${100 - low.rx} ${low.y} L${100 - high.rx} ${high.y} M${100 + low.rx} ${low.y} L${100 + high.rx} ${high.y}`
    }
}
</script>

<style scoped>
.helm-preview {
    position: relative;
    height: 100%;
    min-height: 0;
    border: 1px solid var(--shell-line);
    border-radius: var(--shell-radius);
    background: var(--shell-raised);
    overflow: hidden;
}

.helm-preview__frame,
.helm-preview__stack {
    position: absolute;
    inset: 8px;
    width: calc(100% - 16px);
    height: calc(100% - 16px);
}

.helm-preview__base,
.helm-preview__fill {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
}

.helm-preview__base {
    filter: grayscale(1);
    opacity: 0.22;
}

.helm-preview__fill {
    transition: clip-path 0.6s ease;
}

.helm-preview__edge {
    position: absolute;
    left: 0;
    right: 0;
    height: 2px;
    margin-top: -1px;
    background: var(--shell-accent);
    transition: top 0.6s ease;
}

.helm-preview__bed {
    fill: var(--shell-track);
}

.helm-preview__layer-shape {
    fill: color-mix(in srgb, var(--shell-accent) 28%, var(--shell-raised));
    stroke: var(--shell-accent);
    stroke-opacity: 0.55;
    stroke-width: 0.6;
}

.helm-preview__layer-shape--odd {
    fill: color-mix(in srgb, var(--shell-accent) 42%, var(--shell-raised));
}

/* Browsers without color-mix() (Safari before 16.2) keep the plain layer colour. */
@supports not (color: color-mix(in srgb, red, blue)) {
    .helm-preview__layer-shape,
    .helm-preview__layer-shape--odd {
        fill: var(--shell-raised);
    }
}

.helm-preview__outline {
    fill: none;
    stroke: var(--shell-border);
    stroke-width: 0.9;
    stroke-dasharray: 3 3;
}

.helm-preview__label {
    position: absolute;
    left: 8px;
    bottom: 8px;
    padding: 4px 10px;
    border-radius: 8px;
    background: var(--shell-active);
    color: var(--shell-active-text);
    font-size: 12px;
    font-weight: 600;
}

@media (prefers-reduced-motion: reduce) {
    .helm-preview__fill,
    .helm-preview__edge {
        transition: none;
    }
}
</style>
