import type { App, Plugin } from 'vue'
import { useToast, type ToastPluginApi, type ToastProps, type ToastPropsWithMessage } from 'vue-toast-notification'
import { escapeHtml, sanitizeHtml } from '@/plugins/sanitizeHtml'

type ToastMethod = 'success' | 'error' | 'info' | 'warning'
type ToastType = ToastMethod | 'default'

/**
 * vue-toast-notification renders the message with innerHTML. Messages carry file names, Moonraker errors and other
 * server strings, so every toast goes through this wrapper:
 * - `success/error/info/warning/default(text)` and `open(text)` show the text as plain text (escaped, with its line
 *   breaks kept),
 * - `open({ message })` is for a message that is meant to be HTML: it is sanitised with `sanitizeHtml`, so the
 *   caller still escapes the server strings it puts into it.
 */
/** a plain text message as toast HTML: escaped, with its line breaks kept */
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

/** Installs the escaping wrapper as `$toast`, in place of vue-toast-notification's own `ToastPlugin`. */
export const SafeToastPlugin: Plugin<[Partial<ToastProps>?]> = {
    install(app: App, globalProps: Partial<ToastProps> = {}) {
        const api = createSafeToast(globalProps)
        // $toast is declared readonly for components; this is where it is set
        Object.assign(app.config.globalProperties, { $toast: api })
        app.provide('$toast', api)
    },
}

let api: ToastPluginApi | null = null

/**
 * Toasts for code outside components (store actions, plugins), in place of the static `Vue.$toast` of Vue 2.
 * `useToast()` mounts its own container and needs no app instance. It is created on first use, so importing
 * this module has no side effect.
 */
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
