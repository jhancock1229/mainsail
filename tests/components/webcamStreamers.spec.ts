// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive, type Component } from 'vue'
import { createStore } from 'vuex'
import WebrtcCameraStreamer from '@/components/webcams/streamers/WebrtcCameraStreamer.vue'
import WebrtcGo2rtc from '@/components/webcams/streamers/WebrtcGo2rtc.vue'
import JMuxerStream from '@/components/webcams/streamers/JMuxerStream.vue'
import JanusStreamer from '@/components/webcams/streamers/JanusStreamer.vue'
import { mountComponent } from '../setup/mount'

// What every streamer is checked for: what it leaves open (peer connections, websockets, sessions) and whether it
// keeps reconnecting after it was unmounted or collapsed.

class FakePeerConnection {
    static instances: FakePeerConnection[] = []

    closed = false
    connectionState = 'new'
    localDescription: RTCSessionDescriptionInit | null = null
    onicecandidate: ((evt: { candidate: unknown }) => void) | null = null
    onconnectionstatechange: (() => void) | null = null
    ontrack: ((evt: unknown) => void) | null = null
    ondatachannel: ((evt: unknown) => void) | null = null
    addTransceiver = vi.fn(() => ({ receiver: { track: null } }))
    addEventListener = vi.fn()
    setRemoteDescription = vi.fn(() => Promise.resolve())
    createAnswer = vi.fn(() => Promise.resolve({ type: 'answer', sdp: 'answer' }))
    createOffer = vi.fn(() => Promise.resolve({ type: 'offer', sdp: 'offer' }))
    setLocalDescription = vi.fn((description: RTCSessionDescriptionInit) => {
        this.localDescription = description
        return Promise.resolve()
    })

    constructor() {
        FakePeerConnection.instances.push(this)
    }

    close() {
        this.closed = true
    }

    static open() {
        return FakePeerConnection.instances.filter((pc) => !pc.closed)
    }
}

class FakeWebSocket extends EventTarget {
    static instances: FakeWebSocket[] = []

    closed = false
    binaryType = 'blob'
    send = vi.fn()

    constructor(public url: string) {
        super()
        FakeWebSocket.instances.push(this)
    }

    // A socket closed while it is still connecting reports an unclean close, as browsers do.
    close() {
        if (this.closed) return
        this.closed = true
        const event = new Event('close') as Event & { wasClean: boolean }
        Object.defineProperty(event, 'wasClean', { value: false })
        setTimeout(() => this.dispatchEvent(event), 0)
    }

    message(data: unknown) {
        const event = new Event('message') as Event & { data: unknown }
        Object.defineProperty(event, 'data', { value: data })
        this.dispatchEvent(event)
    }

    static open() {
        return FakeWebSocket.instances.filter((ws) => !ws.closed)
    }
}

const jmuxers = vi.hoisted(() => [] as { feed: ReturnType<typeof vi.fn>; destroyed: boolean }[])
vi.mock('jmuxer', () => ({
    default: class {
        feed = vi.fn()
        destroyed = false

        constructor() {
            jmuxers.push(this)
        }

        destroy() {
            this.destroyed = true
        }
    },
}))

const janus = vi.hoisted(() => ({
    inits: [] as (() => void)[],
    sessions: [] as { destroyed: boolean }[],
}))
vi.mock('typed_janus_js', () => {
    const subject = () => ({ subscribe: () => undefined })
    class JanusStreamingPlugin {}

    return {
        JanusStreamingPlugin,
        JanusJs: class {
            static attachMediaStream() {}

            init() {
                return new Promise<void>((resolve) => janus.inits.push(resolve))
            }

            createSession() {
                const session = {
                    destroyed: false,
                    // the request is sent at once (destroyed); the server answers later, as Janus does
                    destroy() {
                        session.destroyed = true
                        return new Promise<void>((resolve) => setTimeout(resolve, 50))
                    },
                    attach: () =>
                        Promise.resolve({
                            onMessage: subject(),
                            onRemoteTrack: subject(),
                            onIceState: subject(),
                            onError: subject(),
                            send: () => Promise.resolve(),
                        }),
                }
                janus.sessions.push(session)
                return Promise.resolve(session)
            }
        },
    }
})

type Request = { url: string; body: unknown; resolve: (res: Response) => void; reject: (err: Error) => void }
let requests: Request[]

const response = (status: number, json: unknown = {}) =>
    ({ status, json: () => Promise.resolve(json), text: () => Promise.resolve('') }) as unknown as Response

const flush = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve()
    await nextTick()
}

