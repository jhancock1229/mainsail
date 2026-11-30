import Vue from 'vue'
import type { ToastApi } from 'vue-toast-notification'

type ToastMethod = 'success' | 'error' | 'info' | 'warning'

/**
 * Toasts for code outside components (store actions, plugins), in place of the static `Vue.$toast`,
 * which Vue 3 does not have. On Vue 2 each call forwards to the `Vue.$toast` that the plugin installs in
 * main.ts. It is looked up at call time, because this module can be imported before the plugin is installed.
 * In B1 the body becomes `useToast()` and the call sites stay as they are.
 */
export const toast: Pick<ToastApi, ToastMethod> = {
    success: (message, options) => Vue.$toast.success(message, options),
    error: (message, options) => Vue.$toast.error(message, options),
    info: (message, options) => Vue.$toast.info(message, options),
    warning: (message, options) => Vue.$toast.warning(message, options),
}
