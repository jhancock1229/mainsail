# Print hero panel

## Purpose

While a print runs, the classic dashboard puts the numbers people look at (progress, time left, finish time, layer, speed,
flow, filament) in one large panel with the camera or the model picture behind them, and a timeline of what happened
during the print. It replaces the need to read several smaller panels.

The new interface has its own Home blocks for the same job ("This print", "What happened"; see
[shell-and-home.md](shell-and-home.md)). This page is about the panel named `print-hero` of the classic dashboard.

## Behaviour

- **Visible when** Klipper is ready, a file is loaded, and the print state is `printing`, `paused`, `complete`, `cancelled`
  or `error` (`isPrintHeroVisible`). With no print it renders nothing. It stays after the print has ended until the print
  stats are cleared, and disappears when Klipper shuts down because the print data is stale then.
- **Numbers** (`printHeroMetrics`): `progress`, `remaining`, `eta`, `layer`, `speed`, `flow`, `filament`, `elapsed`. The
  default selection is the first seven (not `elapsed`). After a print has ended only `progress`, `layer`, `filament` and
  `elapsed` are shown (`getVisiblePrintHeroMetrics`).
- **Controls**: pause, resume and cancel from the panel.
- **Backdrop** (`printHeroBackdrops`): `webcam` (default), `thumbnail` or `none`. The webcam is used when one is available,
  otherwise the largest G-code thumbnail that is at least `thumbnailBigMin` (128) wide, otherwise nothing
  (`resolvePrintHeroBackdrop`, `getPrintHeroThumbnailPath`). While a print runs and the hero shows the webcam picture, the
  derived printing layout hides the webcam panel so the camera is not streamed twice (`getPrintHeroShowsWebcam` in
  `src/store/gui/getters.ts`: exactly one webcam is configured, the backdrop is `webcam` and the hero is visible in the
  idle layout; `deriveStateLayout`). The hero keeps showing the picture when the webcam panel is collapsed.
- **Timeline** (`PrintHeroTimeline.vue`, `src/plugins/printTimeline.ts`): events `warmup`, `started`, `first-layer`,
  `milestone` (25, 50 and 75 percent), `paused`, `resumed`, `complete`, `cancelled`, `error`, and phases `warmup`,
  `printing`, `paused`. It is recorded in memory from app start (`startPrintTimelineRecording` in `src/main.ts`), so it
  also records while another page is open, survives a short loss of connection, and is **rebuilt with approximate times**
  when the page is opened in the middle of a print (`approximate` on the event) or during a pause. A pause caused by a
  timelapse frame is not recorded as a pause. The timeline is not stored: a reload during a print rebuilds it.
- **Status panel**: while the hero is showing the print, the classic status panel is simplified (setting
  `simplifyStatusPanel`) and left alone otherwise (`shouldSimplifyStatusPanel`: setting on, the hero is in the layout, and
  the hero is visible).
- **Placement.** `print-hero` is one of the dashboard panels (`allDashboardPanels` in `src/store/variables.ts`). It is in the
  default tablet and desktop first column and in widescreen column 2, appears at the top while printing in the state layout
  ([layouts.md](layouts.md)) and can be hidden in the dashboard settings like any other panel. A layout saved before the panel
  existed still gets it on top when a print ends (demo: "stays on top when the print ends, also with a layout saved before
  the panel existed").
- **Settings** (`PrintHeroSettings.vue`, in the panel's settings): the numbers shown, the backdrop, whether the timeline is
  shown, and whether the status panel is simplified.

## Settings keys

`view.printHero` (`src/store/gui/types.ts`, resolved by `resolvePrintHeroSettings`, which ignores invalid values):

| Key                   | Values                                              | Default                                                  |
| --------------------- | --------------------------------------------------- | -------------------------------------------------------- |
| `metrics`             | any of the eight numbers, kept in their fixed order | `progress, remaining, eta, layer, speed, flow, filament` |
| `backdrop`            | `webcam`, `thumbnail`, `none`                       | `webcam`                                                 |
| `showTimeline`        | boolean                                             | `true`                                                   |
| `simplifyStatusPanel` | boolean                                             | `true`                                                   |

The panel can be expanded or compacted with `dashboard.panelDensity['print-hero']` (see [layouts.md](layouts.md)).

## Code

`src/plugins/printHero.ts` (settings, visibility, formatting, flow), `src/plugins/printTimeline.ts`,
`src/components/panels/PrintHeroPanel.vue`, `src/components/panels/PrintHero/PrintHeroSettings.vue`,
`PrintHeroTimeline.vue`, `src/components/mixins/printHeroStatus.ts`.

## Tests

`tests/plugins/printHero.spec.ts` (34 `it`), `tests/plugins/printTimeline.spec.ts` (33), `cypress/demo/print-hero.cy.ts` (17
`it`): renders nothing while idle, appears below the status panel when a print starts, pauses, resumes and cancels from the
panel, records the phases, rebuilds the timeline mid-print and mid-pause, stays after the print has finished, records on
other pages, keeps the timeline through a short connection loss, replaces the webcam panel, stays on top after the end,
disappears at a Klipper shutdown, lets the user choose numbers, backdrop and timeline, simplifies the status panel, can be
hidden. Use `demo/demo.sh quickprint|pause|finish|fail` to see each state.

## Known limits

- The timeline is kept in memory only; a history of earlier prints is not part of it.
- Volumetric flow (`calcVolumetricFlow`) is computed from the filament diameter and the extruder velocity, and is `0`
  when the velocity is unknown.
