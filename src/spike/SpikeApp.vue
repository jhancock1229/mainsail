<template>
    <v-app>
        <v-app-bar density="compact" color="primary" flat>
            <v-app-bar-nav-icon data-test="nav" @click="drawer = !drawer" />
            <v-app-bar-title>Mainsail Vue 3 spike</v-app-bar-title>
            <span data-test="route" class="mr-4">route={{ $route.name }}</span>
        </v-app-bar>
        <v-navigation-drawer v-model="drawer" :rail="isMobile">
            <v-list density="compact" nav>
                <v-list-item
                    v-for="r in links"
                    :key="r.name"
                    :to="r.path"
                    :prepend-icon="r.icon"
                    :title="r.title"
                    :data-test="'link-' + r.name" />
            </v-list>
        </v-navigation-drawer>
        <v-main>
            <router-view />
        </v-main>
    </v-app>
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import { mdiInformation, mdiMonitorDashboard } from '@mdi/js'
import BaseMixin from '@/components/mixins/base'

@Component
class SpikeApp extends mixins(BaseMixin) {
    drawer = true

    links = [
        { name: 'dashboard', path: '/', title: 'Dashboard', icon: mdiMonitorDashboard },
        { name: 'about', path: '/about', title: 'About', icon: mdiInformation },
    ]
}
export default toNative(SpikeApp)
</script>
