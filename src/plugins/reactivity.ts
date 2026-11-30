/**
 * Vue 3 bodies of the A4 seams: Proxy-based reactivity tracks new keys and deletes, so `set`/`del`
 * are a plain assignment and `delete`. Call sites stay unchanged.
 */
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
