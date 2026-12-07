<template>
    <div>
        <template v-if="classicShell">
            <template v-if="kioskActive">
                <kiosk-bottom-bar @more="showMore = true" />
                <kiosk-more-sheet v-model="showMore" />
            </template>
            <kiosk-suggestion v-else-if="kioskMode.suggest" />
        </template>
        <kiosk-pin-dialog />
    </div>
</template>

<script lang="ts">
import { Component, Prop, Watch, mixins, toNative } from 'vue-facing-decorator'
import { NavigationGuardNext, RouteLocationNormalized } from 'vue-router'
import KioskMixin from '@/components/mixins/kiosk'
import ShellMixin from '@/components/mixins/shell'
import KioskBottomBar from '@/components/kiosk/KioskBottomBar.vue'
import KioskMoreSheet from '@/components/kiosk/KioskMoreSheet.vue'
import KioskPinDialog from '@/components/kiosk/KioskPinDialog.vue'
import KioskSuggestion from '@/components/kiosk/KioskSuggestion.vue'
import { KioskAction, KioskActionRule, routeRule, shellLocationRule, shellLockKey } from '@/plugins/kiosk'
import { InterfaceShell, resolveShellLocation } from '@/plugins/shellNavigation'
import { askKioskPin, notifyKioskBlocked } from '@/plugins/kioskGuard'
import {
    kioskSession,
    onKioskStorage,
    rememberKioskApplied,
    requestKioskPin,
    setKioskGrant,
    takeKioskUrlRequest,
    updateKioskScreen,
} from '@/plugins/kioskSession'

interface RouteGate {
    rule: KioskActionRule
    key: string | null
    action: KioskAction | null
}

const CLASSIC_CONFIG_ROUTE = 'machine'
const SHELL_ACTIONS: Record<string, KioskAction> = { settings: 'settings', 'machine/config': 'configEdit' }

@Component({
    components: { KioskBottomBar, KioskMoreSheet, KioskPinDialog, KioskSuggestion },
})
class TheKiosk extends mixins(KioskMixin, ShellMixin) {
    // resolved by App, so the kiosk and the layout agree on the interface (narrow screens and touch mode included)
    @Prop({ type: String, default: 'classic' }) declare readonly interfaceShell: InterfaceShell

    showMore = false
    removeRouteGuard: (() => void) | null = null
    unlockedKey: string | null = null
    allowedPath: string | null = null
    destroyed = false

    get classicShell(): boolean {
        return this.interfaceShell === 'classic'
    }

    get currentGate(): RouteGate {
        return this.gateFor(this.$route)
    }

    @Watch('currentGate', { immediate: true })
    onCurrentGateChanged(gate: RouteGate): void {
        if (gate.rule === 'allow') {
            this.allowedPath = this.$route.path
            return
        }
        if (gate.rule === 'block') {
            this.lock()
            this.$router.replace('/')
            return
        }
        if (this.unlockedKey === gate.key) return
        if (kioskSession.localChange && this.allowedPath === this.$route.path) {
            this.unlock(gate)
            return
        }

        this.askAgain(gate)
    }

    @Watch('kioskActive')
    onKioskActiveChanged(active: boolean): void {
        this.showMore = false
        this.rememberAppliedMode(active)
    }

    mounted(): void {
        updateKioskScreen()
        window.addEventListener('resize', updateKioskScreen)
        // a tab opened before touch mode was enabled elsewhere learns the choice without a reload
        window.addEventListener('storage', onKioskStorage)
        this.removeRouteGuard = this.$router.beforeEach(this.guardRoute)
        this.applyUrlParameter()
        this.rememberAppliedMode(this.kioskActive)
    }

    // Touch mode that a small screen applied by itself becomes this device's choice. Otherwise a viewport that grows
    // again, a zoom or the desktop site would switch it off without a PIN. Leaving it is then a choice that asks for it.
    rememberAppliedMode(active: boolean): void {
        rememberKioskApplied(active)
    }

    beforeUnmount(): void {
        this.destroyed = true
        window.removeEventListener('resize', updateKioskScreen)
        window.removeEventListener('storage', onKioskStorage)
        this.removeRouteGuard?.()
        this.lock()
    }

    applyUrlParameter(): void {
        takeKioskUrlRequest(window.location.search, this.kioskActive)

        if (kioskSession.urlLeavePending) this.leaveAsTheUrlAsks()
    }

    async leaveAsTheUrlAsks(): Promise<void> {
        await this.leaveKiosk()
        if (!this.destroyed) kioskSession.urlLeavePending = false
    }

    unlock(gate: RouteGate): void {
        this.unlockedKey = gate.key
        setKioskGrant('route', gate.action)
    }

    lock(): void {
        this.unlockedKey = null
        setKioskGrant('route', null)
    }

    async askAgain(gate: RouteGate): Promise<void> {
        const allowed = await requestKioskPin(gate.action ?? 'configEdit')
        if (this.destroyed) return

        const current = this.currentGate
        if (allowed && current.key === gate.key) this.unlock(gate)
        else if (current.rule !== 'allow' && current.key !== this.unlockedKey) this.$router.replace('/')
    }

    gateFor(route: RouteLocationNormalized): RouteGate {
        const open: RouteGate = { rule: 'allow', key: null, action: null }
        if (!this.kioskActive) return open

        if (this.classicShell) {
            const name = typeof route.name === 'string' ? route.name : null
            const rule = routeRule(name, this.kioskSettings)

            return { rule, key: name, action: name === CLASSIC_CONFIG_ROUTE ? 'configEdit' : null }
        }

        const location = resolveShellLocation(route.path, this.shellAvailability)
        const action = SHELL_ACTIONS[shellLockKey(location)] ?? null

        return { rule: shellLocationRule(location, this.kioskSettings), key: shellLockKey(location), action }
    }

    async guardRoute(
        to: RouteLocationNormalized,
        from: RouteLocationNormalized,
        next: NavigationGuardNext
    ): Promise<void> {
        const gate = this.gateFor(to)
        const unlocked = gate.rule === 'pin' && gate.key === this.unlockedKey
        if (!unlocked) this.lock()
        if (gate.rule === 'allow' || unlocked) return next()

        const stay = (): void => (from.matched.length ? next(false) : next('/'))
        if (gate.rule === 'block') {
            if (gate.action !== null) notifyKioskBlocked(gate.action)
            return stay()
        }

        if (!(await askKioskPin(gate.action ?? 'configEdit'))) return stay()

        this.unlock(gate)
        next()
    }
}
export default toNative(TheKiosk)
</script>

<style>
@import '../assets/styles/kiosk.css';
</style>
