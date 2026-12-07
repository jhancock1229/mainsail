import { useToast, type ToastPluginApi } from 'vue-toast-notification'

type ToastMethod = 'success' | 'error' | 'info' | 'warning'

let api: ToastPluginApi | null = null

/**
 * Toasts for code outside components (store actions, plugins), in place of the static `Vue.$toast` of Vue 2.
 * `useToast()` mounts its own container and needs no app instance. It is created on first use, so importing
 * this module has no side effect.
 */
function get(): ToastPluginApi {
    if (!api) api = useToast({ duration: 3000 })
    return api
}

export const toast: Pick<ToastPluginApi, ToastMethod> = {
    success: (message, options) => get().success(message, options),
    error: (message, options) => get().error(message, options),
    info: (message, options) => get().info(message, options),
    warning: (message, options) => get().warning(message, options),
}
