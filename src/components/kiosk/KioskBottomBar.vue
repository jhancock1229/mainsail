<template>
    <v-bottom-navigation grow :height="barHeight" class="kiosk-bottom-bar">
        <v-btn
            v-for="page in kioskBottomPages"
            :key="page.name"
            :to="page.path"
            selected-class=""
            :active="false"
            class="kiosk-bottom-bar__item"
            :class="{ 'kiosk-bottom-bar__item--current': page.name === $route.name }"
            :aria-current="page.name === $route.name ? 'page' : null"
            :data-page="page.name">
            <v-icon>{{ page.icon }}</v-icon>
            <span class="kiosk-bottom-bar__label">{{ page.title }}</span>
        </v-btn>
        <v-btn class="kiosk-bottom-bar__more" :active="false" @click="$emit('more')">
            <v-icon>{{ mdiDotsHorizontal }}</v-icon>
            <span class="kiosk-bottom-bar__label">{{ $t('Kiosk.More') }}</span>
        </v-btn>
    </v-bottom-navigation>
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import { mdiDotsHorizontal } from '@mdi/js'
import KioskNavigationMixin from '@/components/mixins/kioskNavigation'
import { kioskSession } from '@/plugins/kioskSession'

const BAR_HEIGHT = 64
const BAR_HEIGHT_LOW_SCREEN = 56
const LOW_SCREEN_HEIGHT = 520

@Component({ emits: ['more'] })
class KioskBottomBar extends mixins(KioskNavigationMixin) {
    mdiDotsHorizontal = mdiDotsHorizontal

    get barHeight(): number {
        return kioskSession.height <= LOW_SCREEN_HEIGHT ? BAR_HEIGHT_LOW_SCREEN : BAR_HEIGHT
    }
}
export default toNative(KioskBottomBar)
</script>

<style scoped>
.kiosk-bottom-bar {
    padding-bottom: env(safe-area-inset-bottom);
    box-sizing: content-box;
}

/* only the bar grows by the safe area: Vuetify 3's reset makes every element inherit box-sizing, and content-box
   buttons with a side padding overflowed the bar by that padding */
.kiosk-bottom-bar :deep(.v-bottom-navigation__content) {
    box-sizing: border-box;
}

.kiosk-bottom-bar :deep(.v-btn) {
    height: 100% !important;
    min-width: 0 !important;
    max-width: none !important;
    padding: 0 4px;
}

.kiosk-bottom-bar__label {
    font-size: 0.75rem;
    letter-spacing: normal;
    text-transform: none;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.kiosk-bottom-bar :deep(.v-btn.kiosk-bottom-bar__item--current) {
    color: var(--color-primary) !important;
}

.kiosk-bottom-bar :deep(.v-btn.kiosk-bottom-bar__item--current > .v-btn__overlay) {
    opacity: 0.08;
}
</style>
