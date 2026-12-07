<template>
    <div class="webcamBackground" :style="wrapperStyle">
        <video
            v-show="status === 'connected'"
            ref="video"
            :style="webcamStyle"
            class="webcamImage"
            autoplay
            playsinline
            muted
            @loadedmetadata="onLoadedMetadata" />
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

interface OfferData {
    iceUfrag: string
    icePwd: string
    medias: string[]
}

interface RTCIceServerWithCredentialType extends RTCIceServer {
    credentialType?: string
}

@Component
class WebrtcMediaMTX extends mixins(BaseMixin, WebcamMixin) {
    capitalize = capitalize

    @Prop({ required: true }) readonly camSettings!: GuiWebcamStateWebcam
    @Prop({ default: null }) readonly printerUrl!: string | null
    @Prop({ type: String, default: null }) readonly page!: string | null
    @Ref() readonly video!: HTMLVideoElement

    pc: RTCPeerConnection | null = null
    restartTimeout: ReturnType<typeof setTimeout> | null = null
    status: string = 'connecting'
    eTag: string | null = null
    sessionUuid: string | null = null
    queuedCandidates: RTCIceCandidate[] = []
    offerData: OfferData = {
        iceUfrag: '',
        icePwd: '',
        medias: [],
    }
    RESTART_PAUSE = 2000
    aspectRatio: number | null = null
    // Counts the connection attempts. Every step of an attempt runs after an await, so it checks that its attempt is still
    // the current one: an attempt that was stopped (unmount, collapse, url change, restart) must not create a peer
    // connection, send a request or schedule a restart.
    attempt = 0
    unmounted = false

    // stop the video and close the streams if the component is going to be destroyed so we don't leave hanging streams
    beforeUnmount() {
        this.unmounted = true
        this.stop()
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

    get url() {
        let baseUrl = this.camSettings.stream_url
        if (!baseUrl.endsWith('/')) baseUrl += '/'
        baseUrl += 'whep'

        return this.convertUrl(baseUrl, this.printerUrl)
    }

    // stop and restart the video if the url changes
    @Watch('url')
    changedUrl() {
        if (!this.expanded) return

        this.start()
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

    log(msg: string, obj?: unknown) {
        if (obj) {
            window.console.log(`[WebRTC mediamtx] ${msg}`, obj)
            return
        }

        window.console.log(`[WebRTC mediamtx] ${msg}`)
    }

    // webrtc player methods
    // adapted from https://github.com/bluenviron/mediamtx/blob/main/internal/core/webrtc_read_index.html

    unquoteCredential = (v: string) => JSON.parse(`"${v}"`)

    linkToIceServers(links: string | null): RTCIceServer[] {
        if (links === null) return []

        return links.split(', ').map((link) => {
            const m: RegExpMatchArray | null = link.match(
                /^<(.+?)>; rel="ice-server"(; username="(.*?)"; credential="(.*?)"; credential-type="password")?/i
            )

            // break if match is null
            if (m === null) return { urls: '' }

            const ret: RTCIceServerWithCredentialType = {
                urls: [m[1]],
            }

            if (m.length > 3) {
                ret.username = this.unquoteCredential(m[3])
                ret.credential = this.unquoteCredential(m[4])
                ret.credentialType = 'password'
            }

            return ret
        })
    }

    parseOffer(offer: string) {
        const ret: OfferData = {
            iceUfrag: '',
            icePwd: '',
            medias: [],
        }

        for (const line of offer.split('\r\n')) {
            if (line.startsWith('m=')) {
                ret.medias.push(line.slice('m='.length))
            } else if (ret.iceUfrag === '' && line.startsWith('a=ice-ufrag:')) {
                ret.iceUfrag = line.slice('a=ice-ufrag:'.length)
            } else if (ret.icePwd === '' && line.startsWith('a=ice-pwd:')) {
                ret.icePwd = line.slice('a=ice-pwd:'.length)
            }
        }

        return ret
    }

    generateSdpFragment(offerData: OfferData, candidates: RTCIceCandidate[]) {
        // I don't found a specification for this, but it seems to be the only way to make it work
        const candidatesByMedia: Record<number, RTCIceCandidate[]> = {}
        for (const candidate of candidates) {
            const mid = candidate.sdpMLineIndex
            if (mid === null) continue

            // create the array if it doesn't exist
            if (!(mid in candidatesByMedia)) candidatesByMedia[mid] = []
            candidatesByMedia[mid].push(candidate)
        }

        let frag = 'a=ice-ufrag:' + offerData.iceUfrag + '\r\n' + 'a=ice-pwd:' + offerData.icePwd + '\r\n'
        let mid = 0

        for (const media of offerData.medias) {
            if (candidatesByMedia[mid] !== undefined) {
                frag += 'm=' + media + '\r\n' + 'a=mid:' + mid + '\r\n'

                for (const candidate of candidatesByMedia[mid]) {
                    frag += 'a=' + candidate.candidate + '\r\n'
                }
            }

            mid++
        }

        return frag
    }

    isCurrent(attempt: number): boolean {
        return !this.unmounted && attempt === this.attempt
    }

    // Stops the current attempt and any pending restart.
    stop() {
        if (this.restartTimeout !== null) {
            clearTimeout(this.restartTimeout)
            this.restartTimeout = null
        }

        this.terminate()
    }

    async start() {
        if (this.unmounted) return

        // a running attempt and a pending restart are replaced by this one
        this.stop()
        const attempt = this.attempt

        // stop if url is not valid
        if (this.url === null) {
            this.log('invalid url')

            this.scheduleRestart(attempt)
            return
        }

        this.log('requesting ICE servers from ' + this.url)

        try {
            const res = await fetch(this.url, { method: 'OPTIONS' })
            if (!this.isCurrent(attempt)) return

            if (res.status !== 204) {
                this.log('error: Received bad status code:', res.status)
                this.scheduleRestart(attempt)
                return
            }

            await this.onIceServers(res, attempt)
        } catch {
            this.log('error: Cannot connect to backend')
            this.scheduleRestart(attempt)
        }
    }

    async onIceServers(res: Response, attempt: number) {
        const iceServers = this.linkToIceServers(res.headers.get('Link'))
        this.log('ice servers:', iceServers)

        // https://webrtc.org/getting-started/unified-plan-transition-guide
        const pc = markRaw(
            new RTCPeerConnection({
                iceServers,
                sdpSemantics: 'unified-plan',
            } as RTCConfiguration & { sdpSemantics?: string })
        )
        this.pc = pc

        const direction = 'sendrecv'
        pc.addTransceiver('video', { direction })
        pc.addTransceiver('audio', { direction })

        pc.onicecandidate = (evt: RTCPeerConnectionIceEvent) => {
            if (this.isCurrent(attempt)) this.onLocalCandidate(evt, attempt)
        }
        pc.oniceconnectionstatechange = () => {
            if (this.isCurrent(attempt)) this.onConnectionState(attempt)
        }

        pc.ontrack = (evt) => {
            if (!this.isCurrent(attempt)) return

            this.log('new track:', evt.track.kind)
            this.video.srcObject = evt.streams[0]
        }

        const offer = await pc.createOffer()
        if (!this.isCurrent(attempt)) return

        await this.onLocalOffer(offer, attempt)
    }

    async onLocalOffer(offer: RTCSessionDescriptionInit, attempt: number) {
        try {
            const res = await fetch(this.url ?? '', {
                method: 'POST',
                headers: { 'Content-Type': 'application/sdp' },
                body: offer.sdp,
            })
            if (!this.isCurrent(attempt)) return

            if (res.status !== 201) {
                this.log('error: Received bad status code:', res.status)
                this.scheduleRestart(attempt)
                return
            }

            this.offerData = this.parseOffer(offer.sdp ?? '')
            this.pc?.setLocalDescription(offer)

            this.eTag = res.headers.get('ETag')
            const location = res.headers.get('Location') ?? ''
            this.sessionUuid = location?.substring(location.lastIndexOf('/') + 1) ?? null

            // fallback for MediaMTX v1.0.x with broken ETag header
            if (res.headers.has('E-Tag')) this.eTag = res.headers.get('E-Tag')

            const sdp = await res.text()
            if (!this.isCurrent(attempt)) return

            this.onRemoteAnswer(
                new RTCSessionDescription({
                    type: 'answer',
                    sdp,
                }),
                attempt
            )
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err ?? 'unknown error')
            this.log(message)
            this.scheduleRestart(attempt)
        }
    }

    onRemoteAnswer(answer: RTCSessionDescription, attempt: number) {
        if (this.restartTimeout !== null) return

        try {
            this.pc?.setRemoteDescription(answer)
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err)
            this.log(message)
            this.scheduleRestart(attempt)
        }

        if (this.queuedCandidates.length !== 0) {
            this.sendLocalCandidates(this.queuedCandidates, attempt)
            this.queuedCandidates = []
        }
    }

