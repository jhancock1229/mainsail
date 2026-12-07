<template>
    <div v-if="current_filename" ref="wrapper" class="statusPanel-printstatus-thumbnail">
        <v-img
            v-if="boolBigThumbnail"
            ref="bigThumbnail"
            :src="thumbnailBig"
            tabindex="-1"
            class="d-flex align-end statusPanel-big-thumbnail"
            height="200"
            :style="thumbnailStyle"
            @focus="focus = true"
            @blur="focus = false">
            <v-card-title class="text-white py-2 px-2" :style="styleThumbnailOverlay">
                <v-row>
                    <v-col>
                        <span class="text-subtitle-2 text-truncate px-0 text-disabled d-block">
                            <v-icon size="small" class="mr-2">{{ mdiFileOutline }}</v-icon>
                            {{ current_filename }}
                        </span>
                    </v-col>
                </v-row>
            </v-card-title>
        </v-img>
        <template v-else>
            <v-container>
                <v-row>
                    <v-col
                        :class="thumbnailSmall ? 'py-3' : 'py-2'"
                        :style="thumbnailSmall ? 'width: calc(100% - 40px);' : ''">
                        <span class="text-subtitle-2 text-truncate d-block px-0 text-disabled">
                            <v-icon size="small" class="mr-2">{{ mdiFileOutline }}</v-icon>
                            {{ current_filename }}
                        </span>
                    </v-col>
                    <v-col v-if="thumbnailSmall" cols="auto" class="pa-2 pl-0">
                        <template v-if="thumbnailSmall && thumbnailBig">
                            <v-tooltip location="top" content-class="tooltip__content-opacity1">
                                <template #activator="{ props }">
                                    <load-image class="d-flex">
                                        <template #image>
                                            <img
                                                :src="thumbnailSmall"
                                                width="32"
                                                height="32"
                                                :alt="current_filename"
                                                v-bind="props" />
                                        </template>
                                        <template #preloader>
                                            <div>
                                                <v-progress-circular indeterminate color="primary" />
                                            </div>
                                        </template>
                                        <template #error>
                                            <div>
                                                <v-icon>{{ mdiFile }}</v-icon>
                                            </div>
                                        </template>
                                    </load-image>
                                </template>
                                <span><img :src="thumbnailBig" width="250" :alt="current_filename" /></span>
                            </v-tooltip>
                        </template>
                        <template v-else-if="thumbnailSmall">
                            <load-image>
                                <template #image>
                                    <img :src="thumbnailSmall" width="32" height="32" :alt="current_filename" />
                                </template>
                                <template #preloader>
                                    <div>
                                        <v-progress-circular indeterminate color="primary" />
                                    </div>
                                </template>
                                <template #error>
                                    <div>
                                        <v-icon>{{ mdiFile }}</v-icon>
                                    </div>
                                </template>
                            </load-image>
                        </template>
                    </v-col>
                </v-row>
            </v-container>
        </template>
    </div>
</template>

