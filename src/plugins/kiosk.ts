import { sha256 } from 'js-sha256'
import type { DashboardLayoutState } from '@/plugins/dashboardLayoutState'
import { shellPages } from '@/plugins/shellNavigation'

export type KioskDeviceMode = 'on' | 'off' | null
export type KioskSmallScreens = 'suggest' | 'apply' | 'off'
export type KioskAction = 'cancelPrint' | 'restart' | 'deleteFile' | 'configEdit' | 'settings'
export type KioskActionRule = 'allow' | 'pin' | 'block'

export interface KioskPinRecord {
    salt: string
    hash: string
    iterations: number
}

export interface KioskSettings {
    smallScreens: KioskSmallScreens
    bottomBar: string[]
    hiddenPages: string[]
    hiddenPanels: string[]
    hiddenShell: string[]
    actions: Record<KioskAction, KioskActionRule>
    pin: KioskPinRecord | null
}

export const kioskActions: KioskAction[] = ['cancelPrint', 'restart', 'deleteFile', 'configEdit', 'settings']
export const kioskActionRules: KioskActionRule[] = ['allow', 'pin', 'block']
export const kioskSmallScreenOptions: KioskSmallScreens[] = ['suggest', 'apply', 'off']

export const KIOSK_HOME_PAGE = 'dashboard'
export const KIOSK_STATUS_PANEL = 'status'
export const KIOSK_CONFIG_PAGE = 'machine'
export const BOTTOM_BAR_MAX = 4
export const SMALL_SCREEN_MAX_SHORT_SIDE = 600
export const PIN_MIN_LENGTH = 4
export const PIN_MAX_LENGTH = 8
export const PIN_ITERATIONS = 2000
export const PIN_MAX_ATTEMPTS = 5
export const PIN_LOCKOUT_MS = 30_000
export const SWIPE_MIN_DISTANCE = 60
export const SWIPE_MAX_SLOPE = 0.5
export const SWIPE_IGNORED_TARGETS =
    '.v-slider, input, textarea, canvas, video, .v-data-table, .v-tabs, .cm-editor, .v-window .v-window'

export const getDefaultKioskSettings = (): KioskSettings => ({
    smallScreens: 'suggest',
    bottomBar: ['dashboard', 'gcodefiles', 'console', 'webcam'],
    hiddenPages: [],
    hiddenPanels: [],
    hiddenShell: [],
    actions: {
        cancelPrint: 'allow',
        restart: 'allow',
        deleteFile: 'allow',
        configEdit: 'allow',
        settings: 'allow',
    },
    pin: null,
})

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

const stringList = (value: unknown, fallback: string[]): string[] =>
    Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : fallback

const resolvePinRecord = (value: unknown): KioskPinRecord | null => {
    if (!isObject(value)) return null

    const { salt, hash, iterations } = value
    if (typeof salt !== 'string' || salt === '') return null
    if (typeof hash !== 'string' || hash === '') return null
    if (typeof iterations !== 'number' || !Number.isInteger(iterations) || iterations < 1) return null

    return { salt, hash, iterations }
}

export const resolveKioskSettings = (raw: unknown): KioskSettings => {
    const defaults = getDefaultKioskSettings()
    if (!isObject(raw)) return defaults

    const rawActions = isObject(raw.actions) ? raw.actions : {}
    const actions = { ...defaults.actions }
    kioskActions.forEach((action) => {
        const rule = rawActions[action] as KioskActionRule
        if (kioskActionRules.includes(rule)) actions[action] = rule
    })

    return {
        smallScreens: kioskSmallScreenOptions.includes(raw.smallScreens as KioskSmallScreens)
            ? (raw.smallScreens as KioskSmallScreens)
            : defaults.smallScreens,
        bottomBar: stringList(raw.bottomBar, defaults.bottomBar),
        hiddenPages: stringList(raw.hiddenPages, defaults.hiddenPages),
        hiddenPanels: stringList(raw.hiddenPanels, defaults.hiddenPanels),
        hiddenShell: stringList(raw.hiddenShell, defaults.hiddenShell),
        actions,
        pin: resolvePinRecord(raw.pin),
    }
}

export const parseKioskUrlParam = (search: string): 'on' | 'off' | null => {
    const params = new URLSearchParams(search)
    if (!params.has('kiosk')) return null

    const value = (params.get('kiosk') ?? '').toLowerCase()
    if (['', '1', 'on', 'true'].includes(value)) return 'on'
    if (['0', 'off', 'false'].includes(value)) return 'off'

    return null
}

export const parseDeviceMode = (stored: string | null | undefined): KioskDeviceMode => {
    return stored === 'on' || stored === 'off' ? stored : null
}

// A stored 'off' is kept as the owner's choice, whatever else the device holds. Builds before the choice was recorded
// left 'off' when the owner entered the PIN and left touch mode, and that is a choice too. Trade-off: a device that was
// never in touch mode but has an 'off' from an earlier build (?kiosk=off wrote one then) stays off until the owner
// changes the setting.
export const storedDeviceMode = (stored: string | null | undefined): KioskDeviceMode => parseDeviceMode(stored)

