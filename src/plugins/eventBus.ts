// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler = (...args: any[]) => void

/**
 * A small typed event emitter. `$on`, `$off` and `$emit` stay as aliases of `on`, `off` and `emit`
 * until the consumers are renamed.
 */
export class Emitter {
    private handlers = new Map<string, Handler[]>()

    on(event: string | string[], handler: Handler): this {
        if (Array.isArray(event)) {
            event.forEach((name) => this.on(name, handler))
            return this
        }

        const list = this.handlers.get(event) ?? []
        list.push(handler)
        this.handlers.set(event, list)

        return this
    }

    off(event?: string | string[], handler?: Handler): this {
        if (event === undefined) {
            this.handlers.clear()
            return this
        }

        if (Array.isArray(event)) {
            event.forEach((name) => this.off(name, handler))
            return this
        }

        const list = this.handlers.get(event)
        if (!list) return this

        if (!handler) {
            this.handlers.delete(event)
            return this
        }

        const index = list.lastIndexOf(handler)
        if (index >= 0) list.splice(index, 1)

        return this
    }

    emit(event: string, ...args: unknown[]): this {
        const list = this.handlers.get(event)
        if (list) [...list].forEach((handler) => handler(...args))

        return this
    }

    $on = this.on.bind(this)
    $off = this.off.bind(this)
    $emit = this.emit.bind(this)
}

export const EventBus = new Emitter()

export const CLOSE_CONTEXT_MENU = 'close-context-menu'
