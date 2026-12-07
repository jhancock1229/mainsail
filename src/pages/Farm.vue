<style></style>

<template>
    <v-row>
        <v-col v-for="(printer, key) in printers" :key="key" cols="12" sm="6" md="4" class="pb-0">
            <farm-printer-panel :printer="printer"></farm-printer-panel>
        </v-col>
    </v-row>
</template>
<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import FarmPrinterPanel from '@/components/panels/FarmPrinterPanel.vue'
@Component({
    components: { FarmPrinterPanel },
})
class PageFarm extends mixins(BaseMixin) {
    get printers() {
        return this.$store.getters['farm/getPrinters']
    }
}
export default toNative(PageFarm)
</script>
