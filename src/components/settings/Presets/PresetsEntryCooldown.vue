<template>
    <settings-row :title="$t('Settings.PresetsTab.Cooldown')">
        <v-btn size="small" variant="outlined" class="ml-3" @click="editCooldown">
            <v-icon start size="small">{{ mdiPencil }}</v-icon>
            {{ $t('Settings.Edit') }}
        </v-btn>
    </settings-row>
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import SettingsRow from '@/components/settings/SettingsRow.vue'
import { mdiPencil } from '@mdi/js'

@Component({
    emits: ['edit'],
    components: { SettingsRow },
})
class PresetsEntryCooldown extends mixins(BaseMixin) {
    mdiPencil = mdiPencil

    editCooldown() {
        this.$emit('edit')
    }
}
export default toNative(PresetsEntryCooldown)
</script>