export const isSmallTouchScreen = (screen: { width: number; height: number; touch: boolean }): boolean => {
    return screen.touch && Math.min(screen.width, screen.height) <= SMALL_SCREEN_MAX_SHORT_SIDE
}

export const resolveKioskMode = (input: {
    deviceMode: KioskDeviceMode
    smallScreens: KioskSmallScreens
    smallTouchScreen: boolean
}): { active: boolean; suggest: boolean } => {
    // A choice made on this device wins over the screen. Touch mode that a small screen applied by itself is stored as
    // the device's choice (see TheKiosk), so growing the viewport, zooming or requesting the desktop site does not
    // switch it off; leaving it then goes through the PIN.
    if (input.deviceMode !== null) return { active: input.deviceMode === 'on', suggest: false }
    if (!input.smallTouchScreen) return { active: false, suggest: false }

    return { active: input.smallScreens === 'apply', suggest: input.smallScreens === 'suggest' }
}

// Touch mode that is on while this device has no stored choice becomes the device's choice, so it stays on when the
// viewport grows, on a zoom or on the desktop site. Returns the value to store, or null when nothing is to be stored.
export const deviceModeToRemember = (active: boolean, deviceMode: KioskDeviceMode): 'on' | null => {
    return active && deviceMode === null ? 'on' : null
}

export type UrlKioskRequest = 'enable' | 'leave' | null

// What a ?kiosk= parameter asks for. ?kiosk=off only ever leaves touch mode that is on. Where touch mode has never
// applied on this device there is nothing to leave, so nothing is stored: a stored 'off' would otherwise keep a small
// screen from entering touch mode by itself later. A decline made in the suggestion is a choice of its own and is kept.
export const urlKioskRequest = (requested: 'on' | 'off' | null, active: boolean): UrlKioskRequest => {
    if (requested === 'on') return 'enable'
    if (requested === 'off' && active) return 'leave'

    return null
}

// While touch mode is active on this device the PIN is the only way out, so a reset of a forgotten PIN is not offered
export const canResetKioskPin = (active: boolean): boolean => !active

// True where clearing this browser's data brings touch mode back by itself, because the screen applies it on its own
export const entersTouchModeByItself = (
    smallScreens: KioskSmallScreens,
    screen: { width: number; height: number; touch: boolean }
): boolean => smallScreens === 'apply' && isSmallTouchScreen(screen)

export const isValidPinFormat = (pin: string): boolean => {
    return new RegExp(`^\\d{${PIN_MIN_LENGTH},${PIN_MAX_LENGTH}}$`).test(pin)
}

const hashPin = (pin: string, salt: string, iterations: number): string => {
    let hash = sha256(`${salt}:${pin}`)
    for (let round = 1; round < iterations; round++) hash = sha256(`${salt}:${hash}`)

    return hash
}

export const createPinRecord = (pin: string, salt: string, iterations: number = PIN_ITERATIONS): KioskPinRecord => {
    return { salt, hash: hashPin(pin, salt, iterations), iterations }
}

export const hasPin = (record: KioskPinRecord | null): record is KioskPinRecord => record !== null

export const verifyPin = (pin: string, record: KioskPinRecord | null): boolean => {
    if (!hasPin(record)) return true
    if (!isValidPinFormat(pin)) return false

    return hashPin(pin, record.salt, record.iterations) === record.hash
}

export const pinLockoutRemaining = (failedAttempts: number, lastFailureAt: number, now: number): number => {
    if (failedAttempts < PIN_MAX_ATTEMPTS) return 0

    return Math.max(0, lastFailureAt + PIN_LOCKOUT_MS - now)
}

export const effectiveActionRule = (action: KioskAction, settings: KioskSettings): KioskActionRule => {
    // The settings hold these rules and the way back to touch mode, so they are never blocked: with a PIN they ask
    // for it, without one they are open. A stored 'block' for them is ignored.
    if (action === 'settings') return hasPin(settings.pin) ? 'pin' : 'allow'

    const rule = settings.actions[action]
    if (rule === 'block') return 'block'
    if (!hasPin(settings.pin)) return 'allow'

    return rule
}

// The rule a row of the kiosk settings shows. The settings are never chosen: they follow the PIN, so a stored 'block'
// for them is not shown.
export const shownActionRule = (action: KioskAction, settings: KioskSettings): KioskActionRule => {
    return action === 'settings' ? effectiveActionRule('settings', settings) : settings.actions[action]
}

// `in` also finds Object.prototype members such as "toString", so the tables are checked as own properties only
const hasOwn = (table: object, key: string): boolean => Object.prototype.hasOwnProperty.call(table, key)

export const CONFIG_ROOT = 'config'
export const MACRO_DEPTH_LIMIT = 6

type RequestParams = Record<string, unknown>
type RequestClassifier = (params: RequestParams) => KioskAction[]

// Requests the tables do not classify, and gcode that cannot be resolved, are guarded by every protected action.
// Wherever a PIN is set they ask for it, and wherever an action is blocked they are blocked. This is the fail-closed
// choice: a request nobody listed is never allowed by default.
const unclassified = (): KioskAction[] => [...kioskActions]