const mountStreamer = (component: Component, props: Record<string, unknown> = {}) => {
    const expanded = reactive({ value: true })
    const store = createStore({
        state: { socket: { port: 80, protocol: 'ws' }, server: { config: {} }, printer: {} },
        getters: {
            'socket/getHostUrl': () => 'http://printer.test/',
            'gui/getPanelExpand': () => () => expanded.value,
        },
    })
    const wrapper = mountComponent(component, {
        props: { camSettings: { stream_url: 'http://cam.test/webrtc', rotation: 0 }, page: 'page', ...props },
        plugins: [store],
        global: {
            stubs: { 'v-row': true, 'v-col': true, 'v-progress-circular': true, WebcamNozzleCrosshair: true },
            mocks: { $vuetify: { display: { mobile: true } } },
        },
    })

    return { wrapper, expanded }
}

beforeEach(() => {
    vi.useFakeTimers()
    requests = []
    FakePeerConnection.instances = []
    FakeWebSocket.instances = []
    jmuxers.length = 0
    janus.inits.length = 0
    janus.sessions.length = 0
    vi.stubGlobal('RTCPeerConnection', FakePeerConnection)
    vi.stubGlobal('WebSocket', FakeWebSocket)
    vi.stubGlobal('MediaStream', class {})
    vi.stubGlobal(
        'fetch',
        vi.fn(
            (url: string, init: { body?: string }) =>
                new Promise<Response>((resolve, reject) =>
                    requests.push({ url, body: JSON.parse(init.body ?? '{}'), resolve, reject })
                )
        )
    )
    vi.spyOn(window.console, 'log').mockImplementation(() => undefined)
    vi.spyOn(window.console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

describe('WebrtcCameraStreamer', () => {
    const ice = { type: 'offer', sdp: 'offer', id: 'session-1', iceServers: [] }

    it('connects: requests the ICE servers, then sends the answer', async () => {
        const { wrapper } = mountStreamer(WebrtcCameraStreamer)
        await flush()

        requests[0].resolve(response(200, ice))
        await flush()

        expect(FakePeerConnection.open()).toHaveLength(1)
        expect(requests.map((request) => (request.body as { type: string }).type)).toEqual(['request', 'answer'])

        wrapper.unmount()
        expect(FakePeerConnection.open()).toHaveLength(0)
    })

    it('creates no peer connection when it is unmounted while the ICE servers are requested', async () => {
        const { wrapper } = mountStreamer(WebrtcCameraStreamer)
        await flush()

        wrapper.unmount()
        requests[0].resolve(response(200, ice))
        await flush()

        expect(FakePeerConnection.open()).toHaveLength(0)
        expect(requests).toHaveLength(1)
    })

    it('does not restart after it was unmounted while a request was failing', async () => {
        const { wrapper } = mountStreamer(WebrtcCameraStreamer)
        await flush()

        wrapper.unmount()
        requests[0].resolve(response(404))
        await flush()
        await vi.advanceTimersByTimeAsync(10_000)

        expect(requests).toHaveLength(1)
    })

    it('still restarts after it was expanded again while a restart was pending', async () => {
        const { wrapper, expanded } = mountStreamer(WebrtcCameraStreamer, { page: 'dashboard' })
        await flush()
        requests[0].resolve(response(404))
        await flush()

        // collapsed and expanded again before the pending restart ran
        expanded.value = false
        await flush()
        expanded.value = true
        await flush()
        expect(requests).toHaveLength(2)

        requests[1].resolve(response(404))
        await flush()
        await vi.advanceTimersByTimeAsync(1_000)

        expect(requests).toHaveLength(3)
        wrapper.unmount()
    })
})

describe('WebrtcGo2rtc', () => {
    // the Farm page passes no page, the settings preview passes "settings": neither follows the dashboard webcam panel
    it.each([
        ['no page', { page: undefined }],
        ['a page other than the dashboard', { page: 'settings' }],
    ])('streams with %s while the dashboard webcam panel is collapsed', async (_name, props) => {
        const { wrapper, expanded } = mountStreamer(WebrtcGo2rtc, props)
        expanded.value = false
        await flush()
        await vi.advanceTimersByTimeAsync(10_000)

        expect(FakeWebSocket.open()).toHaveLength(1)
        expect(FakePeerConnection.open()).toHaveLength(1)
        wrapper.unmount()
    })

    it('opens one websocket and one peer connection when it is mounted', async () => {
        const { wrapper } = mountStreamer(WebrtcGo2rtc)
        await flush()
        await vi.advanceTimersByTimeAsync(10_000)

        expect(FakeWebSocket.open()).toHaveLength(1)
        expect(FakePeerConnection.open()).toHaveLength(1)

        wrapper.unmount()
        expect(FakeWebSocket.open()).toHaveLength(0)
        expect(FakePeerConnection.open()).toHaveLength(0)
    })

    it('does not reconnect after it was unmounted', async () => {
        const { wrapper } = mountStreamer(WebrtcGo2rtc)
        await flush()

        wrapper.unmount()
        await vi.advanceTimersByTimeAsync(10_000)

        expect(FakeWebSocket.instances.length).toBeLessThanOrEqual(1)
        expect(FakeWebSocket.open()).toHaveLength(0)
        expect(FakePeerConnection.open()).toHaveLength(0)
        // no restart timer keeps running
        expect(vi.getTimerCount()).toBe(0)
    })

    it('does not reconnect after it was collapsed', async () => {
        const { wrapper, expanded } = mountStreamer(WebrtcGo2rtc, { page: 'dashboard' })
        await flush()
        const created = FakeWebSocket.instances.length

        expanded.value = false
        await flush()
        await vi.advanceTimersByTimeAsync(10_000)

        expect(FakeWebSocket.instances).toHaveLength(created)
        expect(FakeWebSocket.open()).toHaveLength(0)
        wrapper.unmount()
    })
})

describe('JMuxerStream', () => {
    const props = { camSettings: { stream_url: 'ws://cam.test/stream', rotation: 0 } }

    it('closes the websocket when it is unmounted', async () => {
        const { wrapper } = mountStreamer(JMuxerStream, props)
        await flush()
        expect(FakeWebSocket.open()).toHaveLength(1)

        wrapper.unmount()

        expect(FakeWebSocket.open()).toHaveLength(0)
        expect(jmuxers.every((jmuxer) => jmuxer.destroyed)).toBe(true)
    })

    it('closes the old websocket when the settings change, and does not feed its frames', async () => {
        const { wrapper } = mountStreamer(JMuxerStream, props)
        await flush()
        const first = FakeWebSocket.instances[0]

        await wrapper.setProps({ camSettings: { stream_url: 'ws://cam.test/stream', rotation: 90 } })
        await flush()

        expect(FakeWebSocket.instances).toHaveLength(2)
        expect(FakeWebSocket.open()).toEqual([FakeWebSocket.instances[1]])

        first.message(new ArrayBuffer(4))
        expect(jmuxers[1].feed).not.toHaveBeenCalled()
        FakeWebSocket.instances[1].message(new ArrayBuffer(4))
        expect(jmuxers[1].feed).toHaveBeenCalledTimes(1)

        wrapper.unmount()
    })
})

describe('JanusStreamer', () => {
    const props = { camSettings: { stream_url: 'http://cam.test/janus/1', rotation: 0 } }

    const open = () => janus.sessions.filter((session) => !session.destroyed)
    const startPending = async () => {
        janus.inits.splice(0).forEach((resolve) => resolve())
        await flush()
    }

    // a url change waits for the old session to be destroyed; a second change in that time must not leave a session behind
    it('keeps one session when the url changes twice while the old session is destroyed', async () => {
        const { wrapper } = mountStreamer(JanusStreamer, props)
        await flush()
        await startPending()
        expect(open()).toHaveLength(1)

        await wrapper.setProps({ camSettings: { stream_url: 'http://cam.test/janus/2', rotation: 0 } })
        await wrapper.setProps({ camSettings: { stream_url: 'http://cam.test/janus/3', rotation: 0 } })
        for (let i = 0; i < 5; i++) {
            await startPending()
            await vi.advanceTimersByTimeAsync(100)
        }

        expect(open()).toHaveLength(1)
        wrapper.unmount()
        expect(open()).toHaveLength(0)
    })

    it('does not restart when the settings are replaced with the same url', async () => {
        const { wrapper } = mountStreamer(JanusStreamer, props)
        await flush()
        await startPending()

        await wrapper.setProps({ camSettings: { stream_url: 'http://cam.test/janus/1', rotation: 90 } })
        await vi.advanceTimersByTimeAsync(100)
        await startPending()

        expect(janus.sessions).toHaveLength(1)
        expect(open()).toHaveLength(1)
        wrapper.unmount()
    })

    it('destroys its session when it is unmounted', async () => {
        const { wrapper } = mountStreamer(JanusStreamer, props)
        await flush()
        janus.inits[0]()
        await flush()
        expect(janus.sessions).toHaveLength(1)

        wrapper.unmount()

        expect(janus.sessions[0].destroyed).toBe(true)
    })

    it('destroys a session that was created after it was unmounted', async () => {
        const { wrapper } = mountStreamer(JanusStreamer, props)
        await flush()

        wrapper.unmount()
        janus.inits[0]()
        await flush()

        expect(janus.sessions.filter((session) => !session.destroyed)).toHaveLength(0)
    })

    it('keeps one session when the url changes while it is connecting', async () => {
        const { wrapper } = mountStreamer(JanusStreamer, props)
        await flush()

        await wrapper.setProps({ camSettings: { stream_url: 'http://cam.test/janus/2', rotation: 0 } })
        await flush()
        janus.inits.forEach((resolve) => resolve())
        await flush()

        expect(janus.sessions.filter((session) => !session.destroyed)).toHaveLength(1)
        wrapper.unmount()
        expect(janus.sessions.filter((session) => !session.destroyed)).toHaveLength(0)
    })
})