    onConnectionState(attempt: number) {
        if (this.restartTimeout !== null) return

        this.status = this.pc?.iceConnectionState ?? ''
        this.log('peer connection state:', this.status)

        switch (this.status) {
            case 'disconnected':
                this.scheduleRestart(attempt)
        }
    }

    onLocalCandidate(evt: RTCPeerConnectionIceEvent, attempt: number) {
        if (this.restartTimeout !== null) return

        if (evt.candidate !== null) {
            // the PATCH goes to the session the answer named: a candidate found before that is sent with the answer
            if (this.sessionUuid === null) {
                this.queuedCandidates.push(evt.candidate)
                return
            }

            this.sendLocalCandidates([evt.candidate], attempt)
        }
    }

    async sendLocalCandidates(candidates: RTCIceCandidate[], attempt: number) {
        if (this.sessionUuid === null) {
            this.log('Session-UUID is null')
            this.scheduleRestart(attempt)

            return
        }

        const url = (this.url ?? '') + '/' + this.sessionUuid
        try {
            const res = await fetch(url, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/trickle-ice-sdpfrag',
                    'If-Match': this.eTag,
                } as HeadersInit,
                body: this.generateSdpFragment(this.offerData, candidates),
            })
            if (!this.isCurrent(attempt)) return

            if (res.status === 204) return

            if (res.status === 404) {
                this.log('stream not found')
                this.scheduleRestart(attempt)
                return
            }

            this.log(`bad status code ${res.status}`)
            this.scheduleRestart(attempt)
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err)
            this.log(message)
            this.scheduleRestart(attempt)
        }
    }

    // Closes the peer connection and ends the current attempt: its pending steps see that they are stale.
    terminate() {
        this.log('terminating')
        this.attempt++

        if (this.pc !== null) {
            this.pc.close()
            this.pc = null
        }

        this.eTag = null
        this.sessionUuid = null
        this.queuedCandidates = []
    }

    scheduleRestart(attempt: number) {
        if (!this.isCurrent(attempt)) return
        if (this.restartTimeout !== null) return

        this.terminate()

        this.restartTimeout = setTimeout(() => {
            this.log('scheduling restart')
            this.restartTimeout = null
            this.start()
        }, this.RESTART_PAUSE)
    }

    onLoadedMetadata() {
        this.aspectRatio = this.updateAspectRatioFromVideo(this.video)
    }
}
export default toNative(WebrtcMediaMTX)
</script>

<style scoped>
._webcam_webrtc_output {
    aspect-ratio: calc(3 / 2);
}
</style>
