<template>
    <div>
        <div v-if="visibleTemperatureCardObjects.length || allCardsHidden" class="temperature-cards">
            <temperature-panel-card
                v-for="objectName in visibleTemperatureCardObjects"
                :key="objectName"
                :object-name="objectName"
                :is-responsive-mobile="false"
                :window-seconds="sparklineWindow" />
            <div v-if="allCardsHidden" class="temperature-cards__empty text-medium-emphasis">
                {{ $t('Panels.TemperaturePanel.Cards.AllHidden') }}
            </div>
        </div>
        <v-table v-if="nevermoreObjects.length" class="temperature-cards__table">
            <tbody>
                <temperature-panel-list-item-nevermore
                    v-for="objectName in nevermoreObjects"
                    :key="objectName"
                    :object-name="objectName"
                    :is-responsive-mobile="false" />
            </tbody>
        </v-table>
    </div>
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import TemperatureCardsMixin from '@/components/mixins/temperatureCards'
import { areAllTemperatureCardsHidden } from '@/plugins/temperatureCards'

@Component
class TemperaturePanelCards extends mixins(BaseMixin, TemperatureCardsMixin) {
    get allCardsHidden(): boolean {
        return areAllTemperatureCardsHidden(this.temperatureCardObjects, this.temperatureCardSettings.hidden)
    }

    get nevermoreObjects(): string[] {
        return Object.keys(this.$store.state.printer ?? {})
            .filter((name) => name.startsWith('nevermore') && !name.split(' ').pop()?.startsWith('_'))
            .sort()
    }
}
export default toNative(TemperaturePanelCards)
</script>

<style scoped>
.temperature-cards {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 12px;
}

@supports not (inset: 0) {
    .temperature-cards > * {
        margin-right: 8px;
        margin-bottom: 8px;
    }

    .temperature-cards {
        margin-bottom: -8px;
    }
}

.temperature-cards__empty {
    flex: 1 1 100%;
    padding: 12px 0;
    font-size: 0.875rem;
    text-align: center;
}

.temperature-cards__table ::v-deep td {
    height: auto !important;
    padding-top: 5px !important;
    padding-bottom: 5px !important;
}

.temperature-cards__table ::v-deep .icon {
    width: 24px;
    padding-right: 0 !important;
    text-align: center;
}
</style>
