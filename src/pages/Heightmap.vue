<template>
    <div>
        <v-row>
            <template v-if="klipperReadyForGui">
                <v-col class="v-col-12 v-col-md-8 pb-0">
                    <heightmap-chart-panel />
                </v-col>
                <v-col class="v-col-12 v-col-md-4">
                    <heightmap-current-profile-panel />
                    <heightmap-profiles-panel />
                </v-col>
            </template>
            <template v-else>
                <v-col>
                    <v-alert
                        density="compact"
                        variant="tonal"
                        type="warning"
                        elevation="2"
                        class="mx-auto mt-6"
                        max-width="500"
                        :icon="mdiLockOutline">
                        {{ $t('Heightmap.ErrorKlipperNotReady') }}
                    </v-alert>
                </v-col>
            </template>
        </v-row>
    </div>
</template>
<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'

import Panel from '@/components/ui/Panel.vue'
import { mdiLockOutline } from '@mdi/js'

@Component({
    components: { Panel },
})
class PageHeightmap extends mixins(BaseMixin) {
    mdiLockOutline = mdiLockOutline
}
export default toNative(PageHeightmap)
</script>