const inConfigRoot = (value: unknown): boolean => {
    return typeof value === 'string' && (value === CONFIG_ROOT || value.startsWith(`${CONFIG_ROOT}/`))
}

const withConfigEdit = (actions: KioskAction[], ...paths: unknown[]): KioskAction[] => {
    return paths.some(inConfigRoot) ? [...actions, 'configEdit'] : actions
}

const always =
    (...actions: KioskAction[]): RequestClassifier =>
    () =>
        actions

export const guardedRequests: Record<string, RequestClassifier> = {
    'printer.print.cancel': always('cancelPrint'),
    'printer.firmware_restart': always('restart'),
    'printer.restart': always('restart'),
    'server.restart': always('restart'),
    'machine.reboot': always('restart'),
    'machine.shutdown': always('restart'),
    'machine.services.restart': always('restart'),
    'machine.services.stop': always('restart'),
    'machine.services.start': always('restart'),
    'machine.update.full': always('restart'),
    'machine.update.system': always('restart'),
    'machine.update.client': always('restart'),
    'machine.update.recover': always('restart'),
    'machine.device_power.off': always('restart'),
    'machine.device_power.post_device': (params) => (params.action === 'on' ? [] : ['restart']),
    'server.files.delete_file': (params) => withConfigEdit(['deleteFile'], params.path),
    'server.files.delete_directory': (params) => withConfigEdit(['deleteFile'], params.path),
    'server.files.move': (params) => withConfigEdit(['deleteFile'], params.source, params.dest),
    'server.files.copy': (params) => withConfigEdit([], params.dest),
    'server.files.post_directory': (params) => withConfigEdit([], params.path),
    'server.files.zip': (params) => withConfigEdit([], params.dest),
    'server.files.upload': (params) => withConfigEdit([], params.root),
}

export const guardedRequestPrefixes: Record<string, RequestClassifier> = {
    'machine.update.': always('restart'),
}

const READS = 'only reads data'
const PRINT_FLOW = 'starts, pauses or queues prints, which an operator is there to do'
const PREFERENCES = 'stores interface preferences; the settings page itself follows the settings rule'

export const unguardedRequests: Record<string, string> = {
    'printer.emergency_stop': 'the emergency stop is never restricted',
    'printer.gcode.script': 'classified line by line, see classifyGcode',
    'printer.info': READS,
    'printer.objects.list': READS,
    'printer.objects.query': READS,
    'printer.objects.subscribe': READS,
    'printer.query_endstops.status': READS,
    'printer.print.start': PRINT_FLOW,
    'printer.print.pause': PRINT_FLOW,
    'printer.print.resume': PRINT_FLOW,
    'server.job_queue.status': READS,
    'server.job_queue.post_job': PRINT_FLOW,
    'server.job_queue.delete_job': PRINT_FLOW,
    'server.job_queue.pause': PRINT_FLOW,
    'server.job_queue.start': PRINT_FLOW,
    'machine.device_power.devices': READS,
    'machine.device_power.on': 'switching a device on does not interrupt anything',
    'machine.peripherals.canbus': READS,
    'machine.peripherals.serial': READS,
    'machine.peripherals.usb': READS,
    'machine.peripherals.video': READS,
    'machine.proc_stats': READS,
    'machine.system_info': READS,
    'machine.update.status': READS,
    'machine.update.refresh': READS,
    'machine.timelapse.get_settings': READS,
    'machine.timelapse.lastframeinfo': READS,
    'machine.timelapse.post_settings': PREFERENCES,
    'machine.timelapse.render': 'renders a timelapse from frames that stay in place',
    'machine.timelapse.saveframes': 'copies the frames into an archive',
    'server.announcements.list': READS,
    'server.announcements.dismiss': 'dismisses a notice',
    'server.config': READS,
    'server.connection.identify': READS,
    'server.info': READS,
    'server.gcode_store': READS,
    'server.temperature_store': READS,
    'server.sensors.list': READS,
    'server.database.list': READS,
    'server.database.get_item': READS,
    'server.database.item': PREFERENCES,
    // Deliberate gap: the kiosk.pin entry lives in the Moonraker database, so a direct RPC to post_item or delete_item
    // can change or remove the PIN without the guard seeing it. The guard is client-side only and is not a security
    // boundary. The threat model is stated in the UI ("Pin.Honesty" in en.json): the PIN stops accidental taps and
    // casual use, not someone who can reach the printer on the network. The test for this gap is kept on purpose.
    'server.database.post_item': PREFERENCES,
    // Same deliberate gap as post_item above: deleting kiosk.pin over RPC removes the PIN.
    'server.database.delete_item': PREFERENCES,
    'server.files.list': READS,
    'server.files.get_directory': READS,
    'server.files.metadata': READS,
    'server.files.metascan': READS,
    'server.history.list': READS,
    'server.history.totals': READS,
    'server.history.job': 'removes entries of the print history, not files; only offered on the history page',
    'server.history.delete_job': 'removes entries of the print history, not files; only offered on the history page',
    'server.history.reset_totals': 'only offered by the reset on the settings page',
    'server.logs.rollover': 'starts new log files, the old ones are kept',
    'server.spoolman.get_spool_id': READS,
    'server.spoolman.post_spool_id': 'chooses the loaded spool',
    'server.spoolman.proxy': 'talks to Spoolman, which has its own data',
    'server.webcams.list': READS,
    'server.webcams.post_item': PREFERENCES,
    'server.webcams.delete_item': PREFERENCES,
}

