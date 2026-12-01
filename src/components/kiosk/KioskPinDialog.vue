<template>
    <v-dialog :model-value="open" max-width="340" persistent scrollable content-class="kiosk-pin-dialog">
        <v-card v-if="open">
            <v-card-title
                class="kiosk-pin-dialog__heading text-subtitle-1 font-weight-medium d-flex flex-nowrap align-start pb-1">
                <v-icon start class="mt-1">{{ mdiLockOutline }}</v-icon>
                <span class="kiosk-pin-dialog__title">{{ title }}</span>
            </v-card-title>
            <v-card-text class="pb-2">
                <kiosk-pin-pad
                    ref="pad"
                    :error="message"
                    :hint="$t('Kiosk.Pin.EnterHint')"
                    :disabled="lockoutSeconds > 0"
                    @input="wrong = false"
                    @submit="submit" />
                <div class="kiosk-pin-dialog__forgot-row text-center mt-3">
                    <a class="kiosk-pin-dialog__forgot text-body-2" role="button" @click="showRecovery = !showRecovery">
                        {{ $t('Kiosk.Pin.Forgot') }}
                    </a>
                </div>
                <v-expand-transition>
                    <div v-if="showRecovery" class="kiosk-pin-dialog__recovery text-body-2 mt-2">
                        <template v-if="kioskActive">
                            <p class="mb-2">{{ $t('Kiosk.Pin.RecoveryOtherDevice') }}</p>
                            <p class="mb-2">{{ recoveryThisDevice }}</p>
                        </template>
                        <template v-else>
                            <p class="mb-2">{{ $t('Kiosk.Pin.RecoveryReset') }}</p>
                            <v-btn
                                block
                                variant="outlined"
                                color="warning"
                                class="kiosk-pin-dialog__reset mb-2"
                                @click="reset">
                                {{ $t('Kiosk.Pin.ResetPin') }}
                            </v-btn>
                        </template>
                        <p class="mb-0 text-medium-emphasis">{{ $t('Kiosk.Pin.Honesty') }}</p>
                    </div>
                </v-expand-transition>
            </v-card-text>
            <v-card-actions class="kiosk-pin-dialog__actions pt-0">
                <v-btn block variant="text" size="large" class="kiosk-pin-dialog__cancel" @click="cancel">
                    {{ $t('Buttons.Cancel') }}
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script lang="ts">
import { Component, Watch, Ref, mixins, toNative } from 'vue-facing-decorator'
import { mdiLockOutline } from '@mdi/js'
import KioskMixin from '@/components/mixins/kiosk'
import KioskPinPad from '@/components/kiosk/KioskPinPad.vue'
import { canResetKioskPin, entersTouchModeByItself } from '@/plugins/kiosk'
import { kioskPinLockout, kioskSession, settleKioskPin, submitKioskPin } from '@/plugins/kioskSession'

const MS_PER_SECOND = 1000
// Set on the page while the prompt is open, so the emergency stops above the darkened page stay reachable
const PROMPT_OPEN_CLASS = 'kiosk-pin-open'

@Component({
    components: { KioskPinPad },
})
class KioskPinDialog extends mixins(KioskMixin) {
    @Ref() readonly pad!: InstanceType<typeof KioskPinPad>

    mdiLockOutline = mdiLockOutline

    wrong = false
    showRecovery = false
    now = Date.now()
    clock: number | null = null

    get open(): boolean {
        return kioskSession.pinReason !== null
    }

    get title(): string {
        return this.$t(`Kiosk.Pin.Reasons.${kioskSession.pinReason}`).toString()
    }

    get lockoutSeconds(): number {
        return Math.ceil(kioskPinLockout(this.now) / MS_PER_SECOND)
    }

    get recoveryThisDevice(): string {
        // Clearing the browser data only helps where nothing re-applies touch mode on this screen
        const key = entersTouchModeByItself(this.kioskSettings.smallScreens, kioskSession)
            ? 'RecoveryAutoApplied'
            : 'RecoveryThisDevice'

        return this.$t(`Kiosk.Pin.${key}`).toString()
    }

    get message(): string {
        if (this.lockoutSeconds > 0) return this.$t('Kiosk.Pin.Locked', { seconds: this.lockoutSeconds }).toString()
        if (this.wrong) return this.$t('Kiosk.Pin.Wrong').toString()

        return ''
    }

    @Watch('open', { immediate: true })
    onOpenChanged(open: boolean): void {
        this.wrong = false
        this.showRecovery = false
        this.stopClock()
        document.body.classList.toggle(PROMPT_OPEN_CLASS, open)
        if (!open) return

        this.now = Date.now()
        this.clock = window.setInterval(() => (this.now = Date.now()), MS_PER_SECOND)
    }

    mounted(): void {
        kioskSession.promptAvailable = true
    }

    beforeUnmount(): void {
        this.stopClock()
        document.body.classList.remove(PROMPT_OPEN_CLASS)
        kioskSession.promptAvailable = false
        settleKioskPin(false)
    }

    stopClock(): void {
        if (this.clock !== null) window.clearInterval(this.clock)
        this.clock = null
    }

    submit(pin: string): void {
        this.now = Date.now()
        if (submitKioskPin(pin, this.kioskSettings, this.now)) {
            settleKioskPin(true)
            return
        }

        this.wrong = true
        this.pad?.clear()
    }

    cancel(): void {
        settleKioskPin(false)
    }

    reset(): void {
        if (!canResetKioskPin(this.kioskActive)) return

        this.$store.dispatch('gui/removeKioskPin')
        settleKioskPin(true)
    }
}
export default toNative(KioskPinDialog)
</script>

<style scoped>
.kiosk-pin-dialog__title {
    word-break: normal;
    line-height: 1.4;
}

.kiosk-pin-dialog__forgot {
    text-decoration: underline;
}

/* On a short screen the whole prompt fits above the page without scrolling: the spacing is tightened */
@media (max-height: 520px) {
    .kiosk-pin-dialog__heading {
        padding-top: 8px !important;
        padding-bottom: 0 !important;
    }

    .kiosk-pin-dialog__forgot-row {
        margin-top: 4px !important;
    }

    .kiosk-pin-dialog__actions {
        padding-bottom: 0 !important;
    }

    .kiosk-pin-dialog__cancel {
        height: 40px !important;
    }
}
</style>
