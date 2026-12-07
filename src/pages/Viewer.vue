<template>
    <viewer></viewer>
</template>

<script lang="ts">
import Viewer from '@/components/gcodeviewer/Viewer.vue'
import BaseMixin from '@/components/mixins/base'
import { Component, mixins, toNative } from 'vue-facing-decorator'

@Component({
    components: { Viewer },
})
class PageGCodeViewer extends mixins(BaseMixin) {}
export default toNative(PageGCodeViewer)
</script>