const gcodeActions: Record<string, KioskAction[]> = {
    CANCEL_PRINT: ['cancelPrint'],
    SDCARD_RESET_FILE: ['cancelPrint'],
    FIRMWARE_RESTART: ['restart'],
    RESTART: ['restart'],
    // SAVE_CONFIG writes the config and then restarts Klipper, so both rules apply
    SAVE_CONFIG: ['configEdit', 'restart'],
}

const remoteMethodActions: Record<string, KioskAction[]> = {
    shutdown_machine: ['restart'],
    reboot_machine: ['restart'],
}

export interface KioskMacros {
    bodies: Record<string, string>
    renamed: Record<string, string>
    // The names of the gcode_shell_command sections, whatever they are called and whatever keys they hold
    shell: string[]
    // false until the printer configuration has been read: the cache is empty then, so a macro cannot be looked up
    loaded: boolean
}

const MACRO_PREFIX = 'gcode_macro '
const DELAYED_PREFIX = 'delayed_gcode '
const SHELL_PREFIX = 'gcode_shell_command '
const DELAYED_KEY = 'UPDATE_DELAYED_GCODE '

export const buildKioskMacros = (config: unknown): KioskMacros => {
    const macros: KioskMacros = { bodies: {}, renamed: {}, shell: [], loaded: false }
    if (!isObject(config)) return macros
    macros.loaded = true

    Object.entries(config).forEach(([section, values]) => {
        if (!isObject(values)) return

        // A shell command section has a command and no gcode key, so it is read before the gcode check below
        if (section.toLowerCase().startsWith(SHELL_PREFIX)) {
            macros.shell.push(section.slice(SHELL_PREFIX.length).trim().toUpperCase())
            return
        }
        if (typeof values.gcode !== 'string') return

        const lower = section.toLowerCase()
        if (lower.startsWith(MACRO_PREFIX)) {
            const name = section.slice(MACRO_PREFIX.length).trim().toUpperCase()
            macros.bodies[name] = values.gcode
            if (typeof values.rename_existing === 'string') {
                macros.renamed[values.rename_existing.trim().toUpperCase()] = name
            }
        }
        if (lower.startsWith(DELAYED_PREFIX)) {
            macros.bodies[DELAYED_KEY + section.slice(DELAYED_PREFIX.length).trim().toUpperCase()] = values.gcode
        }
    })

    return macros
}

const emptyMacros: KioskMacros = { bodies: {}, renamed: {}, shell: [], loaded: false }

const delayedKey = (line: string): string | null => {
    const id = /\bID\s*=\s*([\w-]+)/i.exec(line)

    return id ? DELAYED_KEY + id[1].toUpperCase() : null
}

