type DebounceOptions = number | { time: number }

/**
 * Method decorator: delays the call by `time` ms and drops earlier pending calls.
 * The timer is kept per instance (WeakMap), so two component instances never cancel each other.
 */
export function Debounce(options: DebounceOptions) {
    const time = typeof options === 'number' ? options : options.time

    return function (_target: object, key: string | symbol, descriptor: PropertyDescriptor) {
        const originalFn = descriptor.value
        if (typeof originalFn !== 'function') {
            throw new Error(`@Debounce can only decorate a method (${String(key)})`)
        }

        const timers = new WeakMap<object, ReturnType<typeof setTimeout>>()

        descriptor.value = function (this: object, ...args: unknown[]) {
            const pending = timers.get(this)
            if (pending !== undefined) clearTimeout(pending)

            timers.set(
                this,
                setTimeout(() => {
                    timers.delete(this)
                    originalFn.apply(this, args)
                }, time)
            )
        }

        return descriptor
    }
}
