import Vue from 'vue'

/**
 * Sets a property and keeps it reactive, also when the key is new (`Vue.set` on Vue 2).
 */
export function set<T>(obj: T[], index: number, value: T): T
export function set<T>(obj: object, key: string | number, value: T): T
export function set(obj: object, key: string | number, value: unknown): unknown {
    return Vue.set(obj as Record<string, unknown>, key as string, value)
}

/**
 * Deletes a property and notifies watchers (`Vue.delete` on Vue 2).
 */
export function del<T>(obj: T[], index: number): void
export function del(obj: object, key: string | number): void
export function del(obj: object, key: string | number): void {
    Vue.delete(obj as Record<string, unknown>, key as string)
}
