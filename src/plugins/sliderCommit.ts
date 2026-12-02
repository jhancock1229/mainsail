/**
 * Commits a v-slider value once per user change, like Vuetify 2's `change` event did.
 *
 * Vuetify 3 emits `end` only when a pointer drag ends, so arrow keys, Home/End and Page Up/Down change the value
 * (`update:modelValue`) without an `end`. Bind all three events:
 *
 *     <v-slider v-model="value" @update:model-value="commit.update" @start="commit.start" @end="commit.end" />
 *
 * - while the pointer is down, the steps of the drag are ignored and the value is committed once on `end`
 *   (only when it differs from the value at `start`)
 * - a keyboard change is committed on its own, after `idleMs` (default 0: each key press, as Vuetify 2 did; the
 *   callers debounce the command they send)
 *
 * A click on the track emits `update:modelValue` (with the new value) before `start`, in the same event handler, so
 * `start` takes over the pending commit and `end` then commits even though the value did not change during the drag.
 * That is why even a 0 ms commit goes through a timer.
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

    /** drops a pending keyboard commit; call it from beforeUnmount */
    cancel(): void {
        if (this.timer === null) return

        clearTimeout(this.timer)
        this.timer = null
    }
}
