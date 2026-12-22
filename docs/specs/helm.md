# Helm interface and the device checklist

## Purpose

Helm is the third interface (`uiSettings.interfaceShell = 'helm'`, labelled "Helm" in the settings). It has the pages
of the new interface ([shell-and-home.md](shell-and-home.md)) but a top bar that keeps the print progress in view on every
page, a dock of five pages, and its own layout and print screen for small landscape displays (a 5 in or 3.5 in
touchscreen on a printer). Helm and the new interface share tokens, styles and page content (`usesShellStyles`).

## Behaviour

- **Top bar** (`HelmBar.vue`, a `<header>`): printer name and printer selector (when several printers are configured), a
  job chip while a print runs or is paused (state text and progress, a link to Home, `data-helm="job"`) with a progress
  bar (`showJob`: Klipper ready and the Home state `printing` or `paused`), the dock of pages, the command palette button, the notification menu, the light/dark toggle, the corner menu, and the
  emergency stop. At narrow widths the dock is fixed to the bottom of the screen.
- **Dock** (`helmDockPages`): `home`, `print`, `tune`, `fix`, `machine`. Settings is a gear at the far end of the bar,
  not in the dock. The `shellNavigation.ts` comment gives the reason: the rarely used Machine page goes last.
- **Narrow screens** (width below 960 px): a page shows one of its columns at a time, with one tab per column
  (`HelmSections.vue`, `Helm.Sections.Label`). A swipe of at least 60 px on the content changes the column; a swipe on
  the tab row scrolls the tabs and does not change the column (`SWIPE_DISTANCE`, `SWIPE_TILT`; the checklist item
  covers the tab-row part). Every section tab has a name (Cypress: "gives every section tab a name and shows only the
  column the tab picks").
- **Print screen.** On a small landscape display (width below 960 px **and** landscape) while on Home during a print,
  a pause or a finished print, `TheShell.vue` shows `HelmPrintScreen.vue` instead of Home (`showPrintScreen`). It shows:
  - the progress card and a model preview that fills in from the bottom as layers print (`helmPreviewReveal`, share of
    layers printed, 0 to 100) using the smallest sharp thumbnail of the file, or the largest one there is
    (`pickHelmThumbnail`, sharp means a width of at least 200 px);
  - **four speed modes** instead of a slider (`helmSpeedModes`): Quiet 70 %, Normal 100 %, Fast 125 %, Max 160 %. Choosing
    one sends `M220 S<percent>` (`helmSpeedScript`). The active mode is the one within 0.5 % of Klipper's speed factor;
    if someone set another value, no mode is selected;
  - **toggles for what the printer has** (`resolveHelmToggles`, from the names of Klipper objects, nothing is offered that
    the printer lacks): the part cooling fan (`fan`: `M106 S255` / `M107`), a light (an `output_pin` whose name contains
    "light", "lamp" or the whole word "led", and does not contain enable, psu, power, relay, motor, stepper, heater,
    pump, supply or ssr: `SET_PIN`), a chamber fan (a `fan_generic` whose name contains chamber, exhaust or filter:
    `SET_FAN_SPEED`). The toggle shows the real state (`isHelmToggleOn`);
  - Pause and Resume, and Cancel. Cancel asks for confirmation while printing; while paused it asks only if "confirm on
    cancel" (`uiSettings.confirmOnCancelJob`) is on (`HelmPrintScreen.vue`, `cancelJob`);
  - a finished print says "Print finished" and offers Print it again; a cancelled print says "Print cancelled"
    (`Helm.Print.Finished`, `Helm.Print.Cancelled`).
- **Switching.** Settings > UI settings > Interface, the command palette, or `demo/demo.sh helm`.

## Settings keys

`uiSettings.interfaceShell`. Helm adds no keys of its own. It reads `uiSettings.confirmOnCancelJob`,
`uiSettings.confirmOnEmergencyStop` (the bar's stop asks first when this is on) and the shell theme tokens `uiSettings.shellTokens` ([theming.md](theming.md)).

## Code

`src/components/helm/` (`HelmBar.vue`, `HelmSections.vue`, `HelmPrintScreen.vue`, `HelmModelPreview.vue`),
`src/plugins/helmPrint.ts`, `src/plugins/shellNavigation.ts` (`helmDockPages`, `resolveInterfaceShell`), the
`.shell--helm` rules in `src/assets/styles/shell.css`, `src/components/shell/TheShell.vue`.

## Tests

- Unit: `tests/plugins/helmPrint.spec.ts` (19 `it`).
- Demo: `cypress/demo/helm-narrow.cy.ts` (7 `it`): section tabs at 390x844, every destination from the bottom bar, the
  layout changes when the window grows back to 1280x720, the print screen with four speed modes and Pause above the dock on
  a 5 in display (800x480), Pause and Cancel above the dock on a 3.5 in display (480x320) on the Progress and Preview
  tabs, a finished print stays visible even when the Controls tab was open, and the toggles match the printer's object
  names.

## The device checklist

`docs/helm-device-checklist.md` is a manual list to run on each printer's real touchscreen before calling the narrow-screen
and print layouts done. The browser tests use the demo printer and emulated sizes, so they cannot show touch feel,
glare or behaviour under load. The list has the sections Setup (including checking the browser against the floor),
Layout, Touch, Print screen (5 in and 3.5 in), Rotation and resize, Colour themes, and a Results table (printer, screen,
browser, date, pass or fail).

**The Results table is empty in the repository: no device run is recorded, so none of the behaviour above is verified on
hardware.**

Browser floor for such screens: Safari 15.4 / iOS 15.4 or newer, or one of the last 10 Chrome or last 5 Firefox
versions (`browserslist`); older kiosk browsers are untested. Safari below 16.5.2 also shows the "Outdated Browser"
notification ([README.md](README.md#browser-floor)).

## Known limits

- The print screen needs width below 960 px and landscape; a portrait phone gets the narrow layout of Helm but not the
  print screen.
- The class and flag named `kiosk` in `TheShell.vue` (`shell--kiosk`) mean this small landscape layout. They are **not**
  the touch mode of [kiosk-touch-mode.md](kiosk-touch-mode.md), although the names are alike.
- The light detection is a name heuristic. A pin that controls a light but is not named like one is not offered.
