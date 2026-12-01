#!/usr/bin/env node
// Checks that the area phases of the Vue 3 migration (plan 3.6, B2-B10) own disjoint file sets that together cover
// every .vue/.ts/.css/.scss file in src/ that B1 does not own. Fails on a file that two phases own, and lists files
// that no phase owns.
//   node scripts/vue3-ready/check-overlap.mjs [--unowned]
import { execFileSync } from 'node:child_process'
import { globToRegExp } from './globs.mjs'

export const PHASES = {
    B1: [
        'src/main.ts',
        'src/App.vue',
        'src/polyfills.ts',
        'src/plugins/**',
        'src/store/**',
        'src/routes/**',
        'src/types/**',
        'src/directives/**',
        'src/components/mixins/**',
        'src/locales/**',
    ],
    B2: ['src/components/ui/**', 'src/components/inputs/**'],
    B3: [
        'src/components/panels/{Machine,Heightmap,ToolheadControls,Extruder,Spoolman}/**',
        'src/components/panels/{ExtruderControlPanel,ToolheadControlPanel,MachineSettingsPanel,SpoolmanPanel,KlippyStatePanel,MinSettingsPanel}.vue',
        'src/components/dialogs/{Devices,Heightmap,Spoolman,Emergency}*.vue',
        'src/pages/{Machine,Heightmap}.vue',
    ],
    B4: [
        'src/components/panels/{Mmu,Afc}/**',
        'src/components/panels/{MmuPanel,AfcPanel}.vue',
        'src/components/dialogs/{Mmu,Afc}*.vue',
    ],
    B5: [
        'src/components/panels/{Gcodefiles,Status,PrintHero,History,Timelapse}/**',
        'src/components/panels/{GcodefilesPanel,HistoryListPanel,HistoryStatisticsPanel,JobqueuePanel,StatusPanel,PrintHeroPanel}.vue',
        'src/components/dialogs/{Start,History,Gcodefiles,Timelapse,Jobqueue,Add,Confirmation}*.vue',
        'src/pages/{Files,History,Timelapse}.vue',
    ],
    B6: [
        'src/components/panels/{Temperature,Miscellaneous}/**',
        'src/components/panels/{TemperaturePanel,MiscellaneousPanel,LedEffectsPanel,MacrogroupPanel,MacrosPanel,MiniconsolePanel,WebcamPanel,FarmPrinterPanel}.vue',
        'src/components/dialogs/{Macro,Miscellaneous,The,About}*.vue',
    ],
    B7: ['src/components/settings/**'],
    B8: [
        'src/components/shell/**',
        'src/components/helm/**',
        'src/components/The*.vue',
        'src/components/notifications/**',
        // added in B1: directories that appeared after the plan was written
        'src/components/kiosk/**',
        'src/components/commandPalette/**',
    ],
    B9: [
        'src/pages/{Dashboard,Console,Farm,Viewer,Webcam,PageNotFound}.vue',
        'src/components/webcams/**',
        'src/components/charts/**',
        'src/components/console/**',
        'src/components/gcodeviewer/**',
        // added in B1: the dashboard grid and named layouts, next to pages/Dashboard.vue
        'src/components/dashboard/**',
        'src/components/layouts/**',
    ],
    B10: ['src/assets/styles/**'],
}

export function owners(files, phases = PHASES) {
    const compiled = Object.entries(phases).map(([id, globs]) => [id, globs.map(globToRegExp)])
    const result = new Map()
    for (const file of files) {
        result.set(
            file,
            compiled.filter(([, res]) => res.some((re) => re.test(file))).map(([id]) => id)
        )
    }
    return result
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())
if (isMain) {
    const files = execFileSync('git', ['ls-files', 'src'], { encoding: 'utf8' })
        .split('\n')
        .filter((file) => /\.(vue|ts|css|scss)$/.test(file))
    const map = owners(files)
    const doubles = [...map].filter(([, ids]) => ids.length > 1)
    const unowned = [...map].filter(([, ids]) => ids.length === 0)

    for (const [file, ids] of doubles) console.error(`owned twice: ${file} (${ids.join(', ')})`)
    if (process.argv.includes('--unowned')) for (const [file] of unowned) console.log(`unowned: ${file}`)
    console.log(`${files.length} files, ${doubles.length} owned twice, ${unowned.length} owned by no phase`)
    process.exit(doubles.length ? 1 : 0)
}
