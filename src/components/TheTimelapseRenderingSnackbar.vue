<template>
    <div>
        <v-snackbar v-model="boolShowDialogRunning" :timeout="-1" :model-value="true" fixed location="bottom right">
            <div>{{ $t('Timelapse.TimelapseRendering') }}...</div>
            <v-progress-linear v-if="progress > 0" class="mt-2" :model-value="progress" indeterminate />
            <v-progress-linear v-if="progress === 0" class="mt-2" indeterminate />
        </v-snackbar>
        <v-snackbar v-model="boolShowDialogSuccess" :timeout="5000" :model-value="true" fixed location="bottom right">
            <div>
                {{ $t('Timelapse.TimelapseRenderingSuccessful') }}
                <br />
                <strong>{{ filename }}</strong>
            </div>
        </v-snackbar>
    </div>
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'

@Component({
    components: {},
})
class TheTimelapseRenderingSnackbar extends mixins(BaseMixin) {
    get boolShowDialogRunning() {
        return this.status === 'running'
    }

    get boolShowDialogSuccess() {
        return this.status === 'success'
    }

    set boolShowDialogSuccess(newVal) {
        if (!newVal) this.$store.dispatch('server/timelapse/resetSnackbar')
    }

    get status() {
        return this.$store.state.server.timelapse.rendering.status ?? ''
    }

    get progress() {
        return this.$store.state.server.timelapse.rendering.progress ?? ''
    }

    get filename() {
        return this.$store.state.server.timelapse.rendering.filename ?? ''
    }
}
export default toNative(TheTimelapseRenderingSnackbar)
</script>
