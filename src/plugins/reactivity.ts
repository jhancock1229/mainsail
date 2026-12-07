import { toRaw } from 'vue'

/**
 * Seams for the former `Vue.set` / `Vue.delete`. Vue 3 reactivity is Proxy based and tracks new keys and
 * deletes, so these are a plain assignment and `delete`. The call sites stay unchanged.
 */
export function set<T>(obj: T[], index: number, value: T): T
export function set<T>(obj: object, key: string | number, value: T): T
export function set(obj: object, key: string | number, value: unknown): unknown {
    ;(obj as Record<string | number, unknown>)[key] = value
    return value
}

/**
 * Deletes a property, or removes an array element by index.
 */
export function del<T>(obj: T[], index: number): void
export function del(obj: object, key: string | number): void
export function del(obj: object, key: string | number): void {
    if (Array.isArray(obj) && typeof key === 'number') obj.splice(key, 1)
    else delete (obj as Record<string | number, unknown>)[key]
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype

// toRaw() only unwraps the outer proxy. A raw object can still hold proxies (a readonly value, or a proxy put into a
// shallowReactive or plain object), so every level is unwrapped.
const unwrapDeep = (value: unknown): unknown => {
    const raw = toRaw(value)
    if (Array.isArray(raw)) return raw.map(unwrapDeep)
    if (isPlainObject(raw)) return Object.fromEntries(Object.entries(raw).map(([key, item]) => [key, unwrapDeep(item)]))

    return raw
}

/**
 * A deep copy of reactive state (store state, props, data). structuredClone() throws a DataCloneError on a Vue 3
 * proxy, so the proxies are unwrapped first.
 */
export function cloneState<T>(value: T): T {
    return structuredClone(unwrapDeep(value)) as T
}