// Command words known without a macro. Known means only that the word is not guarded by itself: gcodeActions, a macro
// of the configuration and remote calls still decide what a line does. The list is exact, so a macro named like one of
// these, and a word of a family, is read as known only once the configuration has loaded (see isKnownCommand).
//
// Only two kinds of word are listed: Klipper's own commands, and the commands Mainsail sends that an owner does not
// usually define as a macro. A word that an owner's configuration commonly defines as its own macro (a homing or
// heat-wait wrapper, a pause, a filament or nozzle action) is NOT listed: before the configuration loads a macro of that
// name cannot be read, so it is guarded by every action. After it loads, the body of a macro of that name decides, and
// the builtin of the same name (see builtinsAfterLoad) is known only when no macro replaces it. The test "the commands
// Mainsail sends are all listed" greps the sources for the literals and fails on one that is neither listed here nor in
// the test's own guarded list, so a new name cannot go unclassified. Words that come from a variable, such as a preset
// the owner wrote or a tool's command, cannot be listed; they are guarded until the configuration holds them.
const listedCommands = new Set([
    // sent by Mainsail: printer control, moves and the Z offset
    'G1',
    'G90',
    'M84',
    'M106',
    'M117',
    '_CLIENT_LINEAR_MOVE',
    'SET_GCODE_OFFSET',
    'SET_HEATER_TEMPERATURE',
    'SET_TEMPERATURE_FAN_TARGET',
    'SET_FAN_SPEED',
    'SET_LED',
    'SET_PIN',
    'SET_PRESSURE_ADVANCE',
    'SET_RETRACTION',
    'SET_VELOCITY_LIMIT',
    'SET_GCODE_VARIABLE',
    'SET_PAUSE_AT_LAYER',
    'SET_PAUSE_NEXT_LAYER',
    'SAVE_VARIABLE',
    'SAVE_GCODE_STATE',
    'RESTORE_GCODE_STATE',
    'SCREWS_TILT_CALCULATE',
    'Z_TILT_ADJUST',
    'Z_OFFSET_APPLY_PROBE',
    'Z_OFFSET_APPLY_ENDSTOP',
    'QUAD_GANTRY_LEVEL',
    'BED_SCREWS_ADJUST',
    'BED_TILT_CALIBRATE',
    'BED_MESH_CALIBRATE',
    'BED_MESH_CLEAR',
    'BED_MESH_PROFILE',
    'DELTA_CALIBRATE',
    'MEASURE_AXES_NOISE',
    'PID_CALIBRATE',
    'SHAPER_CALIBRATE',
    'ACCELEROMETER_QUERY',
    'QUERY_PROBE',
    'EXCLUDE_OBJECT',
    'STOP_LED_EFFECTS',
    'RESPOND',
    // manual probe and bed screws dialogs
    'ABORT',
    'ACCEPT',
    'ADJUSTED',
    'TESTZ',
    // AFC and MMU integrations. The filament and nozzle names that owners define themselves are not here (see above)
    'AFC_CALIBRATION',
    'AFC_BRUSH',
    'AFC_PARK',
    'AFC_GET_TD_ONE_DATA',
    'TURN_ON_AFC_LED',
    'TURN_OFF_AFC_LED',
    'LANE_UNLOAD',
    'SET_MAP',
    'SET_MATERIAL',
    'SET_COLOR',
    'SET_WEIGHT',
    'SET_RUNOUT',
    'SET_FILAMENT_SENSOR',
    'SET_LED_EFFECT',
    'SET_BOWDEN_LENGTH',
    'SET_HUB_DIST',
    'SET_SPOOL_ID',
    'SAVE_EXTRUDER_VALUES',
    'SAVE_HUB_DIST',
    'UPDATE_TOOLHEAD_SENSORS',
    'AFC_CLEAR_MESSAGE',
    'MMU_CHANGE_TOOL',
    'MMU_CHECK_GATE',
    'MMU_CHECK_GATES',
    'MMU_ENDLESS_SPOOL',
    'MMU_EJECT',
    'MMU_GATE_MAP',
    'MMU_GRIP',
    'MMU_HOME',
    'MMU_LED',
    'MMU_LOAD',
    'MMU_MOTORS_OFF',
    'MMU_MOTORS_ON',
    'MMU_PRELOAD',
    'MMU_RECOVER',
    'MMU_RELEASE',
    'MMU_REMAP_TTG',
    'MMU_SELECT',
    'MMU_SERVO',
    'MMU_SLICER_TOOL_MAP',
    'MMU_SPOOLMAN',
    'MMU_STATS',
    'MMU_SYNC_GEAR_MOTOR',
    'MMU_TEST_CONFIG',
    'MMU_TTG_MAP',
    'MMU_UNLOAD',
    'MMU_UNLOCK',
    // standard Klipper and G/M codes the interface relies on, or that interrupt nothing
    'G0',
    'G4',
    'G20',
    'G21',
    'G29',
    'G91',
    'G92',
    'M18',
    'M82',
    'M83',
    'M104',
    'M105',
    'M107',
    'M112',
    'M118',
    'M140',
    'M141',
    'M204',
    'M205',
    'M220',
    'M221',
    'M400',
    'ECHO',
    // listed, but guarded by its own rule: what it runs is the delayed gcode it names, see classifyWord
    'UPDATE_DELAYED_GCODE',
    'STATUS',
    'HELP',
    'GET_POSITION',
    'TURN_OFF_HEATERS',
    'CLEAR_PAUSE',
    'SDCARD_PRINT_FILE',
    'TEMPERATURE_WAIT',
    'FORCE_MOVE',
    'MANUAL_STEPPER',
    'MANUAL_PROBE',
    'STEPPER_BUZZ',
    'PROBE_CALIBRATE',
    'PROBE_ACCURACY',
    'QUERY_ENDSTOPS',
    'Z_ENDSTOP_CALIBRATE',
    'TEST_RESONANCES',
    'ACTIVATE_EXTRUDER',
    'SYNC_EXTRUDER_MOTION',
])
const klipperCommandPrefixes = ['SET_', 'GET_', 'QUERY_', 'DUMP_', 'BED_MESH_']
// G, M and T codes, with an optional decimal part
const gcodeWord = /^[GMT]\d+(\.\d+)?$/
// Klipper builtins that an owner often replaces with a macro of the same name. Not listed, so they are guarded until the
// configuration loads; after it, one with no macro of its name is the builtin, and a macro of that name is read by its body.
const builtinsAfterLoad = new Set(['PAUSE', 'RESUME', 'PROBE'])

// Before the configuration has loaded only the listed words are known, so a macro that the cache does not hold yet, a
// G/M/T code or a family word cannot pass as known. Once it has loaded, families and codes are known, and a macro of the
// same name is read by its body before this is asked (see classifyWord).
const isKnownCommand = (command: string, loaded: boolean): boolean => {
    if (listedCommands.has(command)) return true
    if (!loaded) return false

    return (
        gcodeWord.test(command) ||
        builtinsAfterLoad.has(command) ||
        klipperCommandPrefixes.some((prefix) => command.startsWith(prefix))
    )
}

// Shell execution: RUN_SHELL_COMMAND, any command whose name says SHELL_COMMAND, and every gcode_shell_command section
// (whatever its name, such as QUERY_DISK or SET_WIFI, which a family would otherwise allow), runs a program on the host.
// A PIN on restart must not be bypassed by running a program instead, so these are guarded by every action. Other names
// with SHELL in them (a printer's own SET_SHELLY_PLUG, say) are not.
const shellWord = /SHELL_COMMAND/

