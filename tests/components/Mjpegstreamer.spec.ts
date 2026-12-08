// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Mjpegstreamer from '@/components/webcams/streamers/Mjpegstreamer.vue'
import { componentOptions } from '../setup/mount'

type Self = Record<string, unknown>
type Method = (this: Self, ...args: unknown[]) => unknown

const methods = componentOptions<Record<string, Method>>(Mjpegstreamer).methods

// The streamer's methods, run against a stand-in for `this` with a started stream and a stand-in worker.
const streamer = () => {
    const self: Self = {
        streamState: false,
        status: 'connecting',
        statusMessage: '',
        frames: 0,
        timerFPS: null,
        timerRestart: null,
        aspectRatio: null,
        canvas: {},
        worker: { postMessage: vi.fn() },
        url: 'http://cam.test/stream',
        browserSupported: true,
        $t: (key: string) => key,
        log: () => undefined,
    }
    for (const name of [
        'startStream',
        'stopStream',
        'restartStream',
        'clearTimeouts',
        'resetRestartTimer',
        'setupWorker',
        'onWorkerMessage',
    ]) {
        self[name] = (...args: unknown[]) => methods[name].call(self, ...args)
    }

    return self as Self & Record<string, (...args: unknown[]) => unknown>
}

describe('Mjpegstreamer', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    // A frame arms the 10 s watchdog; an error then arms the 5 s restart. Collapsing the panel stops the stream: no timer
    // may start it again.
    it('does not restart a stream that was stopped after an error', () => {
        const self = streamer()
        self.startStream()
        self.onWorkerMessage({ data: { type: 'frame' } })
        self.onWorkerMessage({ data: { type: 'error', message: 'lost' } })

        self.stopStream()
        const starts = vi.fn()
        self.startStream = starts
        vi.advanceTimersByTime(20_000)

        expect(starts).not.toHaveBeenCalled()
        expect(vi.getTimerCount()).toBe(0)
    })

    it('restarts once after an error', () => {
        const self = streamer()
        self.startStream()
        self.onWorkerMessage({ data: { type: 'frame' } })
        self.onWorkerMessage({ data: { type: 'error', message: 'lost' } })

        const restarts = vi.fn()
        self.restartStream = restarts
        vi.advanceTimersByTime(20_000)

        expect(restarts).toHaveBeenCalledTimes(1)
    })
})
