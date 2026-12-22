import type { App, Plugin } from 'vue'
import { useToast, type ToastPluginApi, type ToastProps, type ToastPropsWithMessage } from 'vue-toast-notification'
import { escapeHtml, sanitizeHtml } from '@/plugins/sanitizeHtml'

type ToastMethod = 'success' | 'error' | 'info' | 'warning'
type ToastType = ToastMethod | 'default'

/**
 * vue-toast-notification renders messages with innerHTML, and they carry file names and server strings. Plain strings
 * are escaped; `open({ message })` is sanitised HTML, and its caller still escapes the server strings in it.
 */
/** escaped, with its line breaks kept */
const textMessage = (message: unknown): string => escapeHtml(String(message ?? '')).replace(/\r\n|\r|\n/g, '<br>')

export function createSafeToast(globalProps: Partial<ToastProps> = {}): ToastPluginApi {
    const api = useToast(globalProps)
    const text =
        (type: ToastType) =>
        (message: string, options: ToastProps = {}) =>
            api.open({ ...options, type, message: textMessage(message) })

    return {
        open(options: string | ToastPropsWithMessage) {
            if (typeof options === 'string') return api.open({ message: textMessage(options) })

            return api.open({ ...options, message: sanitizeHtml(options.message) })
        },
        success: text('success'),
        error: text('error'),
        info: text('info'),
        warning: text('warning'),
        default: text('default'),
        clear: () => api.clear(),
    }
}

/** installs the escaping wrapper as `$toast` */
export const SafeToastPlugin: Plugin<[Partial<ToastProps>?]> = {
    install(app: App, globalProps: Partial<ToastProps> = {}) {
        const api = createSafeToast(globalProps)
        // $toast is declared readonly for components
        Object.assign(app.config.globalProperties, { $toast: api })
        app.provide('$toast', api)
    },
}

let api: ToastPluginApi | null = null

/** Toasts for code outside components. Created on first use, because `useToast()` mounts its own container. */
function get(): ToastPluginApi {
    if (!api) api = createSafeToast({ duration: 3000 })
    return api
}

export const toast: Pick<ToastPluginApi, ToastMethod> = {
    success: (message, options) => get().success(message, options),
    error: (message, options) => get().error(message, options),
    info: (message, options) => get().info(message, options),
    warning: (message, options) => get().warning(message, options),
}
