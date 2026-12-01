import '@/polyfills' // must stay the first import: installs APIs missing on the Safari 13 browser floor
import 'regenerator-runtime' // async polyfill used by the gcodeviewer
import { createApp } from 'vue'
import App from '@/App.vue'
import vuetify from '@/plugins/vuetify'
import { installVuetify2Shims } from '@/plugins/vuetify2Shims'
import i18n, { setAndLoadLocale } from '@/plugins/i18n'
import store from '@/store'
import router from '@/plugins/router'
import { WebSocketPlugin } from '@/plugins/webSocketClient'
import { getSocket } from '@/plugins/socket'
import { installKioskGuards } from '@/plugins/kioskGuard'
import LoadImage from '@/components/ui/LoadImage.vue'
// vue-toast-notification: the default import of this UMD package resolves to the whole exports object
// under Vite, so app.use() would silently install nothing. Use the named export.
import { ToastPlugin } from 'vue-toast-notification'
import 'vue-toast-notification/dist/theme-sugar.css'
//overlayscrollbars
import OverlayScrollbars from '@/components/ui/OverlayScrollbars.vue'
import 'overlayscrollbars/styles/overlayscrollbars.css'
// Directives
import { Longpress } from '@/directives/longpress'
import { ResponsiveClass } from '@/directives/responsive-class'
import { ObserveVisibility } from '@/directives/observeVisibility'

// Echarts
import ECharts from 'vue-echarts'
import { use } from 'echarts/core'

// import ECharts modules manually to reduce bundle size
import { SVGRenderer } from 'echarts/renderers'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import { DatasetComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'

import { defaultMode } from './store/variables'
import { startPrintTimelineRecording } from '@/plugins/printTimeline'

const app = createApp(App)

app.use(vuetify).use(router).use(store).use(i18n).use(ToastPlugin, { duration: 3000 })
installVuetify2Shims(app)

app.directive('longpress', Longpress)
app.directive('responsive-class', ResponsiveClass)
app.directive('observe-visibility', ObserveVisibility)

app.component('LoadImage', LoadImage)
app.component('OverlayScrollbars', OverlayScrollbars)

use([SVGRenderer, LineChart, BarChart, LegendComponent, PieChart, DatasetComponent, GridComponent, TooltipComponent])
app.component('EChart', ECharts)

startPrintTimelineRecording(store)

const initLoad = async () => {
    try {
        // get base url. by default, it is '/'
        const base = import.meta.env.BASE_URL ?? '/'

        //load config.json
        const res = await fetch(`${base}config.json`)
        const file = (await res.json()) as Record<string, unknown>

        window.console.debug('Loaded config.json')

        await store.dispatch('importConfigJson', file)
        const locale = (file.defaultLocale ?? 'en') as string
        await setAndLoadLocale(locale)

        // Handle mode outside store init and before vue mount for consistency in dialog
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
    const root = app.mount('#app')
    // Vue 2 exposed the root instance as `#app.__vue__`; the demo specs (and browser devtools snippets) read
    // `$store` through it. Keep that hook, so the specs do not depend on the Vue version.
    ;(document.getElementById('app') as HTMLElement & { __vue__?: unknown }).__vue__ = root
})
