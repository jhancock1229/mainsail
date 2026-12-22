import { toRaw } from 'vue'

export function set<T>(obj: T[], index: number, value: T): T
export function set<T>(obj: object, key: string | number, value: T): T
export function set(obj: object, key: string | number, value: unknown): unknown {
    ;(obj as Record<string | number, unknown>)[key] = value
    return value
}

export function del<T>(obj: T[], index: number): void
export function del(obj: object, key: string | number): void
export function del(obj: object, key: string | number): void {
    if (Array.isArray(obj) && typeof key === 'number') obj.splice(key, 1)
    else delete (obj as Record<string | number, unknown>)[key]
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype

// toRaw() only unwraps the outer proxy, and a raw object can still hold proxies
const unwrapDeep = (value: unknown): unknown => {
    const raw = toRaw(value)
    if (Array.isArray(raw)) return raw.map(unwrapDeep)
    if (isPlainObject(raw)) return Object.fromEntries(Object.entries(raw).map(([key, item]) => [key, unwrapDeep(item)]))

    return raw
}

/** Deep copy of reactive state: structuredClone() throws a DataCloneError on a proxy. */
export function cloneState<T>(value: T): T {
    return structuredClone(unwrapDeep(value)) as T
}
