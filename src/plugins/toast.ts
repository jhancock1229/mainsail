import { useToast } from 'vue-toast-notification'

/**
 * Toasts for code outside components (store actions, plugins). Replaces the static `Vue.$toast`,
 * which does not exist on Vue 3. `useToast()` mounts its own container, so it needs no app instance.
 * B0 finding: this seam is missing from A4 (21 `Vue.$toast` uses in 7 files).
 */
export const toast = useToast({ duration: 3000 })
