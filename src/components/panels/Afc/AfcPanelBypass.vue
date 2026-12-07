<template>
    <v-alert v-if="bypassState" type="warning" class="mt-3" density="compact" variant="tonal">
        {{ $t('Panels.AfcPanel.BypassActive') }}
    </v-alert>
</template>
<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import AfcMixin from '@/components/mixins/afc'

@Component
class AfcPanelBypass extends mixins(BaseMixin, AfcMixin) {
    get bypassState() {
        return this.afc.bypass_state ?? false
    }
}
export default toNative(AfcPanelBypass)
</script>
