import type { RouteRecordRaw } from 'vue-router'
import SpikePage from '@/spike/SpikePage.vue'

const routes: RouteRecordRaw[] = [
    { name: 'dashboard', path: '/', component: SpikePage },
    // lazy route, as Mainsail's routes/index.ts does for heavy pages
    { name: 'about', path: '/about', component: () => import('@/spike/SpikeAbout.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' },
]

export default routes
