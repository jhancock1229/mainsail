# Feature specifications

These pages describe the features that were added to or reworked in this fork of Mainsail and are merged on `develop`
(Vue 3.5, Vuetify 3, Vuex 4). Each page says what the feature is for, what the user sees, which settings it stores,
where the code lives, which tests cover it and what it cannot do.

Every statement was read from the code at `develop` (`e5467ca`). Where a statement could not be checked in the code,
the page marks it **unverified** or leaves it out. Nothing here was checked on a real printer or a real touchscreen
unless a page says so.

These pages are not contributor conventions. For how to write code in this repository, read
[AGENTS.md](../../AGENTS.md) and [agent_docs/](../../agent_docs/): the stack and store layout are in
[ARCHITECTURE.md](../../agent_docs/ARCHITECTURE.md), the component style in
[VUE_TYPESCRIPT.md](../../agent_docs/VUE_TYPESCRIPT.md), the UX rules in [UX_LAWS.md](../../agent_docs/UX_LAWS.md).
What changed for people who style Mainsail with `custom.css` is in
[docs/vue3-migration/RELEASE-NOTES.md](../vue3-migration/RELEASE-NOTES.md).

## Browser floor

- The oldest supported browser is **Safari 15.4 / iOS 15.4**. It is set in three places that agree: `build.target`
  `safari15.4` in `vite.config.ts`, `safari >= 15.4` and `ios_saf >= 15.4` in the `browserslist` of `package.json`, and
  the README ("Browser Support"). The other `browserslist` entries include the last 10 Chrome, the last 5 Firefox and the
  last 2 Opera major versions.
- `npm run check:browser-floor` (`scripts/browser-floor/check.mjs`, run in the `Build` job of `.github/workflows/ci.yml`)
  checks the finished `dist/` against that floor. It is tested by `tests/scripts/browserFloor.spec.ts`. The one polyfill
  is `AbortSignal.timeout` in `src/polyfills.ts`.
- **Outdated Browser**: a separate, softer threshold. `minBrowserVersions` in `src/store/variables.ts` is
  `[{ name: 'safari', version: '16.5.2' }]`. A Safari older than 16.5.2 gets a critical notification titled "Outdated
  Browser" (`getNotificationsBrowserWarnings` in `src/store/gui/notifications/getters.ts`). So Safari 15.4 to 16.5.1
  loads Mainsail but is told it is outdated. No other browser has a threshold.
- Pages that depend on the floor: [kiosk-touch-mode.md](kiosk-touch-mode.md) (touch screens), [helm.md](helm.md)
  (small kiosk browsers) and [demo-and-tests.md](demo-and-tests.md) (the check and its test).

## Status

"Tests" lists the spec files that cover the feature; the pages list individual spec names. Counts are the number of
literal `it(` calls in the file, so a spec that builds its tests in a loop runs more tests than it shows.

| Feature                                                   | Page                                       | Code                                                                                                                                       | Tests                                                                                                                                                                         | Notes                                                                                       |
| --------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Redesigned shell, Home page, spool tracker, compact shell | [shell-and-home.md](shell-and-home.md)     | `src/components/shell/`, `src/plugins/shellNavigation.ts`, `shellStatus.ts`, `spoolTracker.ts`                                             | `tests/plugins/shellNavigation`, `shellStatus`, `spoolTracker`; `cypress/demo/redesigned-shell`, `compact-shell`                                                              | The default interface. Classic stays available                                              |
| Home slot layouts, dashboard layouts, acknowledged writes | [layouts.md](layouts.md)                   | `src/plugins/shellHomeLayout.ts`, `dashboardNamedLayouts.ts`, `dashboardLayoutState.ts`, `src/store/gui/layoutSync.ts` and actions         | `tests/plugins/shellHomeLayout`, `dashboardNamedLayouts`, `dashboardLayoutState`; `tests/store/gui/layoutSync`, `layoutWrites`, `shellHome`; `cypress/demo/home-layouts` etc. | No live push between windows: a second window finds out on its next layout action or reload |
| Touch / kiosk mode, PIN, operator guard                   | [kiosk-touch-mode.md](kiosk-touch-mode.md) | `src/plugins/kiosk.ts`, `kioskSession.ts`, `kioskGuard.ts`, `src/components/TheKiosk.vue`, `src/components/kiosk/`                         | `tests/plugins/kiosk`, `kioskSession`, `kioskGuard`; `tests/store/gui/kiosk`; `cypress/demo/kiosk`, `kiosk-guard`                                                             | Client-side only; the PIN is not a security boundary (the UI says so)                       |
| Command palette                                           | [command-palette.md](command-palette.md)   | `src/plugins/commandPalette.ts`, `src/components/TheCommandPalette.vue`                                                                    | `tests/plugins/commandPalette`; `tests/components/TheCommandPalette`; `cypress/demo/command-palette`                                                                          | Off while touch mode is active                                                              |
| Helm interface and device checklist                       | [helm.md](helm.md)                         | `src/components/helm/`, `src/plugins/helmPrint.ts`                                                                                         | `tests/plugins/helmPrint`; `cypress/demo/helm-narrow`                                                                                                                         | The device checklist has no results recorded in the repository                              |
| Theming, extra themes, light/dark toggle, KlipperScreen   | [theming.md](theming.md)                   | `src/plugins/themeTokens.ts`, `shellTheme.ts`, `themeFile.ts`, `themeMode.ts`, `klipperScreenTheme.ts`, `klipperscreen/`                   | `tests/plugins/themeTokens`, `shellTheme`, `themeFile`, `themeMode`, `klipperScreenTheme`; `cypress/demo/theming`, `theming-shell`, `mode-toggle`                             | KlipperScreen files have not been loaded in KlipperScreen (its README says so)              |
| Notifications, event rules, error explainer               | [notifications.md](notifications.md)       | `src/plugins/printerEvents.ts`, `notificationRules.ts`, `notificationSound.ts`, `errorExplainer.ts`, `src/components/TheEventNotifier.vue` | `tests/plugins/printerEvents`, `notificationRules`, `notificationSound`, `errorExplainer`; `cypress/demo/notifications`                                                       | Six events, three channels                                                                  |
| Print hero panel                                          | [print-hero.md](print-hero.md)             | `src/plugins/printHero.ts`, `printTimeline.ts`, `src/components/panels/PrintHeroPanel.vue`                                                 | `tests/plugins/printHero`, `printTimeline`; `cypress/demo/print-hero`                                                                                                         | A classic dashboard panel; the new Home has its own "This print" block                      |
| Demo printer, Cypress demo suites, visual baseline        | [demo-and-tests.md](demo-and-tests.md)     | `demo/`, `cypress/demo/`, `cypress.demo.config.ts`                                                                                         | `demo/demo.sh test` (18 demo specs); `cypress/e2e/dashboard.cy.ts`                                                                                                            | The visual baseline takes screenshots and compares nothing                                  |

