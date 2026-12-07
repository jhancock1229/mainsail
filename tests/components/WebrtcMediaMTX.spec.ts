// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive } from 'vue'
import { createStore } from 'vuex'
import WebrtcMediaMTX from '@/components/webcams/streamers/WebrtcMediaMTX.vue'
import { mountComponent } from '../setup/mount'

const STREAM = 'http://cam.test/stream/'
const WHEP = 'http://cam.test/stream/whep'
const OFFER_SDP = 'v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=ice-ufrag:abc\r\na=ice-pwd:def\r\n'

class FakePeerConnection {
    static instances: FakePeerConnection[] = []

    closed = false
    iceConnectionState = 'new'
    onicecandidate: ((evt: { candidate: unknown }) => void) | null = null
    oniceconnectionstatechange: (() => void) | null = null
    ontrack: ((evt: unknown) => void) | null = null
    addTransceiver = vi.fn()
    setLocalDescription = vi.fn(() => Promise.resolve())
    setRemoteDescription = vi.fn(() => Promise.resolve())

    constructor() {
        FakePeerConnection.instances.push(this)
    }

    createOffer() {
        return Promise.resolve({ type: 'offer', sdp: OFFER_SDP })
    }

    close() {
        this.closed = true
    }

    static open() {
        return FakePeerConnection.instances.filter((pc) => !pc.closed)
    }
}

type Request = { url: string; method: string; resolve: (res: Response) => void; reject: (err: Error) => void }

let requests: Request[]

const response = (status: number, headers: Record<string, string> = {}, body = '') =>
    ({
        status,
        headers: new Headers(headers),
        text: () => Promise.resolve(body),
    }) as unknown as Response

const flush = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve()
    await nextTick()
}

const pending = (method: string) => requests.filter((request) => request.method === method)

const mountStreamer = (props: Record<string, unknown> = {}) => {
    const expanded = reactive({ value: true })
    const store = createStore({
        state: { socket: { port: 80 }, server: { config: {} }, printer: {} },
        getters: {
            'socket/getHostUrl': () => 'http://printer.test/',
            'gui/getPanelExpand': () => () => expanded.value,
        },
    })
    const wrapper = mountComponent(WebrtcMediaMTX, {
        props: { camSettings: { stream_url: STREAM, rotation: 0 }, page: 'page', ...props },
        plugins: [store],
        global: {
            stubs: { 'v-row': true, 'v-col': true, 'v-progress-circular': true },
            mocks: { $vuetify: { display: { mobile: true } } },
        },
    })

    return { wrapper, expanded }
}

