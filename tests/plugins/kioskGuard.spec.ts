import Vue from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
    createPinRecord,
    getDefaultKioskSettings,
    KioskAction,
    KioskSettings,
    resolveKioskSettings,
} from '@/plugins/kiosk'

vi.mock('@/plugins/i18n', () => ({
    default: { t: (key: string) => ({ toString: () => key }) },
}))

type Guard = (method: string, params: unknown) => true | Promise<boolean>

const stored = new Map<string, string>()
const pin = createPinRecord('4821', 'a1b2c3d4', 2)
const toast = { error: vi.fn(), success: vi.fn() }

const withPin = (actions: Partial<Record<KioskAction, string>> = {}): KioskSettings =>
    resolveKioskSettings({ ...getDefaultKioskSettings(), actions, pin })

describe('kioskGuard', () => {
    let settings: KioskSettings
    let config: unknown
    let guard: Guard
    let session: typeof import('@/plugins/kioskSession')

    // The verdict is a boolean when the request is allowed at once, and a promise when a pin is asked for
    const decide = (method: string, params: unknown): Promise<boolean> => Promise.resolve(guard(method, params))

    const install = async (): Promise<void> => {
        vi.resetModules()
        const guardModule = await import('@/plugins/kioskGuard')
        session = await import('@/plugins/kioskSession')

        const setRequestGuard = vi.fn()
        // read on every request, so a change of the settings or the printer configuration is seen at once
        const store = {
            get getters() {
                return { 'gui/getKioskSettings': settings }
            },
            get state() {
                return { printer: { configfile: { config } } }
            },
        }
        guardModule.installKioskGuards(store, { setRequestGuard })
        guard = setRequestGuard.mock.calls[0][0] as Guard
    }

    beforeEach(async () => {
        stored.clear()
        toast.error.mockClear()
        ;(Vue as unknown as { $toast: typeof toast }).$toast = toast
        const navigator = { maxTouchPoints: 0, userAgent: 'node' }
        vi.stubGlobal('navigator', navigator)
        vi.stubGlobal('window', {
            navigator,
            innerWidth: 1280,
            innerHeight: 720,
            console,
            location: { href: 'http://printer.local/' },
            localStorage: {
                getItem: (key: string) => stored.get(key) ?? null,
                setItem: (key: string, value: string) => stored.set(key, value),
            },
        })

        settings = getDefaultKioskSettings()
        config = null
        await install()
        session.setKioskDeviceMode('on')
    })

    it('lets a request through when its action is left open', async () => {
        await expect(decide('server.restart', {})).resolves.toBe(true)
        await expect(decide('printer.print.cancel', {})).resolves.toBe(true)
    })

    it('asks for the pin when the restart rule is pin, and nobody can answer it here', async () => {
        settings = withPin({ restart: 'pin' })

        expect(guard('server.restart', {})).not.toBe(true)
        await expect(decide('server.restart', {})).resolves.toBe(false)
    })

    it('treats SAVE_CONFIG as a restart as well as a config edit', async () => {
        settings = withPin({ restart: 'pin', configEdit: 'allow' })

        await expect(decide('printer.gcode.script', { script: 'SAVE_CONFIG' })).resolves.toBe(false)
        await expect(decide('printer.gcode.script', { script: 'G1 X10' })).resolves.toBe(true)
    })

    it('still asks for the pin when the config rule alone would allow SAVE_CONFIG', async () => {
        settings = withPin({ configEdit: 'pin', restart: 'allow' })

        await expect(decide('printer.gcode.script', { script: 'SAVE_CONFIG' })).resolves.toBe(false)
    })

    it('asks for the pin for a request nobody classified, where a pin is set', async () => {
        settings = withPin({})

        expect(guard('server.made_up_method', {})).not.toBe(true)
        await expect(decide('server.made_up_method', {})).resolves.toBe(false)
    })

    it('blocks a request nobody classified where an action is blocked, and says so', async () => {
        settings = withPin({ restart: 'block' })

        await expect(decide('server.made_up_method', {})).resolves.toBe(false)
        expect(toast.error).toHaveBeenCalledWith('Kiosk.Blocked')
    })

    it('treats a template the classifier cannot read as guarded, through the macros of the printer', async () => {
        config = { 'gcode_macro RUN': { gcode: '{params.CMD}' } }
        settings = withPin({ cancelPrint: 'pin' })

        await expect(decide('printer.gcode.script', { script: 'RUN CMD=CANCEL_PRINT' })).resolves.toBe(false)
    })

    it('never guards the emergency stop, even when every action is blocked', async () => {
        settings = withPin(
            Object.fromEntries(
                ['cancelPrint', 'restart', 'deleteFile', 'configEdit'].map((action) => [action, 'block'])
            )
        )

        await expect(decide('printer.emergency_stop', {})).resolves.toBe(true)
    })

    it('guards nothing while touch mode is off on this device', async () => {
        settings = withPin({ restart: 'block' })
        session.setKioskDeviceMode('off')

        await expect(decide('server.restart', {})).resolves.toBe(true)
    })

    it('lets through a protected action that was unlocked for the open page', async () => {
        settings = withPin({ restart: 'pin' })
        session.setKioskGrant('route', 'restart')

        await expect(decide('server.restart', {})).resolves.toBe(true)
    })
})
