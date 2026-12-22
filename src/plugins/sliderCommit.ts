/**
 * Commits a v-slider value once per user change. Vuetify emits `end` only for pointer drags, so bind all three events:
 *
 *     <v-slider v-model="value" @update:model-value="commit.update" @start="commit.start" @end="commit.end" />
 *
 * A keyboard change is committed after `idleMs`. A click on the track emits `update:modelValue` before `start` in the
 * same event handler, so `start` must take over the pending commit: even a 0 ms commit needs a timer.
 */
export class SliderCommit {
    private dragging = false
    private startValue: number | null = null
    private changedBeforeStart = false
    private timer: ReturnType<typeof setTimeout> | null = null

    constructor(
        private readonly commitValue: (value: number) => void,
        private readonly idleMs = 0
    ) {}

    readonly update = (value: number): void => {
        if (this.dragging) return

        this.cancel()
        this.timer = setTimeout(() => {
            this.timer = null
            this.commitValue(value)
        }, this.idleMs)
    }

    readonly start = (value: number): void => {
        this.changedBeforeStart = this.timer !== null
        this.cancel()
        this.dragging = true
        this.startValue = value
    }

    readonly end = (value: number): void => {
        this.cancel()
        const changed = this.changedBeforeStart || this.startValue === null || value !== this.startValue
        this.dragging = false
        this.startValue = null
        this.changedBeforeStart = false
        if (changed) this.commitValue(value)
    }

    /** call it from beforeUnmount */
    cancel(): void {
        if (this.timer === null) return

        clearTimeout(this.timer)
        this.timer = null
    }
}
