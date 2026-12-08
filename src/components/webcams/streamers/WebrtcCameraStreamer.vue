<template>
    <div class="webcamBackground" :style="wrapperStyle">
        <video
            v-show="status === 'connected'"
            ref="stream"
            class="webcamImage"
            :style="webcamStyle"
            autoplay
            muted
            playsinline
            @loadedmetadata="onLoadedMetadata" />
        <webcam-nozzle-crosshair v-if="nozzleCrosshair" :webcam="camSettings" />
        <v-row v-if="status !== 'connected'">
            <v-col class="_webcam_webrtc_output text-center d-flex flex-column justify-center align-center">
                <v-progress-circular v-if="status === 'connecting'" indeterminate color="primary" class="mb-3" />
                <span class="mt-3">{{ capitalize(status) }}</span>
            </v-col>
        </v-row>
    </div>
</template>

<script lang="ts">
import { markRaw } from 'vue'
import { Component, Prop, Watch, Ref, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { GuiWebcamStateWebcam } from '@/store/gui/webcams/types'
import WebcamMixin from '@/components/mixins/webcam'
import { capitalize } from '@/plugins/helpers'
import WebcamNozzleCrosshair from '@/components/webcams/WebcamNozzleCrosshair.vue'

interface CameraStreamerResponse extends RTCSessionDescriptionInit {
    id: string
    iceServers?: RTCIceServer[]
}

@Component({
    components: { WebcamNozzleCrosshair },
})
class WebrtcCameraStreamer extends mixins(BaseMixin, WebcamMixin) {
    capitalize = capitalize

    pc: RTCPeerConnection | null = null
    useStun = true
    aspectRatio: null | number = null
    status: string = 'connecting'
    restartTimer: number | null = null
    // Counts the connection attempts. Every step of an attempt runs after an await, so it checks that its attempt is still
    // the current one: an attempt that was stopped (unmount, collapse, url change, restart) must not create a peer
    // connection, send a request or schedule a restart.
    attempt = 0
    unmounted = false

    @Prop({ required: true }) readonly camSettings!: GuiWebcamStateWebcam
    @Prop({ default: null }) readonly printerUrl!: string | null
    @Prop({ type: String, default: null }) readonly page!: string | null
    @Ref() readonly stream!: HTMLVideoElement

    get url() {
        return this.convertUrl(this.camSettings?.stream_url, this.printerUrl)
    }

    get wrapperStyle() {
        return this.getWrapperStyle(this.aspectRatio, this.camSettings.rotation)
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

    get nozzleCrosshair() {
        return this.camSettings.extra_data?.nozzleCrosshair ?? false
    }

    get expanded(): boolean {
        if (this.page !== 'dashboard') return true

        return this.$store.getters['gui/getPanelExpand']('webcam-panel', this.viewport) ?? false
    }

    // start or stop the video when the expanded state changes
    @Watch('expanded', { immediate: true })
    expandChanged(newExpanded: boolean): void {
        if (!newExpanded) {
            this.stop()
            return
        }

        this.start()
    }

    isCurrent(attempt: number): boolean {
        return !this.unmounted && attempt === this.attempt
    }

    // This WebRTC signaling pattern is designed for camera-streamer, a common webcam server the supports WebRTC.
    async start() {
        if (this.restartTimer) {
            this.log('Clearing restart timer before starting stream')
            window.clearTimeout(this.restartTimer)
            this.restartTimer = null
        }

        if (this.unmounted) return

        if (!this.expanded) {
            this.log('Not expanded, not starting stream')
            return
        }

        // a running attempt is replaced by this one
        this.terminate()
        const attempt = this.attempt

        this.log(`Requesting ICE servers from ${this.url}`)

        try {
            const requestIceServers = this.useStun ? [{ urls: ['stun:stun.l.google.com:19302'] }] : null
            const response = await fetch(this.url, {
                body: JSON.stringify({ type: 'request', iceServers: requestIceServers, keepAlive: true }),
                method: 'POST',
            })
            if (!this.isCurrent(attempt)) return

            if (this.useStun && response.status === 500) {
                const errorMessage = await response.text()
                this.log('Server returned 500 error, likely due to unsupported ICE server request.')
                this.log(`Serer error message: ${errorMessage}`)
                this.useStun = false
                this.restartStream(undefined, attempt)
                return
            }

            if (response.status !== 200) {
                this.log(`Failed to start stream: ${response.status}`)
                this.restartStream(undefined, attempt)
                return
            }

            const answer = await response.json()
            if (!this.isCurrent(attempt)) return

            await this.onIceServers(answer, attempt)
        } catch (e) {
            this.log('Failed to start stream', e)
        }
    }

    async onIceServers(iceResponse: CameraStreamerResponse, attempt: number) {
        if (this.pc) this.pc.close()

        // It's important to set any ICE servers returned, which could include servers we requested or servers
        // setup by the server. But note that older versions of camera-streamer won't return this property.
        // https://webrtc.org/getting-started/unified-plan-transition-guide
        const peerConnectionConfig: RTCConfiguration & { sdpSemantics?: string } = {
            iceServers: iceResponse.iceServers ?? [],
            sdpSemantics: 'unified-plan',
        }
        const pc = markRaw(new RTCPeerConnection(peerConnectionConfig))
        this.pc = pc

        pc.addTransceiver('video', { direction: 'recvonly' })

        if ('iceServers' in iceResponse) {
            pc.onicecandidate = (e: RTCPeerConnectionIceEvent) => {
                if (this.isCurrent(attempt)) this.onIceCandidate(e, iceResponse.id, attempt)
            }
        } else {
            this.log('No ICE servers returned, so the current camera-streamer version may not support them')
        }

        pc.onconnectionstatechange = () => {
            if (this.isCurrent(attempt)) this.onConnectionStateChange(attempt)
        }
        pc.ontrack = (e) => {
            if (this.isCurrent(attempt)) this.onTrack(e)
        }
        pc.ondatachannel = (e) => {
            if (this.isCurrent(attempt)) this.onDataChannel(e)
        }

        await pc.setRemoteDescription(iceResponse)
        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        if (!this.isCurrent(attempt)) return

        const offer = pc.localDescription
        if (!offer) {
            this.log('Failed to create offer')
            this.restartStream(undefined, attempt)
            return
        }

        try {
            const response = await fetch(this.url, {
                body: JSON.stringify({
                    type: offer?.type,
                    id: iceResponse.id,
                    sdp: offer?.sdp,
                }),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            })
            if (response.status !== 200) {
                this.log(`Failed to send offer: ${response.status}`)
                this.restartStream(undefined, attempt)
            }
        } catch (e) {
            this.log('Failed to send offer', e)
            this.restartStream(undefined, attempt)
        }
    }

    async onIceCandidate(e: RTCPeerConnectionIceEvent, id: string, attempt: number) {
        if (!e.candidate) return

        try {
            const response = await fetch(this.url, {
                body: JSON.stringify({
                    id,
                    type: 'remote_candidate',
                    candidates: [e.candidate],
                }),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            })
            if (response.status !== 200) {
                this.log(`Failed to send ICE candidate: ${response.status}`)
                this.restartStream(undefined, attempt)
            }
        } catch (e) {
            this.log('Failed to send ICE candidate', e)
            this.restartStream(undefined, attempt)
        }
    }

    onConnectionStateChange(attempt: number) {
        this.status = this.pc?.connectionState ?? 'connecting'

        this.log(`State: ${this.status}`)

        if (['failed', 'disconnected'].includes(this.status)) {
            this.restartStream(5000, attempt)
        }
    }

    onTrack(e: RTCTrackEvent) {
        if (e.track.kind !== 'video') return

        this.stream.srcObject = e.streams[0]
    }

    onDataChannel(event: RTCDataChannelEvent) {
        const receiveChannel = event.channel

        this.log(`Data channel opened: ${receiveChannel.label}`)

        if (receiveChannel.label !== 'keepalive') {
            this.log(`Unknown data channel label: ${receiveChannel.label}`)
            return
        }

        receiveChannel.onmessage = (message) => {
            if (message.data !== 'ping') return

            receiveChannel.send('pong')
        }
    }

    log(msg: string, obj?: unknown) {
        const message = `[WebRTC camera-streamer] ${msg}`
        if (obj) {
            window.console.log(message, obj)
            return
        }

        window.console.log(message)
    }

    beforeUnmount() {
        this.unmounted = true
        this.stop()
    }

    // Stops the current attempt and any pending restart.
    stop() {
        if (this.restartTimer) {
            window.clearTimeout(this.restartTimer)
            this.restartTimer = null
        }

        this.terminate()
    }

    // Closes the peer connection and ends the current attempt: its pending steps see that they are stale.
    terminate() {
        this.log('Terminating stream')
        this.attempt++
        this.pc?.close()
        this.pc = null
    }

    // Restarts the stream after a delay. A step of an attempt passes its attempt: once that attempt was stopped, it does not
    // restart anything.
    restartStream(delay = 500, attempt: number | null = null) {
        if (this.unmounted) return
        if (attempt !== null && !this.isCurrent(attempt)) return

        this.terminate()

        if (this.restartTimer) return

        this.restartTimer = window.setTimeout(async () => {
            this.restartTimer = null
            await this.start()
        }, delay)
    }

    onLoadedMetadata() {
        this.aspectRatio = this.updateAspectRatioFromVideo(this.stream)
    }

    @Watch('url')
    changedUrl() {
        this.restartStream()
    }
}
export default toNative(WebrtcCameraStreamer)
</script>

<style scoped>
._webcam_webrtc_output {
    aspect-ratio: calc(3 / 2);
}
</style>