describe('WebrtcMediaMTX', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        requests = []
        FakePeerConnection.instances = []
        vi.stubGlobal('RTCPeerConnection', FakePeerConnection)
        vi.stubGlobal(
            'RTCSessionDescription',
            class {
                constructor(public init: unknown) {}
            }
        )
        vi.stubGlobal(
            'fetch',
            vi.fn(
                (url: string, init: { method: string }) =>
                    new Promise<Response>((resolve, reject) =>
                        requests.push({ url, method: init.method, resolve, reject })
                    )
            )
        )
        vi.spyOn(window.console, 'log').mockImplementation(() => undefined)
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    it('connects: OPTIONS, then POST of the offer, then PATCH of the local candidates to the session', async () => {
        const { wrapper } = mountStreamer()
        await flush()

        expect(pending('OPTIONS').map((request) => request.url)).toEqual([WHEP])
        pending('OPTIONS')[0].resolve(response(204))
        await flush()

        expect(FakePeerConnection.instances).toHaveLength(1)
        pending('POST')[0].resolve(response(201, { ETag: '"e1"', Location: '/stream/whep/session-1' }, 'answer'))
        await flush()

        const pc = FakePeerConnection.instances[0]
        expect(pc.setRemoteDescription).toHaveBeenCalled()
        pc.onicecandidate?.({ candidate: { candidate: 'candidate:1', sdpMLineIndex: 0 } })
        await flush()

        expect(pending('PATCH').map((request) => request.url)).toEqual([`${WHEP}/session-1`])

        wrapper.unmount()
        expect(pc.closed).toBe(true)
    })

    it('sends a candidate found before the answer to the session the answer names', async () => {
        const { wrapper } = mountStreamer()
        await flush()
        pending('OPTIONS')[0].resolve(response(204))
        await flush()

        FakePeerConnection.instances[0].onicecandidate?.({ candidate: { candidate: 'candidate:1', sdpMLineIndex: 0 } })
        await flush()
        expect(pending('PATCH')).toHaveLength(0)

        pending('POST')[0].resolve(response(201, { ETag: '"e1"', Location: '/stream/whep/session-1' }, 'answer'))
        await flush()

        expect(pending('PATCH').map((request) => request.url)).toEqual([`${WHEP}/session-1`])
        expect(FakePeerConnection.open()).toHaveLength(1)
        wrapper.unmount()
    })

    it('creates no peer connection when it is unmounted while the ICE servers are requested', async () => {
        const { wrapper } = mountStreamer()
        await flush()

        wrapper.unmount()
        pending('OPTIONS')[0].resolve(response(204))
        await flush()

        expect(FakePeerConnection.open()).toHaveLength(0)
        expect(pending('POST')).toHaveLength(0)
    })

    it('closes the peer connection when it is unmounted while the offer is posted', async () => {
        const { wrapper } = mountStreamer()
        await flush()
        pending('OPTIONS')[0].resolve(response(204))
        await flush()

        wrapper.unmount()
        pending('POST')[0].resolve(response(201, { ETag: '"e1"', Location: '/stream/whep/session-1' }, 'answer'))
        await flush()

        expect(FakePeerConnection.open()).toHaveLength(0)
        expect(FakePeerConnection.instances[0].setRemoteDescription).not.toHaveBeenCalled()
    })

    it('does not restart after it was unmounted while a request was failing', async () => {
        const { wrapper } = mountStreamer()
        await flush()

        wrapper.unmount()
        pending('OPTIONS')[0].reject(new Error('network error'))
        await flush()
        await vi.advanceTimersByTimeAsync(10_000)

        expect(requests).toHaveLength(1)
    })

    it('does not restart after it was unmounted while a candidate was sent', async () => {
        const { wrapper } = mountStreamer()
        await flush()
        pending('OPTIONS')[0].resolve(response(204))
        await flush()
        pending('POST')[0].resolve(response(201, { ETag: '"e1"', Location: '/stream/whep/session-1' }, 'answer'))
        await flush()
        FakePeerConnection.instances[0].onicecandidate?.({ candidate: { candidate: 'candidate:1', sdpMLineIndex: 0 } })
        await flush()

        wrapper.unmount()
        pending('PATCH')[0].resolve(response(404))
        await flush()
        await vi.advanceTimersByTimeAsync(10_000)

        expect(pending('OPTIONS')).toHaveLength(1)
        expect(FakePeerConnection.open()).toHaveLength(0)
    })

    it('keeps one peer connection when the url changes while it is connecting', async () => {
        const { wrapper } = mountStreamer()
        await flush()

        await wrapper.setProps({ camSettings: { stream_url: 'http://cam.test/other/', rotation: 0 } })
        await flush()
        pending('OPTIONS').forEach((request) => request.resolve(response(204)))
        await flush()
        pending('POST').forEach((request) =>
            request.resolve(response(201, { ETag: '"e1"', Location: '/x/whep/session-1' }, 'answer'))
        )
        await flush()

        expect(FakePeerConnection.open()).toHaveLength(1)
        expect(pending('POST').map((request) => request.url)).toEqual(['http://cam.test/other/whep'])

        wrapper.unmount()
        expect(FakePeerConnection.open()).toHaveLength(0)
    })

    it('does not restart a stream that was collapsed while a restart was pending', async () => {
        const { wrapper, expanded } = mountStreamer({ page: 'dashboard' })
        await flush()
        pending('OPTIONS')[0].resolve(response(500))
        await flush()

        expanded.value = false
        await flush()
        await vi.advanceTimersByTimeAsync(10_000)

        expect(pending('OPTIONS')).toHaveLength(1)
        wrapper.unmount()
    })
})
