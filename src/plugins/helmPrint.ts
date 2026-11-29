export type HelmSpeedModeId = 'quiet' | 'normal' | 'fast' | 'max'

export interface HelmSpeedMode {
    id: HelmSpeedModeId
    percent: number
}

/** Four named speeds instead of a percentage slider (Hick's Law). Each one sets Klipper's speed factor. */
export const helmSpeedModes: HelmSpeedMode[] = [
    { id: 'quiet', percent: 70 },
    { id: 'normal', percent: 100 },
    { id: 'fast', percent: 125 },
    { id: 'max', percent: 160 },
]

const SPEED_MATCH_TOLERANCE_PERCENT = 0.5

/** The mode that matches Klipper's speed factor (1 means 100 %), or null when someone set another value. */
export const matchHelmSpeedMode = (speedFactor: number): HelmSpeedModeId | null => {
    const percent = speedFactor * 100
    const mode = helmSpeedModes.find((entry) => Math.abs(entry.percent - percent) <= SPEED_MATCH_TOLERANCE_PERCENT)

    return mode?.id ?? null
}

export const helmSpeedScript = (mode: HelmSpeedModeId): string => {
    const percent = helmSpeedModes.find((entry) => entry.id === mode)?.percent ?? 100

    return `M220 S${percent}`
}

export type HelmToggleId = 'light' | 'partFan' | 'chamberFan'

export interface HelmToggle {
    id: HelmToggleId
    /** The Klipper object that reports the state, spelled as it is in the printer state. */
    object: string
    onScript: string
    offScript: string
}

/**
 * A light is an output pin named for one. "led" only counts as a whole word, because names such as
 * "psu_enabled" or "motors_disabled" contain it, and pins that switch power are never offered.
 */
const LIGHT_NAME = /light|lamp|(^|[_\-\s])leds?($|[_\-\s])/i
const POWER_NAME = /enable|psu|power|relay|motor|stepper|heater|pump|supply|ssr/i
const CHAMBER_FAN_NAME = /chamber|exhaust|filter/i

const nameOf = (object: string, prefix: string): string | null => {
    return object.startsWith(`${prefix} `) ? object.slice(prefix.length + 1) : null
}

/**
 * The quick toggles this printer really has, found from the names of its Klipper objects:
 * the part cooling fan, a light on an output pin and a chamber fan. Nothing is offered that the printer lacks.
 */
export const resolveHelmToggles = (objects: string[]): HelmToggle[] => {
    const toggles: HelmToggle[] = []

    const light = objects.find((object) => {
        const name = nameOf(object, 'output_pin') ?? ''

        return LIGHT_NAME.test(name) && !POWER_NAME.test(name)
    })
    if (light) {
        const pin = nameOf(light, 'output_pin') as string
        toggles.push({
            id: 'light',
            object: light,
            onScript: `SET_PIN PIN=${pin} VALUE=1`,
            offScript: `SET_PIN PIN=${pin} VALUE=0`,
        })
    }

    if (objects.includes('fan')) {
        toggles.push({ id: 'partFan', object: 'fan', onScript: 'M106 S255', offScript: 'M107' })
    }

    const chamber = objects.find((object) => CHAMBER_FAN_NAME.test(nameOf(object, 'fan_generic') ?? ''))
    if (chamber) {
        const fan = nameOf(chamber, 'fan_generic') as string
        toggles.push({
            id: 'chamberFan',
            object: chamber,
            onScript: `SET_FAN_SPEED FAN=${fan} SPEED=1`,
            offScript: `SET_FAN_SPEED FAN=${fan} SPEED=0`,
        })
    }

    return toggles
}

export const isHelmToggleOn = (
    toggle: HelmToggle,
    printer: Record<string, { speed?: number; value?: number }>
): boolean => {
    const state = printer[toggle.object]
    if (!state) return false

    return toggle.id === 'light' ? (state.value ?? 0) > 0 : (state.speed ?? 0) > 0
}

/** How much of the model preview is filled in: the share of layers printed, kept between 0 and 100. */
export const helmPreviewReveal = (percent: number): number => Math.min(100, Math.max(0, Math.round(percent)))

export interface HelmThumbnail {
    width: number
    height: number
    relative_path?: string
}

const PREVIEW_MIN_WIDTH = 200

/** The smallest thumbnail that is still sharp on a 5 in screen, or the largest one there is. */
export const pickHelmThumbnail = (thumbnails: HelmThumbnail[] | undefined): HelmThumbnail | null => {
    const usable = (thumbnails ?? []).filter((thumbnail) => thumbnail.relative_path)
    if (usable.length === 0) return null

    const sharp = usable.filter((thumbnail) => thumbnail.width >= PREVIEW_MIN_WIDTH).sort((a, b) => a.width - b.width)

    return sharp[0] ?? [...usable].sort((a, b) => b.width - a.width)[0]
}
