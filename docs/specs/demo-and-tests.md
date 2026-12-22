# Demo printer, Cypress demo suites and the visual baseline

## Purpose

Try interface changes and run browser tests without a printer. `demo/mock-moonraker.mjs` pretends to be Moonraker and
Klipper; `demo/demo.sh` starts it, controls it and runs the browser tests against it.

## The demo printer

- `demo/mock-moonraker.mjs` (Node, uses the `ws` package) answers the Moonraker WebSocket and the HTTP endpoints Mainsail
  uses, from `demo/fixture.json` (a printer state and canned responses). It has demo macros (`PARK_TOOLHEAD`,
  `PURGE_LINE`, `CLEAN_NOZZLE`, `CALIBRATE_BED_MESH`, `LIGHTS_ON`, `LIGHTS_OFF`, `MOTORS_OFF`, `ABORT_JOB`), demo files
  (the main one is `demo.gcode`), print history, a filament motion sensor named `runout_sensor`, a simulated print of
  600 s and 120 layers (`PRINT_SECONDS`, `TOTAL_LAYERS`) and a drawn webcam picture (`/demo/webcam.svg`).
- State is kept in `demo/.demo-db.json` (git-ignored), or not stored at all when `DEMO_DB_FILE=none`.
- Control endpoints, under `/demo/<command>[/<argument>]`:

| Command                                                                                         | Effect                                                                                           |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `print`, `quickprint`                                                                           | start a 10 minute print, or a 90 s print with a 20 s warm-up                                     |
| `pause`, `resume`, `finish`, `idle`                                                             | pause, resume, complete at once, cancel or recover to idle                                       |
| `fail [heater\|move-out-of-range\|must-home\|cold-extrude\|unknown]`                            | the print fails (Klipper keeps running), optionally with a specific message                      |
| `error [timer-too-close\|lost-communication\|thermistor\|heater\|mcu-connect\|config\|unknown]` | Klipper stops; without an argument it is an emergency stop                                       |
| `runout`, `frame`                                                                               | filament sensor runs empty (pauses a running print); take a timelapse frame                      |
| `reconnect`                                                                                     | drop the WebSocket connections so Mainsail reconnects                                            |
| `layouts [named\|legacy\|corrupt]`, `home-layouts [named\|corrupt]`                             | store example dashboard or Home layouts (reload afterwards)                                      |
| `classic`, `helm`, `spool`, `xss`                                                               | set the interface to classic or Helm, pretend a spool was loaded 12 days ago, store XSS payloads |
| `reset`, `status`                                                                               | fresh printer and default Mainsail settings; show Klipper and print state                        |
| `dbset?key=<key>&value=<json>`                                                                  | write one setting as another device would (used by the tests; not listed in `demo.sh`)           |
| `rpc-log`, `upload-log`, `gcode-log`                                                            | what the mock received (used by the tests)                                                       |

`demo/demo.sh up` starts the mock (port `DEMO_PORT`, default 7125) and the Vite dev server (`DEMO_UI_PORT`, default 8080)
pointed at it; stop with Ctrl+C. The other commands in the table are sent as HTTP requests to the mock by the same
script; `demo/demo.sh` with no or an unknown command prints its usage.

## `demo/demo.sh test`

Builds the app for the mock (`vite build --outDir dist-demo` with `VUE_APP_HOSTNAME=localhost` and `VUE_APP_PORT`), then
uses `start-server-and-test` to start the mock (default port 7135), serve the build with `vite preview` (default 4183)
and run `cypress run --config-file cypress.demo.config.ts`. Extra arguments go to Cypress, for example
`demo/demo.sh test --spec cypress/demo/theming.cy.ts`. The settings are not persisted (`DEMO_DB_FILE=none`).

`cypress.demo.config.ts`: spec pattern `cypress/demo/**/*.cy.ts`, viewport 1500 x 1100 (large enough for the wide
layouts), no video, the mock's address in `Cypress.env('demoUrl')`.

In CI the `demo` job of `.github/workflows/ci.yml` runs `demo/demo.sh test` and, if it fails, uploads
`cypress/screenshots` as the artifact `demo-test-screenshots`.

## The demo suites

18 spec files in `cypress/demo/` with 251 literal `it(` calls (several specs build tests in a loop, so more tests run;
the migration notes counted 298 demo tests at the end of Stage B, `docs/vue3-migration/STAGE-B-METRICS.md`).