Not specified here, although they exist in the code: the temperature cards (`src/plugins/temperatureCards.ts`,
`cypress/demo/temperature-cards.cy.ts`), the HTML sanitising of server text (`sanitizeHtml.ts`,
`cypress/demo/sanitise-html.cy.ts`) and the i18n loader. They are not in the feature list this set was written for.

## Settings storage, in one place

Interface settings are stored by Moonraker in the `mainsail` database namespace and held in the Vuex module `gui`
(`src/store/gui/`). Defaults are in `getDefaultState` in `src/store/gui/index.ts`, the types in
`src/store/gui/types.ts`. The keys this set of pages relies on:

| Key                                                                                                   | Used by                                    |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `uiSettings.interfaceShell` (`new`, `helm`, `classic`)                                                | [shell-and-home.md](shell-and-home.md)     |
| `uiSettings.mode`, `uiSettings.showModeToggle`                                                        | [theming.md](theming.md)                   |
| `uiSettings.tokens`, `uiSettings.shellTokens`, `uiSettings.primary`                                   | [theming.md](theming.md)                   |
| `shellHome` (`active`, `showMenu`, `items`)                                                           | [layouts.md](layouts.md)                   |
| `dashboard.*` (`columns`, `panelDensity`, `namedLayouts`, `showLayoutBar`, `stateLayouts`)            | [layouts.md](layouts.md)                   |
| `kiosk` (`smallScreens`, `bottomBar`, `hiddenPages`, `hiddenPanels`, `hiddenShell`, `actions`, `pin`) | [kiosk-touch-mode.md](kiosk-touch-mode.md) |
| `commandPalette` (`enabled`, `shortcut`, `pinned`, `recent`)                                          | [command-palette.md](command-palette.md)   |
| `alerts` (`explainErrors`, `notifyEnabled`, `events`)                                                 | [notifications.md](notifications.md)       |
| `view.printHero` (`metrics`, `backdrop`, `showTimeline`, `simplifyStatusPanel`)                       | [print-hero.md](print-hero.md)             |
| `spoolTracker`                                                                                        | [shell-and-home.md](shell-and-home.md)     |

Two things are not in the Moonraker database: the device choice for touch mode and the failed PIN attempts, which are in
the browser's `localStorage` (see [kiosk-touch-mode.md](kiosk-touch-mode.md)).

## Where older documents disagree with the code

Found while writing these pages. The code was taken as right; none of these documents was edited.

- `docs/vue3-migration/PLAN.md` (section on `docs/specs/`) says the folder is "not present on develop". It is present
  now. The plan's header also says the merge of `migration/vue3` into develop is still open; `develop` contains it
  (`9d8a69a`, "feat(vue3): migrate Mainsail to Vue 3 and Vuetify 3 (#48)"). The plan counts "10 specs, 146 `it()`" for
  the demo suites; `cypress/demo/` has 18 specs with 251 literal `it(` calls. Its Safari 13 sections are superseded by
  the Safari 15.4 floor, as its own header says.
- The earlier draft of these specs (commit `efdf048` on the branch `docs/project-specs`) was written from a Vue 2 tree
  and is not reused as text. Three of its conclusions no longer hold on `develop`: that there is no kiosk mode and PIN
  guard, that named layouts and Home slot layouts do not exist, and that the stack is Vue 2.7 with Vuetify 2.
- `cypress/demo/visual-baseline.cy.ts` describes itself as a look "before the Vue 3 / Vuetify 3 migration"; it now runs
  on the migrated app and compares nothing ([demo-and-tests.md](demo-and-tests.md)).
- `cypress/demo/kiosk.cy.ts`, group "Emergency stop under the PIN prompt": a comment says the group was not run when it
  was added ([kiosk-touch-mode.md](kiosk-touch-mode.md)).
- `package.json` still has `"version": "2.19.0"`; no page here relies on the version.
- The class and flag `kiosk` in `TheShell.vue` mean Helm's small landscape layout, not touch mode
  ([helm.md](helm.md)).
