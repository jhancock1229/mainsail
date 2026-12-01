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
