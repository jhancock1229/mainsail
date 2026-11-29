import { describe, expect, it } from 'vitest'
import {
    helmPreviewReveal,
    helmSpeedModes,
    helmSpeedScript,
    isHelmToggleOn,
    matchHelmSpeedMode,
    pickHelmThumbnail,
    resolveHelmToggles,
} from '@/plugins/helmPrint'

describe('helm speed modes', () => {
    it('offers four modes in rising speed, with Normal at 100 %', () => {
        expect(helmSpeedModes.map((mode) => mode.id)).toEqual(['quiet', 'normal', 'fast', 'max'])
        expect(helmSpeedModes.find((mode) => mode.id === 'normal')?.percent).toBe(100)
        expect(helmSpeedModes.map((mode) => mode.percent)).toEqual(
            [...helmSpeedModes.map((mode) => mode.percent)].sort((a, b) => a - b)
        )
    })

    it('matches Klipper speed factors to a mode', () => {
        expect(matchHelmSpeedMode(1)).toBe('normal')
        expect(matchHelmSpeedMode(0.7)).toBe('quiet')
        expect(matchHelmSpeedMode(1.25)).toBe('fast')
        expect(matchHelmSpeedMode(1.6)).toBe('max')
    })

    it('shows no mode for a speed that was set some other way', () => {
        expect(matchHelmSpeedMode(0.85)).toBeNull()
        expect(matchHelmSpeedMode(2)).toBeNull()
    })

    it('sets the speed factor with M220', () => {
        expect(helmSpeedScript('quiet')).toBe('M220 S70')
        expect(helmSpeedScript('max')).toBe('M220 S160')
    })
})

describe('resolveHelmToggles', () => {
    it('offers only what the printer has', () => {
        expect(resolveHelmToggles(['toolhead', 'extruder'])).toEqual([])
        expect(resolveHelmToggles(['fan']).map((toggle) => toggle.id)).toEqual(['partFan'])
    })

    it('finds a light on an output pin by its name', () => {
        const [light] = resolveHelmToggles(['output_pin caselight', 'output_pin beeper'])

        expect(light.id).toBe('light')
        expect(light.object).toBe('output_pin caselight')
        expect(light.onScript).toBe('SET_PIN PIN=caselight VALUE=1')
        expect(light.offScript).toBe('SET_PIN PIN=caselight VALUE=0')
    })

    it('does not mistake other output pins for a light', () => {
        expect(resolveHelmToggles(['output_pin beeper', 'output_pin PSU'])).toEqual([])
    })

    it('never offers a pin that switches power, even when its name contains "led"', () => {
        const objects = [
            'output_pin psu_enabled',
            'output_pin motors_disabled',
            'output_pin stepper_enabled',
            'output_pin power_light',
        ]

        expect(resolveHelmToggles(objects)).toEqual([])
    })

    it('finds LED strips by whole word and lights by substring', () => {
        expect(resolveHelmToggles(['output_pin led']).map((toggle) => toggle.id)).toEqual(['light'])
        expect(resolveHelmToggles(['output_pin case_led']).map((toggle) => toggle.id)).toEqual(['light'])
        expect(resolveHelmToggles(['output_pin CaseLight']).map((toggle) => toggle.id)).toEqual(['light'])
        expect(resolveHelmToggles(['output_pin enabled']).map((toggle) => toggle.id)).toEqual([])
    })

    it('does not treat an auxiliary part-cooling fan as a chamber fan', () => {
        expect(resolveHelmToggles(['fan_generic aux_fan'])).toEqual([])
    })

    it('finds a chamber fan among generic fans', () => {
        const toggles = resolveHelmToggles(['fan', 'fan_generic nevermore', 'fan_generic chamber_fan'])
        const chamber = toggles.find((toggle) => toggle.id === 'chamberFan')

        expect(chamber?.onScript).toBe('SET_FAN_SPEED FAN=chamber_fan SPEED=1')
        expect(chamber?.offScript).toBe('SET_FAN_SPEED FAN=chamber_fan SPEED=0')
    })

    it('lists the toggles in a fixed order: light, part fan, chamber fan', () => {
        const ids = resolveHelmToggles(['fan_generic exhaust_fan', 'fan', 'output_pin led']).map((toggle) => toggle.id)

        expect(ids).toEqual(['light', 'partFan', 'chamberFan'])
    })

    it('turns the part fan on with M106 and off with M107', () => {
        const [fan] = resolveHelmToggles(['fan'])

        expect(fan.onScript).toBe('M106 S255')
        expect(fan.offScript).toBe('M107')
    })
})

describe('isHelmToggleOn', () => {
    const toggles = resolveHelmToggles(['output_pin caselight', 'fan', 'fan_generic chamber_fan'])
    const [light, fan, chamber] = toggles

    it('reads a light from its pin value and fans from their speed', () => {
        const printer = {
            'output_pin caselight': { value: 1 },
            fan: { speed: 0 },
            'fan_generic chamber_fan': { speed: 0.4 },
        }

        expect(isHelmToggleOn(light, printer)).toBe(true)
        expect(isHelmToggleOn(fan, printer)).toBe(false)
        expect(isHelmToggleOn(chamber, printer)).toBe(true)
    })

    it('is off when the printer does not report the object yet', () => {
        expect(isHelmToggleOn(fan, {})).toBe(false)
    })
})

describe('helmPreviewReveal', () => {
    it('keeps the filled share between 0 and 100', () => {
        expect(helmPreviewReveal(-5)).toBe(0)
        expect(helmPreviewReveal(42.4)).toBe(42)
        expect(helmPreviewReveal(180)).toBe(100)
    })
})

describe('pickHelmThumbnail', () => {
    const sized = (width: number) => ({ width, height: width, relative_path: `.thumbs/file-${width}x${width}.png` })

    it('takes the smallest thumbnail that is still sharp', () => {
        expect(pickHelmThumbnail([sized(32), sized(300), sized(220)])?.width).toBe(220)
    })

    it('falls back to the largest one when all are small', () => {
        expect(pickHelmThumbnail([sized(32), sized(48)])?.width).toBe(48)
    })

    it('ignores thumbnails without a path and returns null when there are none', () => {
        expect(pickHelmThumbnail([{ width: 300, height: 300 }])).toBeNull()
        expect(pickHelmThumbnail([])).toBeNull()
        expect(pickHelmThumbnail(undefined)).toBeNull()
    })
})
