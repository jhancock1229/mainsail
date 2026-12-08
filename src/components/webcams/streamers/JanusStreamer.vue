<template>
    <div class="webcamBackground" :style="wrapperStyle">
        <video
            v-show="status === 'started'"
            ref="stream"
            class="webcamImage"
            :style="webcamStyle"
            autoplay
            muted
            playsinline
            @loadedmetadata="onLoadedMetadata" />
        <v-row v-if="status !== 'started'">
            <v-col class="_webcam_webrtc_output text-center d-flex flex-column justify-center align-center">
                <v-progress-circular v-if="status === 'connecting'" indeterminate color="primary" class="mb-3" />
                <span class="mt-3">{{ status }}</span>
            </v-col>
        </v-row>
    </div>
</template>

<script lang="ts">
import { markRaw } from 'vue'
import { Component, Prop, Watch, Ref, mixins, toNative } from 'vue-facing-decorator'
import { JanusJs, JanusSession, JanusStreamingPlugin } from 'typed_janus_js'
import BaseMixin from '@/components/mixins/base'
import type { ConstructorOptions } from 'typed_janus_js/dist/interfaces/janus'
import { GuiWebcamStateWebcam } from '@/store/gui/webcams/types'
import WebcamMixin from '@/components/mixins/webcam'

@Component
class JanusStreamer extends mixins(BaseMixin, WebcamMixin) {
    janusClient: JanusJs | null = null
    session: JanusSession | null = null
    handle: JanusStreamingPlugin | null = null
    useStun = false
    aspectRatio: null | number = null
    status: string = 'connecting'
    // Counts the connection attempts. Every step of an attempt runs after an await, so it checks that its attempt is still
    // the current one: a session created for an attempt that was stopped (unmount, url change) is destroyed at once.
    attempt = 0
    unmounted = false

    @Prop({ required: true }) readonly camSettings!: GuiWebcamStateWebcam
    @Prop({ default: null }) readonly printerUrl!: string | null
    @Ref() readonly stream!: HTMLVideoElement

    get url() {
        const baseUrl = this.camSettings.stream_url
        let url = new URL(baseUrl, this.printerUrl === null ? this.hostUrl.toString() : this.printerUrl)
        url.port = '8188'
        url.protocol = this.printerUrl?.startsWith('https') ? 'wss' : 'ws'

        if (baseUrl.startsWith('ws') || baseUrl.startsWith('http')) {
            url = new URL(baseUrl)
            const pathnameParts = url.pathname.split('/')
            url.pathname = pathnameParts.slice(0, pathnameParts.length - 1).join('/')
        }

        return url
    }

    get wrapperStyle() {
        return this.getWrapperStyle(this.aspectRatio, this.camSettings.rotation)
    }

    get streamId() {
        const pathnameParts = new URL(this.camSettings.stream_url).pathname.split('/')
        return pathnameParts[pathnameParts.length - 1]
    }

    get webcamStyle() {
        return {
            transform: this.generateTransform(
                this.camSettings.flip_horizontal ?? false,
                this.camSettings.flip_vertical ?? false,
                this.camSettings.rotation ?? 0,
                this.aspectRatio ?? 1
            ),
        }
    }

    get streamConfig() {
        const config: ConstructorOptions = {
            server: this.url.toString(),
        }

        if (this.useStun) {
            config.iceServers = [{ urls: ['stun:stun.l.google.com:19302'] }]
        }

        return config
    }

    isCurrent(attempt: number): boolean {
        return !this.unmounted && attempt === this.attempt
    }

    async startStream() {
        // a session of an earlier start is replaced: it is destroyed, not left running
        this.stopStream()
        const attempt = this.attempt
        const janusClient = markRaw(new JanusJs(this.streamConfig))
        this.janusClient = janusClient
        await janusClient.init({ debug: false })
        if (!this.isCurrent(attempt)) return

        const session = markRaw(await janusClient.createSession())
        if (!this.isCurrent(attempt)) {
            session.destroy({})
            return
        }
        this.session = session

        const handle = markRaw(
            await session.attach<JanusStreamingPlugin>(JanusStreamingPlugin, { opaqueId: undefined })
        )
        // a stopped attempt destroyed its session already
        if (!this.isCurrent(attempt)) return
        this.handle = handle

        this.handle?.onMessage.subscribe(async ({ message, jsep }) => {
            if (message?.result?.status) {
                this.status = message.result.status
            }
            if (jsep) {
                const answer = await this.handle?.createAnswer({ jsep })
                this.handle?.send({ message: { request: 'start' }, jsep: answer })
            }
        })
        const remoteStream = new MediaStream()
        JanusJs.attachMediaStream(this.stream as HTMLMediaElement, remoteStream)
        this.handle?.onRemoteTrack.subscribe(({ on, track }) => {
            if (on) remoteStream.addTrack(track)
            else remoteStream.removeTrack(track)
        })
        this.handle.onIceState.subscribe((value) => {
            console.log(`ICE state changed to ${value}`)
        })
        this.handle.onError.subscribe((value) => {
            this.status = `errored: ${JSON.stringify(value)}`
        })
        await this.handle.send({ message: { request: 'watch', id: parseInt(this.streamId!) } })
    }

    mounted() {
        this.startStream()
    }

    onLoadedMetadata() {
        this.aspectRatio = this.updateAspectRatioFromVideo(this.stream)
    }

    // Ends the current attempt and destroys its session.
    stopStream() {
        this.attempt++
        const session = this.session
        this.session = null
        this.handle = null

        return session?.destroy({})
    }

    beforeUnmount() {
        this.unmounted = true
        this.stopStream()
    }

    // url is a new URL object whenever camSettings is replaced: only a different address restarts the stream
    @Watch('url')
    async changedUrl(newUrl: URL, oldUrl?: URL) {
        if (newUrl.toString() === oldUrl?.toString()) return

        const stopping = this.stopStream()
        const attempt = this.attempt
        await stopping
        // a later change or the unmount took over while the session was being destroyed
        if (this.unmounted || attempt !== this.attempt) return

        await this.startStream()
    }
}
export default toNative(JanusStreamer)
</script>

<style scoped>
._webcam_webrtc_output {
    aspect-ratio: calc(3 / 2);
}
</style>