// Jinja block tags that open a body (their end tag closes it) and the text of the tags themselves
const jinjaTag = /(\{%.*?%\})/
const jinjaBlockOpen = /^\{%-?\s*(if|for|macro|call|filter|with|raw)\b/i
const jinjaBlockClose = /^\{%-?\s*end\w+/i

// The words that may start a line once the template is rendered, each with the text it comes from. Text inside a jinja
// block may not be rendered, so a word there can start the line. Text that comes after unconditional text on the line
// cannot: it follows that text and is only a parameter or a message of the command. So the first word of every branch
// counts when nothing unconditional comes before it (M117 a in {% if %}M117 a{% else %}FIRMWARE_RESTART{% endif %}, and
// FIRMWARE_RESTART in the else branch), while the words after 'M117 ' in M117 {% if x %}Heating{% endif %} do not.
const lineStartWords = (line: string): { word: string; text: string }[] => {
    const starts: { word: string; text: string }[] = []
    let depth = 0
    let unconditional = false

    line.split(jinjaTag).forEach((part) => {
        if (part.startsWith('{%')) {
            if (jinjaBlockClose.test(part)) depth = Math.max(0, depth - 1)
            else if (jinjaBlockOpen.test(part)) depth++

            return
        }

        const text = part.trim()
        if (text === '') return

        if (!unconditional) {
            const word = /^[^\s;]+/.exec(text)
            if (word) starts.push({ word: word[0].toUpperCase(), text })
        }
        if (depth === 0) unconditional = true
    })

    return starts
}

// Functions that only compute a value or write a message, so a call to one of them is not guarded. The list is small on
// purpose: any other callee is guarded. range is for loops, action_respond_info and action_log write a message to the
// interface, get reads a dictionary value, and the rest are conversions and arithmetic.
const safeCallees = [
    'range',
    'action_respond_info',
    'action_log',
    'get',
    'default',
    'int',
    'float',
    'str',
    'len',
    'min',
    'max',
    'round',
    'abs',
]
// Words that precede a parenthesis without calling it, as in x if (a) else y
const groupingKeywords = ['if', 'elif', 'else', 'and', 'or', 'not', 'in', 'is', 'for', 'while']

// A call in a {...} is guarded when its callee runs gcode or code of unknown effect: a name with gcode, run_script or
// action_call in its path, a name that is not in safeCallees, or a callee that is not a name at all (a subscript such
// as printer.gcode['run' ~ '_script_from_command'](...), or a call of a call). Filters such as |default(200) are not
// calls: the pipe in front is read as a capture, so no lookbehind is needed (Safari before 16.4 cannot parse one).
const isGuardedCallee = (callee: string): boolean => {
    if (callee === ']' || callee === ')' || callee === "'" || callee === '"') return true
    if (groupingKeywords.includes(callee)) return false
    if (/gcode|run_script|action_call/i.test(callee)) return true

    return !safeCallees.includes(callee.split('.').pop() ?? '')
}
const hasCall = (brace: string): boolean =>
    [...brace.matchAll(/(\|\s*)?([\w.]+|[\])'"])\s*\(/g)].some((m) => m[1] === undefined && isGuardedCallee(m[2]))

// A {...} that calls a guarded function, or reads run_script, is guarded by every action, whatever the command word. It
// runs code whose effect is not known here.
const runsCode = (text: string): boolean =>
    [...text.matchAll(/\{[^{}]*\}/g)].some((brace) => /run_script/i.test(brace[0]) || hasCall(brace[0]))

// A Jinja string with an escaped line break, such as "\n" inside {...}, is a new line once the template renders. The text
// shows the command after it on the same line, so the body cannot be read as written and is guarded by every action.
const escapedLineBreak = /\\(?:[nr]|x0[ad]|u000[ad]|01[25])/i
const hasEscapedLineBreak = (text: string): boolean =>
    [...text.matchAll(/\{[^{}]*\}/g)].some((brace) => escapedLineBreak.test(brace[0]))

export const classifyGcode = (
    script: string,
    macros: KioskMacros = emptyMacros,
    depth: number = 0,
    path: string[] = []
): KioskAction[] => {
    const found = new Set<KioskAction>()
    const guardAll = (): void => unclassified().forEach((action) => found.add(action))

    // The command word of one statement. A word that is a template, or a shell command, is guarded by every action. A
    // template in a parameter (M104 S{params.T}, SET_PIN ... VALUE={params.V}) does not reach here: the command is still
    // known, and the parameters only feed values into it.
    const classifyWord = (command: string, text: string): void => {
        if (command.includes('{') || shellWord.test(command) || macros.shell.includes(command)) {
            guardAll()
            return
        }

        const original = hasOwn(macros.renamed, command) ? macros.renamed[command] : command
        if (hasOwn(gcodeActions, original)) gcodeActions[original].forEach((action) => found.add(action))
        if (hasOwn(gcodeActions, command)) gcodeActions[command].forEach((action) => found.add(action))

        // UPDATE_DELAYED_GCODE runs the body of the delayed gcode it names, and only then. Without a readable body, what
        // it runs is not known.
        const delayed = command === DELAYED_KEY.trim()
        const key = delayed ? delayedKey(text) : command
        if (key !== null && hasOwn(macros.bodies, key)) {
            if (path.includes(key)) return

            // A chain deeper than the limit is not followed, so what it runs is unknown and is guarded by every action
            if (depth >= MACRO_DEPTH_LIMIT) {
                guardAll()
                return
            }

            classifyGcode(macros.bodies[key], macros, depth + 1, [...path, key]).forEach((action) => found.add(action))
            return
        }
        if (delayed) {
            guardAll()
            return
        }

        // A word that is not known: a macro the configuration does not hold (the cache starts empty until the
        // configuration has loaded), a typo, or a command of an extension. What it runs is not known, so it is guarded
        // by every action. Renamed macros, the gcodeActions above and the listed commands are known and not guarded.
        const known =
            hasOwn(macros.renamed, command) || hasOwn(gcodeActions, command) || isKnownCommand(command, macros.loaded)
        if (!known) guardAll()
    }

    script.split('\n').forEach((raw) => {
        // Every remote call on the line is read. One the table does not list is not known to be harmless, so it is
        // guarded by every action, the same as an unlisted request.
        const remoteCalls = raw.match(/action_call_remote_method\([^)]*\)/gi) ?? []
        remoteCalls.forEach((call) => {
            const name = /^action_call_remote_method\(\s*["'](\w+)["']/i.exec(call)
            if (name && hasOwn(remoteMethodActions, name[1])) {
                remoteMethodActions[name[1]].forEach((action) => found.add(action))
            } else {
                guardAll()
            }
        })

        // Only a resolved remote call is removed. A remote call left in any other form is unresolved.
        const stripped = raw.replace(/\{\s*action_call_remote_method\([^)]*\)\s*\}/gi, ' ')
        if (/action_call_remote_method/i.test(stripped) || runsCode(stripped) || hasEscapedLineBreak(stripped)) {
            guardAll()
            return
        }

        const line = stripped.replace(/^\s*N\d+\s+/i, '').replace(/\*\d+\s*$/, '')
        lineStartWords(line).forEach(({ word, text }) => classifyWord(word, text))
    })

    return kioskActions.filter((action) => found.has(action))
}

export const classifyRequest = (method: string, params: unknown, macros: KioskMacros = emptyMacros): KioskAction[] => {
    const fields = isObject(params) ? params : {}
    if (method === 'printer.gcode.script') {
        return typeof fields.script === 'string' ? classifyGcode(fields.script, macros) : unclassified()
    }
    if (hasOwn(guardedRequests, method)) return guardedRequests[method](fields)
    if (hasOwn(unguardedRequests, method)) return []

    const prefix = Object.keys(guardedRequestPrefixes).find((entry) => method.startsWith(entry))

    return prefix === undefined ? unclassified() : guardedRequestPrefixes[prefix](fields)
}

export const isRequestKnown = (method: string): boolean => {
    return (
        hasOwn(guardedRequests, method) ||
        hasOwn(unguardedRequests, method) ||
        Object.keys(guardedRequestPrefixes).some((entry) => method.startsWith(entry))
    )
}

const FILES_PATH = '/server/files/'
const DIRECTORY_PATH = '/server/files/directory'
const DEVICE_POWER_PATH = '/machine/device_power/device'
const httpWrites = ['POST', 'DELETE', 'PUT', 'PATCH']

export const httpRequestMethod = (verb: string, path: string): string | null => {
    const upper = verb.toUpperCase()
    if (!httpWrites.includes(upper)) return null

    const clean = path.split(/[?#]/)[0].replace(/\/+$/, '')
    if (upper === 'DELETE' && clean === DIRECTORY_PATH) return 'server.files.delete_directory'
    if (upper === 'DELETE' && clean.startsWith(FILES_PATH)) return 'server.files.delete_file'
    if (upper === 'POST' && clean === DIRECTORY_PATH) return 'server.files.post_directory'
    // the http path differs from the websocket method name, which is what the table classifies
    if (upper === 'POST' && clean === DEVICE_POWER_PATH) return 'machine.device_power.post_device'

    return clean.replace(/^\/+/, '').replace(/\//g, '.')
}

export const classifyHttpRequest = (
    verb: string,
    path: string,
    fields: Record<string, unknown>,
    macros: KioskMacros = emptyMacros
): KioskAction[] => {
    const method = httpRequestMethod(verb, path)
    if (method === null) return []

    const clean = path.split(/[?#]/)[0]
    const params =
        method === 'server.files.delete_file' && clean !== DIRECTORY_PATH
            ? { ...fields, path: decodeURIComponent(clean.slice(FILES_PATH.length)) }
            : fields

    return classifyRequest(method, params, macros)
}

export const combinedActionRule = (
    actions: KioskAction[],
    settings: KioskSettings,
    granted: KioskAction[] = []
): { rule: KioskActionRule; action: KioskAction | null } => {
    const rules = actions.map((action) => ({ action, rule: effectiveActionRule(action, settings) }))
    const blocked = rules.find((entry) => entry.rule === 'block')
    if (blocked) return blocked

    const needsPin = rules.find((entry) => entry.rule === 'pin' && !granted.includes(entry.action))

    return needsPin ?? { rule: 'allow', action: null }
}

const isPageExposed = (page: string, hiddenPages: string[]): boolean => {
    return page === KIOSK_HOME_PAGE || !hiddenPages.includes(page)
}

export const resolveBottomBar = (chosen: string[], availablePages: string[], hiddenPages: string[]): string[] => {
    const pages = chosen.filter(
        (page, index) =>
            chosen.indexOf(page) === index && availablePages.includes(page) && isPageExposed(page, hiddenPages)
    )
    if (!pages.includes(KIOSK_HOME_PAGE)) pages.unshift(KIOSK_HOME_PAGE)

    return pages.slice(0, BOTTOM_BAR_MAX)
}

export const resolveMorePages = (bottomBar: string[], availablePages: string[], hiddenPages: string[]): string[] => {
    return availablePages.filter((page) => !bottomBar.includes(page) && isPageExposed(page, hiddenPages))
}

export const routeRule = (routeName: string | null | undefined, settings: KioskSettings): KioskActionRule => {
    if (!routeName) return 'allow'
    if (!isPageExposed(routeName, settings.hiddenPages)) return 'block'
    if (routeName === KIOSK_CONFIG_PAGE) return effectiveActionRule('configEdit', settings)

    return 'allow'
}

const SHELL_HOME_PAGE = 'home'
const SHELL_SETTINGS_PAGE = 'settings'
const SHELL_CONFIG_TAB = 'machine/config'

const pageHasTabs = (page: string): boolean => {
    return (shellPages.find((entry) => entry.id === page)?.tabs.length ?? 0) > 0
}

export const shellLocationRule = (
    location: { page: string; tab: string | null },
    settings: KioskSettings
): KioskActionRule => {
    if (location.page === SHELL_HOME_PAGE) return 'allow'
    if (location.page === SHELL_SETTINGS_PAGE) return effectiveActionRule('settings', settings)
    if (settings.hiddenShell.includes(location.page)) return 'block'
    if (location.tab === null) return pageHasTabs(location.page) ? 'block' : 'allow'

    const tab = `${location.page}/${location.tab}`
    if (settings.hiddenShell.includes(tab)) return 'block'
    if (tab === SHELL_CONFIG_TAB) return effectiveActionRule('configEdit', settings)

    return 'allow'
}

export const shellLockKey = (location: { page: string; tab: string | null }): string => {
    return location.page === SHELL_SETTINGS_PAGE ? location.page : `${location.page}/${location.tab}`
}

export const exposedShellPages = (
    locations: { page: string; tab: string | null }[],
    settings: KioskSettings
): string[] => {
    return locations.filter((location) => shellLocationRule(location, settings) !== 'block').map((entry) => entry.page)
}

export const hiddenShellTabs = (settings: KioskSettings): string[] => {
    const hidden = settings.hiddenShell.filter((entry) => entry.includes('/'))
    if (effectiveActionRule('configEdit', settings) === 'block') hidden.push(SHELL_CONFIG_TAB)

    return hidden
}

export const canRecoverOnSmallScreen = (settings: KioskSettings): boolean => settings.smallScreens !== 'apply'

export const onDemandPanels = ['webcam', 'temperature', 'miniconsole', 'print-hero']

export const onDemandPanelRenders = (
    name: string,
    state: { klipperReady: boolean; klipperConnected: boolean; heroVisible: boolean }
): boolean => {
    if (name === 'temperature') return state.klipperReady
    if (name === 'miniconsole') return state.klipperConnected
    if (name === 'print-hero') return state.heroVisible

    return true
}

export const kioskPanelSequence = (columns: string[][], hiddenPanels: string[]): string[] => {
    const rows = Math.max(0, ...columns.map((column) => column.length))
    const readingOrder = Array.from({ length: rows }, (_, row) => columns.map((column) => column[row])).flat()
    const panels = readingOrder.filter(
        (name) => name !== undefined && name !== KIOSK_STATUS_PANEL && !hiddenPanels.includes(name)
    )

    return [KIOSK_STATUS_PANEL, ...panels]
}

const statePanels: Record<DashboardLayoutState, string | null> = {
    idle: null,
    printing: 'print-hero',
    error: KIOSK_STATUS_PANEL,
}

export const resolveOpenPanel = (
    chosen: string | null,
    sequence: string[],
    layoutState: DashboardLayoutState
): string => {
    if (chosen !== null && sequence.includes(chosen)) return chosen

    const preferred = statePanels[layoutState]

    return preferred !== null && sequence.includes(preferred) ? preferred : sequence[0]
}

export const swipeDirection = (movement: { dx: number; dy: number }): 'next' | 'previous' | null => {
    const distance = Math.abs(movement.dx)
    if (distance < SWIPE_MIN_DISTANCE) return null
    if (Math.abs(movement.dy) > distance * SWIPE_MAX_SLOPE) return null

    return movement.dx < 0 ? 'next' : 'previous'
}
