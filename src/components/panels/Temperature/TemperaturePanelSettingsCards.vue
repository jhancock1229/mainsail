<template>
    <div class="temperature-settings-cards">
        <v-divider class="my-1" />
        <v-list-item class="minHeight36 temperature-settings-cards__row">
            <span class="text-body-2 mr-4">{{ $t('Panels.TemperaturePanel.Cards.SparklineWindow') }}</span>
            <v-spacer />
            <v-btn-toggle
                v-model="windowSeconds"
                class="temperature-settings-cards__window"
                density="compact"
                mandatory>
                <v-btn v-for="option in windowOptions" :key="option.seconds" :value="option.seconds" size="small">
                    {{ option.label }}
                </v-btn>
            </v-btn-toggle>
        </v-list-item>
        <v-list-item
            v-for="(card, index) in cards"
            :key="card.objectName"
            class="minHeight36 temperature-settings-cards__card"
            :data-object="card.objectName">
            <v-checkbox
                :model-value="card.visible"
                class="mt-0 temperature-settings-cards__checkbox"
                hide-details
                @update:model-value="setVisible(card.objectName, !!$event)">
                <template #label>
                    <span>{{ card.label }}</span>
                    <span v-if="card.type" class="temperature-settings-cards__type text-caption text-medium-emphasis">
                        {{ card.type }}
                    </span>
                </template>
            </v-checkbox>
            <v-spacer />
            <v-btn
                icon
                size="small"
                :disabled="index === 0"
                :title="$t('Panels.TemperaturePanel.Cards.MoveUp')"
                @click="move(card.objectName, -1)">
                <v-icon size="small">{{ mdiArrowUp }}</v-icon>
            </v-btn>
            <v-btn
                icon
                size="small"
                :disabled="index === cards.length - 1"
                :title="$t('Panels.TemperaturePanel.Cards.MoveDown')"
                @click="move(card.objectName, 1)">
                <v-icon size="small">{{ mdiArrowDown }}</v-icon>
            </v-btn>
        </v-list-item>
        <v-list-item v-if="isCustomized" class="minHeight36">
            <v-spacer />
            <v-btn variant="text" size="small" color="primary" @click="reset">
                <v-icon size="small" start>{{ mdiRestore }}</v-icon>
                {{ $t('Panels.TemperaturePanel.Cards.Reset') }}
            </v-btn>
        </v-list-item>
    </div>
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import { mdiArrowDown, mdiArrowUp, mdiRestore } from '@mdi/js'
import BaseMixin from '@/components/mixins/base'
import TemperatureCardsMixin from '@/components/mixins/temperatureCards'
import { convertName } from '@/plugins/helpers'
import { getSparklineWindowOptions, getTemperatureCardLabels, moveTemperatureCard } from '@/plugins/temperatureCards'

const SECONDS_PER_MINUTE = 60

interface CardOption {
    objectName: string
    label: string
    type: string | null
    visible: boolean
}

@Component
class TemperaturePanelSettingsCards extends mixins(BaseMixin, TemperatureCardsMixin) {
    mdiArrowDown = mdiArrowDown
    mdiArrowUp = mdiArrowUp
    mdiRestore = mdiRestore

    get windowSeconds(): number {
        return this.sparklineWindow
    }

    set windowSeconds(newVal: number) {
        this.saveTemperatureCardSetting('sparklineWindow', newVal)
    }

    get windowOptions(): { seconds: number; label: string }[] {
        return getSparklineWindowOptions(this.temperatureStoreSize).map((seconds) => ({
            seconds,
            label: this.$t('Panels.TemperaturePanel.Cards.Minutes', {
                minutes: seconds / SECONDS_PER_MINUTE,
            }).toString(),
        }))
    }

    get cards(): CardOption[] {
        const hidden = this.temperatureCardSettings.hidden

        return getTemperatureCardLabels(this.temperatureCardObjects).map((card) => ({
            objectName: card.objectName,
            label: convertName(card.name),
            type: card.type === null ? null : convertName(card.type),
            visible: !hidden.includes(card.objectName),
        }))
    }

    get isCustomized(): boolean {
        return this.temperatureCardSettings.order.length > 0 || this.temperatureCardSettings.hidden.length > 0
    }

    setVisible(objectName: string, visible: boolean): void {
        const hidden = this.temperatureCardSettings.hidden.filter((name) => name !== objectName)
        if (!visible) hidden.push(objectName)

        this.saveTemperatureCardSetting('hidden', hidden)
    }

    move(objectName: string, offset: -1 | 1): void {
        const order = moveTemperatureCard(
            this.temperatureCardObjects,
            this.temperatureCardSettings.order,
            objectName,
            offset
        )

        this.saveTemperatureCardSetting('order', order)
    }

    reset(): void {
        this.saveTemperatureCardSetting('order', [])
        this.saveTemperatureCardSetting('hidden', [])
    }
}
export default toNative(TemperaturePanelSettingsCards)
</script>

<style scoped>
.temperature-settings-cards__row {
    flex-wrap: wrap;
    row-gap: 4px;
    padding-top: 4px;
    padding-bottom: 4px;
}

@supports not (inset: 0) {
    .temperature-settings-cards__row > * {
        margin-right: 0;
        margin-bottom: 4px;
    }

    .temperature-settings-cards__row {
        margin-bottom: -4px;
    }
}

.temperature-settings-cards__checkbox {
    min-width: 0;
}

.temperature-settings-cards__type {
    margin-left: 8px;
    white-space: nowrap;
}

.temperature-settings-cards__window .v-btn {
    text-transform: none;
}
</style>
