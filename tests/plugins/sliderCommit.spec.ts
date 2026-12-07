import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SliderCommit } from '@/plugins/sliderCommit'

describe('SliderCommit', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    const setup = () => {
        const commit = vi.fn()
        return { commit, slider: new SliderCommit(commit, 250) }
    }

    // Vuetify 3 emits no `end` for the keyboard, so arrow keys only send update:modelValue
    it('commits each key press by default, like the change event of Vuetify 2', () => {
        const commit = vi.fn()
        const slider = new SliderCommit(commit)

        slider.update(101)
        vi.advanceTimersByTime(0)
        slider.update(102)
        vi.advanceTimersByTime(0)

        expect(commit.mock.calls).toEqual([[101], [102]])
    })

    it('commits keyboard changes once, after the keys are idle for idleMs', () => {
        const { commit, slider } = setup()

        slider.update(101)
        vi.advanceTimersByTime(100)
        slider.update(102)
        vi.advanceTimersByTime(249)
        expect(commit).not.toHaveBeenCalled()

        vi.advanceTimersByTime(1)
        expect(commit.mock.calls).toEqual([[102]])
    })

    it('commits a drag once, at the end, and ignores the steps in between', () => {
        const { commit, slider } = setup()

        slider.start(100)
        slider.update(110)
        slider.update(120)
        slider.end(120)
        vi.advanceTimersByTime(1000)

        expect(commit.mock.calls).toEqual([[120]])
    })

    it('does not commit a click on the thumb that does not move it', () => {
        const { commit, slider } = setup()

        slider.start(100)
        slider.end(100)
        vi.advanceTimersByTime(1000)

        expect(commit).not.toHaveBeenCalled()
    })

    // a click on the track moves the thumb (update:modelValue) before Vuetify emits `start` with the new value
    it('commits a click on the track once', () => {
        const commit = vi.fn()
        const slider = new SliderCommit(commit)

        slider.update(140)
        slider.start(140)
        slider.end(140)
        vi.advanceTimersByTime(1000)

        expect(commit.mock.calls).toEqual([[140]])
    })

    it('drops a pending commit when cancelled', () => {
        const { commit, slider } = setup()

        slider.update(90)
        slider.cancel()
        vi.advanceTimersByTime(1000)

        expect(commit).not.toHaveBeenCalled()
    })
})
