<template>
    <v-container>
        <v-card data-test="about">
            <v-card-title>{{ $t('Panels.StatusPanel.Headline') }}</v-card-title>
            <v-card-text>lazy route, params={{ JSON.stringify($route.params) }}</v-card-text>
        </v-card>
    </v-container>
</template>

<script lang="ts">
import { Component, Vue, toNative } from 'vue-facing-decorator'

@Component
class SpikeAbout extends Vue {}
export default toNative(SpikeAbout)
</script>
