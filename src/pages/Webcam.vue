<style scoped></style>

<template>
    <div>
        <v-row>
            <v-col class="col-12">
                <webcam-panel current-page="page" />
            </v-col>
        </v-row>
    </div>
</template>
<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import WebcamPanel from '@/components/panels/WebcamPanel.vue'
@Component({
    components: { WebcamPanel },
})
class PageWebcam extends mixins(BaseMixin) {}
export default toNative(PageWebcam)
</script>
