// B0 SPIKE ENTRY (throwaway, never merged). Boots a thin Vue 3 slice of Mainsail: the real store,
// the real websocket plugin, i18n, Vuetify 3, a two-route router and a few real components.
import 'regenerator-runtime' // async polyfill used by the gcodeviewer
import ResizeObserverPolyfill from 'resize-observer-polyfill'
import { createApp } from 'vue'
import SpikeApp from '@/spike/SpikeApp.vue'
import vuetify from '@/plugins/vuetify'
import { installVuetify2Shims } from '@/plugins/vuetify2Shims'
import { registerVuetifyFootprint } from '@/spike/vuetifyFootprint'
import i18n, { setAndLoadLocale } from '@/plugins/i18n'
import store from '@/store'
import router from '@/plugins/router'
import { WebSocketPlugin } from '@/plugins/webSocketClient'
import { getSocket } from '@/plugins/socket'
import { installKioskGuards } from '@/plugins/kioskGuard'
import { ObserveVisibility } from '@/directives/observeVisibility'
import LoadImage from '@/components/ui/LoadImage.vue'
// B0: the default import of this UMD package resolves to the whole exports object under Vite 8, so
// app.use() silently installs nothing. Use the named export.
import { ToastPlugin } from 'vue-toast-notification'
import 'vue-toast-notification/dist/theme-sugar.css'
import OverlayScrollbars from '@/components/ui/OverlayScrollbars.vue'
import 'overlayscrollbars/styles/overlayscrollbars.css'
import { defaultMode } from './store/variables'

// A9 (not merged yet): install the ResizeObserver polyfill on window; the bare import was a no-op
if (!('ResizeObserver' in window)) {
    ;(window as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverPolyfill
}

const app = createApp(SpikeApp)

app.use(vuetify).use(router).use(store).use(i18n).use(ToastPlugin, { duration: 3000 })
installVuetify2Shims(app)
// bundle-size probe: keeps every Vuetify 3 component Mainsail will use in the build (registered only with ?footprint)
if (location.search.includes('footprint')) registerVuetifyFootprint(app)
app.directive('observe-visibility', ObserveVisibility)
app.component('LoadImage', LoadImage)
app.component('OverlayScrollbars', OverlayScrollbars)

const initLoad = async () => {
    try {
        const base = import.meta.env.BASE_URL ?? '/'
        const res = await fetch(`${base}config.json`)
        const file = (await res.json()) as Record<string, unknown>

        await store.dispatch('importConfigJson', file)
        const locale = (file.defaultLocale ?? 'en') as string
        await setAndLoadLocale(locale)

        const mode = file.defaultMode ?? defaultMode
        vuetify.theme.change(mode !== 'light' ? 'dark' : 'light')
    } catch (e) {
        window.console.error('Failed to load config.json')
        window.console.error(e)
        await setAndLoadLocale('en')
    }

    const url = store.getters['socket/getWebsocketUrl']
    app.use(WebSocketPlugin, { url, store })
    installKioskGuards(store, getSocket())
    if (store?.state?.instancesDB === 'moonraker') getSocket().connect()
}

initLoad().then(() => {
    app.mount('#app')
    ;(window as unknown as { __spike: unknown }).__spike = { app, store, router, i18n, vuetify }
})
