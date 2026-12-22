# Redesigned shell, Home page and compact layout

## Purpose

The classic Mainsail interface is a dashboard of panels plus one page per area. The redesigned shell groups the same
functions by what a person wants to do (print something, tune, fix a problem) and makes Home show what matters for the
printer state right now. The classic interface still exists and is one setting away.

## The three interfaces

`uiSettings.interfaceShell` takes `new` (the default, `DEFAULT_INTERFACE_SHELL`), `helm` or `classic`
(`resolveInterfaceShell` in `src/plugins/shellNavigation.ts`; any other stored value reads as `new`).

- **Only that setting chooses the interface.** The code comment on `resolveInterfaceShell` says no screen width forces
  Classic: phones get `new` in its compact layout. `cypress/demo/redesigned-shell.cy.ts` checks this ("uses the new
  interface on phone-width screens as well", "keeps the classic interface on phone-width screens when it is chosen").
- `new` and `helm` share the shell tokens, styles and page content (`usesShellStyles`). Helm differs in navigation and in
  its print screen: see [helm.md](helm.md).
- `App.vue` mounts `TheShell` (`src/components/shell/TheShell.vue`) for `new` and `helm`, and the classic top bar,
  sidebar and pages for `classic`.
- The command palette offers "switch to classic" / "switch to new". From Helm it counts as `new`
  (`commandPaletteBus.switchableShell` in `App.vue`). See [command-palette.md](command-palette.md).
- An address of the new shell sent to a classic install maps to the matching classic page (`classicPathFor`), and an old
  classic address opens at its new place (`legacyPaths` in `shellPages`).

## Pages and tabs

Defined in `shellPages` (`src/plugins/shellNavigation.ts`). Labels come from `Shell.Pages` in `src/locales/en.json`.

| Page (id)  | Path        | Label in English   | Tabs                                                                                                              |
| ---------- | ----------- | ------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `home`     | `/`         | Home               | none                                                                                                              |
| `print`    | `/print`    | Print something    | `files`, `queue` (needs `job_queue`), `preview`                                                                   |
| `tune`     | `/tune`     | Tune and calibrate | `move`, `extruder`, `bed-level`, `heater-tuning`, `resonance`, `limits`, `macros`                                 |
| `fix`      | `/fix`      | Fix a problem      | `status`, `console`, `logs`                                                                                       |
| `machine`  | `/machine`  | Machine and files  | `config`, `updates` (`update_manager`), `system`, `outputs`, `history`, `timelapse`, `cameras`, `printers` (farm) |
| `settings` | `/settings` | Settings           | the 19 names in `settingsTabNames` plus the shell-only `home`                                                     |

A tab is only offered when the printer has what it needs (`isShellTabAvailable`: Moonraker component, Klipper object,
registered directory, or the printer farm). An address that names a tab the printer does not offer opens the first
offered tab (`resolveShellLocation`). Several tabs are split into sections (`move`: `move`, `goto`, `first-layer`).
The kiosk setting `hiddenShell` can hide tabs in touch mode ([kiosk-touch-mode.md](kiosk-touch-mode.md)).

Reaching a feature is budgeted: `shellFeatures` lists each feature with its page, tab and number of steps,
`MAX_FEATURE_CLICKS = 3`. `tests/plugins/shellNavigation.spec.ts` checks that no listed feature needs more clicks, and
`cypress/demo/redesigned-shell.cy.ts` ("three clicks to any feature") reaches features in the running app.

## Home

`resolveShellHomeState` (`src/plugins/shellStatus.ts`) gives Home one of five states from the Klipper state, the print
state and whether a file is loaded: `idle`, `printing`, `paused`, `finished` (print complete or cancelled), `error`
(Klipper not ready, or a failed print). The headline text comes from `resolveShellHeadline`.

The default blocks per state (`homeSections` in `shellNavigation.ts`, and `defaultHomeArrangement` in
`src/plugins/shellHomeLayout.ts`, which the arrangement can be changed from: see [layouts.md](layouts.md)):

| State                  | Three columns by default                                             |
| ---------------------- | -------------------------------------------------------------------- |
| `idle`                 | Start a print / Get ready / Camera, Spool, Last print                |
| `printing`, `finished` | This print / Camera and Console as tabs / Heat, Spool, What happened |
| `error`                | What went wrong / Console and Camera as tabs / Heat, What happened   |

What the page offers, as covered by `cypress/demo/redesigned-shell.cy.ts` ("Redesigned shell: Home"): start a print from
the recent files, upload a file and be offered to print it (also after leaving Home), print the last print again, ask
before cancelling a running print, preheat with a preset and home from Get ready, open speed and flow without leaving
Home, and show how the time of the print was spent. Under a running print a row of actions
(`defaultWhileActions`: nudge, speed, filament, queue; the others are `temperatures`, `macros`, `limits`, `console`)
jumps to the matching tab through `whileActionTargets`.

In the `error` state the error explainer shows (see [notifications.md](notifications.md)).

## Spool tracker

A built-in estimate of the filament left, used when neither Spoolman nor a multi-material unit reports a spool
(`SpoolSource` is `spoolman`, `builtin` or `none` in `src/plugins/spoolTracker.ts`).

- Settings: `spoolTracker` = `enabled` (default `true`), `name`, `material` (default `PLA`), `sizeGrams` (default 1000),
  `loadedAt`, `usedLength`, `lastJobId`, `baselineLength`.
- `TheShell.vue` writes `usedLength` and `lastJobId` back to the settings when they change and the source is `builtin`
  and a spool has been loaded, so the estimate does not depend on how much history is loaded.
- Tests: `tests/plugins/spoolTracker.spec.ts`; `cypress/demo/redesigned-shell.cy.ts` ("Redesigned shell: spool
  tracker", six tests: invites the user to say when a spool was loaded, adds up the prints since, stores the usage, says
  whether the spool is enough for the running print, starts again from a full spool, can be switched off).

## Compact layout (small screens)

- `resolveShellLayout` returns `compact` when the width is below `SHELL_MIN_WIDTH` (960 px) or touch mode is active
  ([kiosk-touch-mode.md](kiosk-touch-mode.md)); otherwise `wide`.
- In `new` the compact layout puts the six pages in a bottom bar, shows the columns of a page one at a time through the
  section bar (`ShellSections.vue`), and moves between sections with a swipe, also into the next tab. A swipe on the jog
  pad does not change the section. The emergency stop stays on every page. The root element gets the class
  `shell-compact`.
- Helm keeps its own small-screen layout and does not use the compact rules of `new` (`TheShell.vue`: `compactShell`
  is `!helm && shellCompact`).
- Vuetify's breakpoints are set to the Vuetify 2 values so layouts did not shift in the migration:
  `thresholds: { xs: 0, sm: 600, md: 960, lg: 1264, xl: 1904, xxl: 2560 }` and `mobileBreakpoint: 768` in
  `src/plugins/vuetify.ts`. The shell's own 960 px limit is `SHELL_MIN_WIDTH`.
- Known limit: the visual rules assume the sizes in the demo tests; real touch feel is not covered
  ([helm.md](helm.md) lists the manual checklist).

## Code

| What                                     | Where                                                                                                                                                                |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shell, rail, section bar                 | `src/components/shell/TheShell.vue`, `ShellRail.vue`, `ShellSections.vue`, `ShellTabs.vue`                                                                           |
| Pages                                    | `ShellHomePage.vue`, `ShellPrintPage.vue`, `ShellTunePage.vue`, `ShellFixPage.vue`, `ShellMachinePage.vue`, `ShellSettingsPage.vue` (all in `src/components/shell/`) |
| Home states and blocks                   | `ShellHomeIdle.vue`, `ShellHomePrint.vue`, `ShellHomeError.vue`, `src/components/shell/home/`                                                                        |
| Navigation model, features, click budget | `src/plugins/shellNavigation.ts`                                                                                                                                     |
| State, headlines, heat status            | `src/plugins/shellStatus.ts`                                                                                                                                         |
| Upload and print from anywhere           | `src/plugins/shellUpload.ts`, `TheShell.vue`                                                                                                                         |
| Settings tabs of the shell               | `src/components/shell/settingsTabs.ts`, `src/components/settings/SettingsHomeTab.vue`                                                                                |

## Tests

- Unit: `tests/plugins/shellNavigation.spec.ts`, `shellStatus.spec.ts`, `spoolTracker.spec.ts`, `mediaQuery.spec.ts`.
- Demo (`demo/demo.sh test`): `cypress/demo/redesigned-shell.cy.ts` (37 `it` calls in 6 groups: navigation, nothing
  scrolls, three clicks to any feature, Home, spool tracker, interface switch) and `cypress/demo/compact-shell.cy.ts`
  (15: layout, nothing scrolls, touch mode and the operator view).
- Visual: `cypress/demo/visual-baseline.cy.ts` (screenshots only, see [demo-and-tests.md](demo-and-tests.md)).

## Known limits

- The "nothing scrolls" tests cover the window sizes and states listed in the specs; other sizes are not tested.
- The block heights used to decide whether an arrangement fits are fixed numbers measured for a 1280x720 reference
  window (`HOME_REFERENCE_WINDOW`), not measured at run time. Tab widths are an estimate from English label lengths
  with a 30 % margin (`HOME_LOCALE_MARGIN`).