<script lang="ts">
import { markRaw } from 'vue'
import { Component, Prop, Watch, Ref, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { defaultBigThumbnailBackground, thumbnailBigMin, thumbnailSmallMax, thumbnailSmallMin } from '@/store/variables'
import { mdiFileOutline, mdiFile } from '@mdi/js'
import { Debounce } from '@/plugins/debounce'
import { escapePath } from '@/plugins/helpers'
import { FileStateFileThumbnail } from '@/store/files/types'
import type { ComponentPublicInstance as Vue } from 'vue'

@Component({})
class StatusPanelPrintstatusThumbnail extends mixins(BaseMixin) {
    @Prop({ type: Boolean, default: false }) readonly compact!: boolean

    mdiFileOutline = mdiFileOutline
    mdiFile = mdiFile

    focus = false
    thumbnailFactor = 0
    resizeObserver: ResizeObserver | null = null

    @Ref() readonly wrapper!: HTMLDivElement
    @Ref() readonly bigThumbnail!: Vue

    get current_filename() {
        return this.$store.state.printer.print_stats?.filename ?? ''
    }

    get current_file() {
        return this.$store.state.printer.current_file ?? {}
    }

    get thumbnailBig() {
        if ('thumbnails' in this.current_file && this.current_file.thumbnails.length) {
            const thumbnail = this.current_file.thumbnails.find(
                (thumb: FileStateFileThumbnail) => thumb.width >= thumbnailBigMin
            )

            if (thumbnail && 'relative_path' in thumbnail) {
                let relative_url = ''
                if (this.current_file.filename.lastIndexOf('/') !== -1) {
                    relative_url = this.current_file.filename.substr(0, this.current_file.filename.lastIndexOf('/') + 1)
                }

                if (thumbnail && 'relative_path' in thumbnail) {
                    return `${this.apiUrl}/server/files/gcodes/${escapePath(
                        relative_url + thumbnail.relative_path
                    )}?timestamp=${this.current_file.modified}`
                }
            }
        }

        return ''
    }

    get thumbnailBigHeight() {
        if ('thumbnails' in this.current_file && this.current_file.thumbnails.length) {
            const thumbnail = this.current_file.thumbnails.find(
                (thumb: FileStateFileThumbnail) => thumb.width >= thumbnailBigMin
            )

            if (thumbnail && 'height' in thumbnail) {
                return thumbnail.height
            }
        }

        return 200
    }

    get thumbnailBigWidth() {
        if ('thumbnails' in this.current_file && this.current_file.thumbnails.length) {
            const thumbnail = this.current_file.thumbnails.find(
                (thumb: FileStateFileThumbnail) => thumb.width >= thumbnailBigMin
            )

            if (thumbnail && 'width' in thumbnail) {
                return thumbnail.width
            }
        }

        return 300
    }

    get thumbnailSmall() {
        if ('thumbnails' in this.current_file && this.current_file.thumbnails.length) {
            const thumbnail = this.current_file.thumbnails.find(
                (thumb: FileStateFileThumbnail) =>
                    thumb.width >= thumbnailSmallMin &&
                    thumb.width <= thumbnailSmallMax &&
                    thumb.height >= thumbnailSmallMin &&
                    thumb.height <= thumbnailSmallMax
            )

            if (thumbnail && 'relative_path' in thumbnail) {
                let relative_url = ''
                if (this.current_file.filename.lastIndexOf('/') !== -1) {
                    relative_url = this.current_file.filename.substr(0, this.current_file.filename.lastIndexOf('/') + 1)
                }

                if (thumbnail && 'relative_path' in thumbnail) {
                    return `${this.apiUrl}/server/files/gcodes/${escapePath(
                        relative_url + thumbnail.relative_path
                    )}?timestamp=${this.current_file.modified}`
                }
            }
        }

        return ''
    }

    get boolBigThumbnail() {
        const setting = this.$store.state.gui.uiSettings.boolBigThumbnail ?? true

        return this.current_filename && setting && this.thumbnailBig && !this.compact
    }

    get bigThumbnailBackground() {
        return this.$store.state.gui.uiSettings.bigThumbnailBackground ?? defaultBigThumbnailBackground
    }

    get thumbnailStyle() {
        const output: { height: string; backgroundColor?: string } = {
            height: '200px',
        }

        if (!this.printstatusThumbnailZoom) {
            output.height = '100%'
        } else if (this.focus && this.thumbnailBlurHeight > 0) {
            output.height = `${this.thumbnailBlurHeight}px`
        }

        if (defaultBigThumbnailBackground.toLowerCase() !== this.bigThumbnailBackground.toLowerCase()) {
            output.backgroundColor = this.bigThumbnailBackground

            return output
        }

        return output
    }

    get styleThumbnailOverlay() {
        const style = {
            backgroundColor: 'rgba(0, 0, 0, 0.3)',
            backdropFilter: 'blur(3px)',
        }

        if (!this.$vuetify.theme.global.current.dark) {
            style.backgroundColor = 'rgba(255, 255, 255, 0.3)'
        }

        return style
    }

    get thumbnailBlurHeight() {
        if (this.thumbnailFactor === 0) return 0

        return Math.round(this.thumbnailBigHeight * this.thumbnailFactor)
    }

    get printstatusThumbnailZoom() {
        return this.$store.state.gui.uiSettings.printstatusThumbnailZoom ?? true
    }

    mounted() {
        this.setupResizeObserver()
    }

    beforeUnmount() {
        this.resizeObserver?.disconnect()
    }

    calcThumbnailFactor() {
        const thumbnailClientWidth = this.bigThumbnail?.$el.clientWidth ?? 0
        if (!thumbnailClientWidth || !this.thumbnailBigWidth) this.thumbnailFactor = 0

        return (this.thumbnailFactor = thumbnailClientWidth / this.thumbnailBigWidth)
    }

    setupResizeObserver() {
        this.resizeObserver?.disconnect()

        if (!this.wrapper) return

        this.resizeObserver = markRaw(new ResizeObserver(() => this.handleResize()))
        this.resizeObserver.observe(this.wrapper)
    }

    @Debounce(200)
    handleResize() {
        this.$nextTick(() => {
            this.calcThumbnailFactor()
        })
    }

    @Watch('current_filename')
    onCurrentFilenameChanged() {
        this.$nextTick(() => this.calcThumbnailFactor())
    }
}
export default toNative(StatusPanelPrintstatusThumbnail)
</script>

<style scoped>
.statusPanel-big-thumbnail {
    transition: height 0.25s ease-out;
}

.statusPanel-printstatus-thumbnail {
    position: relative;
}

.statusPanel-thumbnail-overlay {
    background-color: rgba(0, 0, 0, 0.3);
    backdrop-filter: blur(3px);
}
</style>