| Spec                        | `it` | Feature page                                                                       |
| --------------------------- | ---- | ---------------------------------------------------------------------------------- |
| `redesigned-shell.cy.ts`    | 37   | [shell-and-home.md](shell-and-home.md)                                             |
| `compact-shell.cy.ts`       | 15   | [shell-and-home.md](shell-and-home.md), [kiosk-touch-mode.md](kiosk-touch-mode.md) |
| `home-layouts.cy.ts`        | 20   | [layouts.md](layouts.md)                                                           |
| `dashboard-layouts.cy.ts`   | 17   | [layouts.md](layouts.md)                                                           |
| `state-layouts.cy.ts`       | 6    | [layouts.md](layouts.md)                                                           |
| `kiosk.cy.ts`               | 19   | [kiosk-touch-mode.md](kiosk-touch-mode.md)                                         |
| `kiosk-guard.cy.ts`         | 19   | [kiosk-touch-mode.md](kiosk-touch-mode.md)                                         |
| `command-palette.cy.ts`     | 19   | [command-palette.md](command-palette.md)                                           |
| `helm-narrow.cy.ts`         | 7    | [helm.md](helm.md)                                                                 |
| `theming.cy.ts`             | 7    | [theming.md](theming.md)                                                           |
| `theming-shell.cy.ts`       | 10   | [theming.md](theming.md)                                                           |
| `mode-toggle.cy.ts`         | 5    | [theming.md](theming.md)                                                           |
| `notifications.cy.ts`       | 25   | [notifications.md](notifications.md)                                               |
| `print-hero.cy.ts`          | 17   | [print-hero.md](print-hero.md)                                                     |
| `temperature-cards.cy.ts`   | 14   | not specified here                                                                 |
| `runtime-regressions.cy.ts` | 6    | regressions of the Vue 3 migration (checks what was sent to the mock)              |
| `sanitise-html.cy.ts`       | 2    | not specified here                                                                 |
| `visual-baseline.cy.ts`     | 6    | see below                                                                          |

Shared helpers: `cypress/demo/support.ts` (`demo(command)`, `openShell`, `openDashboard`, touch emulation) and
`cypress/demo/selectors.ts`, the one place with Vuetify's class names (`sel.activeDialog`, `sel.activeMenu`, ...), so a
Vuetify change touches one file. There are no `data-cy` attributes; specs select by those classes, by Mainsail's own
classes and `data-*` attributes, and by text (`docs/vue3-migration/PLAN.md`).

There is one more browser spec outside the demo: `cypress/e2e/dashboard.cy.ts` (run in the `Cypress Tests` job, and by `npm test`) checks only that the page shows "Connecting to localhost".

## The visual baseline

`cypress/demo/visual-baseline.cy.ts` takes screenshots and asserts **nothing about the interface**. Per viewport, wide
(1500 x 1100) and narrow (600 x 900), it records six sets: every page of the new shell and its tabs (and, in the compact
layout, its sections), every settings tab of the new shell, the command palette in the new shell, the classic dashboard,
every tab of the classic settings dialog, and the classic command palette. Images go to `cypress/screenshots/<viewport>/`.

- **There is no image comparison.** Nothing in the repository compares a screenshot with an earlier one; a person
  compares the images. CI uploads `cypress/screenshots` only when the demo job fails (`if: failure()`), so a green run
  keeps no baseline images.
- The header comment of the spec still says it records the look "before the Vue 3 / Vuetify 3 migration, so that each
  migration phase can be compared against it". That is how it was used during the migration; it now runs on the
  migrated app. The comment is out of date.

## Unit tests (Vitest)

`npm run test:unit` runs `vitest run` over `tests/**/*.spec.ts` (default environment `node`; `vuetify` is inlined so its
CSS imports load, `vite.config.ts`). Where the pages above list a spec, the spec is under:

- `tests/plugins/` (one spec per plugin: `shellNavigation`, `shellStatus`, `shellHomeLayout`, `dashboardNamedLayouts`,
  `kiosk*`, `commandPalette`, `helmPrint`, theme specs, `printerEvents`, `errorExplainer`, `printHero`, ...),
- `tests/store/gui/` (layout writes and sync, Home layouts, kiosk, command palette, backup and restore),
- `tests/components/` and `tests/components/mixins/` (editor, widths, palette dialog, layout notices),
- `tests/scripts/browserFloor.spec.ts` (the browser-floor check), `tests/checks/` (the three source checks below).

## Other gates

Defined in `package.json` and `.github/workflows/` (the commands are repeated here only to place the tests above):

| Gate                                                                                        | Where it runs                          |
| ------------------------------------------------------------------------------------------- | -------------------------------------- |
| `npm run build`, `npm run check:browser-floor`                                              | `ci.yml` job `Build`                   |
| the Cypress e2e smoke test (`cypress-io/github-action` against `npm run preview`)           | `ci.yml` job `Cypress Tests`           |
| `npm run test:unit`                                                                         | `ci.yml` job `Vitest`                  |
| `npm run typecheck`, `npm run check:compile` (templates and locale strings)                 | `ci.yml` job `Typecheck`               |
| `demo/demo.sh test`                                                                         | `ci.yml` job `Demo Tests`              |
| `eslint --max-warnings 0 .`, `prettier --check .`, `check:vue2-classes`, `check:html-sinks` | `pr-checks.yml` job `Code style check` |

`npm run verify` runs lint, `check:vue2-classes`, `check:emits`, `check:html-sinks`, `format:check`, typecheck, unit tests
and the build. `npm run lint` is `eslint src` and does not look at `docs/`; Prettier (`format:check`) does check Markdown.

## Known limits

- The demo printer is a simulation: it has no real Klipper timing, no real heater behaviour and no real G-code
  execution. What it shows is what the interface does with these answers.
- Real touch devices are not covered: see the checklist in [helm.md](helm.md).
- Whether the full demo suite passes on `develop` was not run for these pages.
