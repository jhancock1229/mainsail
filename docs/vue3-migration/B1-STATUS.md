# B1 status: the switch to Vue 3

Branch `migration/vue3`, started from `1eccbbf` (origin/develop; the `vue2-final` tag does not exist yet).
Written at the end of the B1 session on 2026-12-01. Not merged anywhere.

**Summary.** The package and tooling switch is done, the codemods have run over `src/`, and the app builds and boots
on Vue 3.5 / Vuetify 3.13 / Vuex 4.1 / vue-router 4.6 / vue-i18n 11 / vue-facing-decorator 4.0.1. Against
`demo/mock-moonraker.mjs` both the new shell and the classic interface render with 0 page errors on the routes checked.
Lint, format, typecheck (ratchet), unit tests and build pass. The demo Cypress suite does **not** pass yet (section 3),
mostly on Vuetify 3 layout and component differences that belong to the area phases. No Vue 2 package is left in
`package.json`.

---

## 1. Gates

| Gate                               | Result                                                                                                                      |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Lint (`eslint --max-warnings 0 .`) | passes. `flat/recommended` (Vue 3); eslint-plugin-vuetify `recommended` as errors on the ready globs                        |
| Format (`prettier --check .`)      | passes                                                                                                                      |
| Typecheck (`npm run typecheck`)    | passes. vue-tsc with the ratchet: 0 errors in `.ts` and in `b1.txt` files; **200 counted errors in 89 area `.vue` files**   |
| Unit (`npm run test:unit`)         | passes. **66 files, 1,574 tests passed, 2 expected failures** (`it.fails`, see 2.6)                                         |
| Build (`npm run build`)            | passes. No template compiler in `dist/` (the toast alias works)                                                             |
| `npm run check:vue3` (new)         | passes: 413 SFC templates compile, 24,734 locale strings compile, 696 `src` files owned by exactly one phase                |
| E2E smoke (`npm test`)             | passes (1/1)                                                                                                                |
| Demo specs (`demo/demo.sh test`)   | **fails: 156 of 298 pass** (3.1)                                                                                            |
| Browser floor                      | `npm run check:browser-floor` does not exist on develop (A9 landed without it); not run. Build target stays `safari13` (A9) |

`npm run verify` (lint, format, typecheck, unit, build) passes.

## 2. What B1 converted

Commits on the branch, in order (each is reviewable on its own):

1. **Packages and tooling.** vue 3.5.46, vuetify 3.13.8, vite-plugin-vuetify 2.1.3, vuex 4.1.0, vue-router 4.6.5,
   vue-i18n 11.4.24, vue-facing-decorator 4.0.1, vue-toast-notification 3.1.3, vuedraggable 4.1.0,
   @vitejs/plugin-vue 6.0.11, unplugin-vue-components 32.1.0, vue-tsc 3.3.14, @vue/test-utils 2.6.0,
   eslint-plugin-vuetify 2.7.3. Removed @pedrolamas/plugin-vue2, vue-template-compiler, vue-class-component,
   vue-property-decorator and vite-plugin-checker. `vite.config.ts`: `vuetify({ autoImport: true })`, no
   `VuetifyResolver`, the `^vue$` alias to the runtime build (toast fix), `test.server.deps.inline: ['vuetify']`,
   legacy decorators kept. `tsconfig.json` keeps the vuex path override (B0 T2) and drops the Vuetify 2 typeRoot.
2. **Bootstrap.** `main.ts` with `createApp`; `createVuetify` (mdi-svg, Vuetify 2 breakpoints, theme variations
   lighten/darken 1-4 for primary and secondary); `createI18n` in composition mode with `globalInjection`;
   `createRouter`; `createStore`; Vue 3 bodies of the `reactivity` and `toast` seams; websocket plugin through
   `app.config.globalProperties` and `setSocket()`; `longpress`, `responsive-class` and `observe-visibility` as
   directive objects registered on the app; `defineAsyncComponent` for the camera loader and CodeMirror;
   `i18n.global.t`; the 3 `$tc` calls; `router.currentRoute.value`; `src/types/vue-augment.d.ts`.
3. **Codemods**, `run-all.mjs --write src`, committed unedited (444 files).
4. **eslint-plugin-vuetify autofix** on all `.vue` files (79 files, 114 findings left).
5. **Hand fixes until it builds**: duplicate attributes from the prop conversion, a bare `::v-deep {}` block, `Vue` used
   as a ref type, the one `@PropSync`.
6. **Hand fixes until it boots and renders**: a component extending a `.vue` component, `component: null` routes,
   activator-scope leftovers, constant bindings, `:text` on `v-btn`, `theme.change()`, data-table `sortBy`,
   `components: { X: () => import() }`, `LoadImage` slot reading, vuedraggable 4 item slots (8 templates).
7. **Unit tests** on Vue 3 (17 files; `tests/setup/mount.ts`).
8. **Typecheck ratchet** (`scripts/vue3-ready/typecheck.mjs`, `b1.txt`) and **lint ratchet** (`eslint.config.mjs`).
9. **Locale strings**: the 4 that vue-i18n 11 refuses (de 1, pt 3).
10. **CSS**: `var(--v-<c>-base|lightenN)` to `rgb(var(--v-theme-<c>[-lighten-N]))` (43 uses, 21 files); compound
    `.theme--dark.v-*` selectors to `.v-theme--dark.v-*`.
11. **Cypress selector map** switched to Vuetify 3 values (only `cypress/demo/selectors.ts`).
12. **CI** runs on `migration/**`; new `npm run check:vue3` step.

### 2.1 Things the codemods and the plan did not cover (found in B1)

| #   | Finding                                                                                                                                                                                                                                        | Handled                                                                    |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| F1  | `run-eslint-vuetify.mjs` had no parser setup, so ESLint ignored every `.vue` file; with `--fix` it also deleted every unrelated `eslint-disable` comment                                                                                       | fixed in the wrapper                                                       |
| F2  | The Vuetify prop codemods produce duplicate attributes (`variant` twice for `outlined text`, `:size` twice, static `location` plus bound `:location`) and constant bindings (`:location="true ? 'left' : undefined"`)                          | fixed by hand; `compile-templates.mjs` now reports static-plus-bound props |
| F3  | **Prettier with `semi: false` strips the `;` that Vue 3 needs to read a handler as statements.** Multi-statement inline handlers must be arrow functions                                                                                       | 6 handlers in 4 files; a codemod rule would prevent new ones               |
| F4  | A class that `extends mixins(SomeComponent.vue)` breaks: the import is now a `toNative` value                                                                                                                                                  | 1 case (TemperaturePanelCard); the base exports its class                  |
| F5  | vue-router 4 silently drops route records whose `component` is `null` (the shell-only paths)                                                                                                                                                   | empty component                                                            |
| F6  | Data tables crash on Vuetify 2 `sort-by="string"`                                                                                                                                                                                              | only the sort binding converted (8 tables)                                 |
| F7  | `components: { X: () => import(...) }` needs `defineAsyncComponent`                                                                                                                                                                            | 3 files                                                                    |
| F8  | `LoadImage` (A2) read slots the Vue 2 way                                                                                                                                                                                                      | fixed                                                                      |
| F9  | `kiosk.css`: the stop's `z-index: 1000` is below Vuetify 3's overlay layer (2000), and the pin card rule targets `.v-dialog`, which no longer carries the card                                                                                 | **open**, 2 unit tests marked `it.fails` for B10                           |
| F10 | The worktree sits inside another checkout, so a stale import of a removed package (e.g. `vue-property-decorator`) resolves from the parent `node_modules` and builds Vue 2 code silently. CI is not affected, but local runs should be checked | grep in B1 verify; none left                                               |
| F11 | vue-demi (inside vue-echarts 7) keeps its Vue 2 build when Vue is switched in place; a fresh `npm ci` runs its postinstall and picks Vue 3                                                                                                     | note for anyone upgrading in place                                         |
| F12 | `src/components/{kiosk,dashboard,layouts,commandPalette}/` did not exist when the plan was written                                                                                                                                             | assigned: kiosk, commandPalette to B8; dashboard, layouts to B9            |
| F13 | `npm run check:browser-floor` named in the plan does not exist on develop                                                                                                                                                                      | open (A9 follow-up or B11)                                                 |

### 2.2 The ratchet

- `scripts/vue3-ready/typecheck.mjs`: vue-tsc over the project; fails on `.ts` files and on files matched by
  `scripts/vue3-ready/*.txt`; counts the rest. `--list` prints the counted errors.
- `eslint.config.mjs`: eslint-plugin-vuetify `recommended` as errors on the same globs.
- `scripts/vue3-ready/b1.txt`: `src/main.ts`, `src/App.vue`, `src/plugins/**`, `src/store/**`, `src/routes/**`,
  `src/types/**`, `src/directives/**`, `src/components/mixins/**`.
- `scripts/vue3-ready/check-overlap.mjs`: the phase globs; fails on a file owned twice.
- `scripts/vue3-ready/compile-templates.mjs`, `compile-locales.mjs`: full-project compile checks.

### 2.3 Shims

`src/plugins/vuetify2Shims.ts` registers `VListItemContent`, `VListItemIcon`, `VListItemAvatar`, `VSubheader`,
`VSimpleTable`, `VSimpleCheckbox`, `VTabsItems`, `VTabItem`, `VExpansionPanelHeader` and `VExpansionPanelContent`.
The codemods and the Vuetify autofix already removed most uses: **25 shim tags remain** in `src` (table in 4).

## 3. What fails, with counts

### 3.1 Demo specs

`demo/demo.sh test` on the branch head: **156 of 298 tests pass, 142 fail; every one of the 16 spec files has at least
one failure.** (The first run, before the `#app.__vue__`, `.subheading` and `sel.row` fixes, was 140 of 298.) On
develop all pass, so the whole gap is migration work.

| Spec                    | Tests | Pass | Fail | Likely owner  |
| ----------------------- | ----- | ---- | ---- | ------------- |
| command-palette.cy.ts   | 19    | 13   | 6    | B8, B7        |
| compact-shell.cy.ts     | 21    | 5    | 16   | B8, B10       |
| dashboard-layouts.cy.ts | 17    | 12   | 5    | B7 (settings) |
| helm-narrow.cy.ts       | 7     | 4    | 3    | B8            |
| home-layouts.cy.ts      | 41    | 6    | 35   | B8, B10       |
| kiosk-guard.cy.ts       | 19    | 17   | 2    | B8, B10       |
| kiosk.cy.ts             | 20    | 2    | 18   | B8, B10       |
| mode-toggle.cy.ts       | 5     | 2    | 3    | B10           |
| notifications.cy.ts     | 30    | 18   | 12   | B7, B8        |
| print-hero.cy.ts        | 17    | 7    | 10   | B5            |
| redesigned-shell.cy.ts  | 53    | 42   | 11   | B8            |
| state-layouts.cy.ts     | 6     | 3    | 3    | B8            |
| temperature-cards.cy.ts | 14    | 11   | 3    | B6            |
| theming-shell.cy.ts     | 10    | 6    | 4    | B10           |
| theming.cy.ts           | 7     | 0    | 7    | B10           |
| visual-baseline.cy.ts   | 12    | 8    | 4    | all (visual)  |

Grouped causes (from the failure messages of the last run):

- **43 "document height: expected N to be at most M"** (home-layouts, compact-shell, kiosk): the new shell now
  overflows the viewport by 20-30 px at the tested sizes. Vuetify 3 layout (`v-app`/`v-main` sizing, toolbar heights,
  list densities) against `shell.css`. B10 with B8.
- **30 settings-dialog tab not found** (`/^Dashboard$/`, `/^Notifications$/` within `${sel.activeDialog} ${sel.tab}`):
  TheSettingsMenu's vertical tabs do not render as the specs expect (B8 owns TheSettingsMenu, B7 the tabs' content).
- **11 `cy.click()` failed because the element is covered or hidden**: overlay stacking and Vuetify 3 activators.
- **10 uncaught `Cannot set properties of null (setting 'src')`** from application code: a webcam or thumbnail
  component writes to a ref that Vuetify 3 renders later or not at all (B9 / B5).
- **Kiosk pin dialog** (`.kiosk-pin-dialog` content not found, `.kiosk-pin-set`): `content-class`/`class` placement on
  the Vuetify 3 dialog and F9 (B8, B10).
- **Theme classes**: two specs expect `v-theme--light` on `<html>`; that element carries Mainsail's own `theme--light`.
  `sel.themeLight` serves both `.v-application` and `html` checks, so these specs need a request (B10).
- **Spec text still on Vuetify 2**: `.row` in `theming`, `print-hero`, `kiosk`; `--v-primary-base` in `theming`,
  `theming-shell`. Request files (the specs are not B1's).

### 3.2 Typecheck (counted, not failing)

200 vue-tsc errors in 89 `.vue` files. Main kinds: TS2322 (Vuetify 3 prop types), TS2339, TS7006 (implicit `any` in
template arrow parameters), TS2365, TS2345, TS2749 (`@Ref` typed with a component value: use
`InstanceType<typeof X>`), TS2307 (`echarts/types/dist/shared.d`, `typed_janus_js/dist/interfaces/janus`).

### 3.3 Known runtime differences seen in the browser

- Classic sidebar: the `v-list-item-icon` shim stacks the icon above the label (B8).
- Data tables render, but `headers` use Vuetify 2 keys (`text`/`value`), `custom-sort`, `custom-filter`, row slots
  (`isSelected`, `select`) and `hide-default-header` are not converted (B3, B5, B8). The dashboard file list shows
  auto-generated header titles.
- Vue warnings: `VDialog model-value=0` in TheScrewsTiltAdjustDialog (number for a boolean), `onLoad`/`onError`
  emitted by LoadImage without `emits`, `HistoryAllPrintStatusChart` data/prop name clash.
- HeightmapChart throws when Klipper reports no `bed_mesh` (`is_active` is true for `{}`). This is a develop bug, not
  a migration one.
- Kiosk stop and pin card stacking (F9).
- Animations dropped: `transition-group` in Dashboard/Sortable.

## 4. Remaining work per area phase

Counts measured on the branch head. "Manual items" are the codemod report's `manual` entries (some already handled in
B1, so they are an upper bound).

| Phase | Owns                                                      | Files | vue-tsc errors (files) | eslint-vuetify findings | Shim tags | Codemod manual items |
| ----- | --------------------------------------------------------- | ----- | ---------------------- | ----------------------- | --------- | -------------------- |
| B2    | `ui/`, `inputs/`                                          | 29    | 10 (5)                 | 4                       | 1         | 6                    |
| B3    | machine and motion panels                                 | 66    | 38 (18)                | 16                      | 5         | 24                   |
| B4    | MMU and AFC                                               | 59    | 8 (6)                  | 4                       | 1         | 8                    |
| B5    | files, jobs, history, status                              | 68    | 36 (16)                | 25                      | 0         | 11                   |
| B6    | other panels and dialogs                                  | 42    | 9 (6)                  | 7                       | 4         | 13                   |
| B7    | settings                                                  | 53    | 40 (12)                | 32                      | 2         | 16                   |
| B8    | shell, helm, `The*.vue`, notifications, kiosk, palette    | 58    | 34 (17)                | 14                      | 8         | 26                   |
| B9    | pages, webcams, charts, console, G-code viewer, dashboard | 41    | 25 (9)                 | 5                       | 4         | 11                   |
| B10   | `assets/styles/**` (+ theme plugins per plan)             | 10    | 0                      | 0                       | 0         | 0                    |

### 4.1 Proposed split into parallel phases

The plan's order holds, with these adjustments from what B1 found:

1. **B2 first** (1.5 sessions, down from 2): small counts. Include `Panel.vue` toolbar density/height (B0 C2) and
   `ConsoleTextarea`'s `append-icon` placement, since every panel and both consoles use them.
2. **Then in parallel:**
   - **B5** (3 sessions, unchanged): 3 of the 8 data tables; headers, `custom-sort` (to `custom-key-sort` or pre-sorted
     items), row slots and selection. The heaviest single item left.
   - **B3** (2): ConfigFilesPanel and UpdatePanel tables, Spoolman table, KlippyStatePanel.
   - **B7** (2): most lint findings; colour pickers (15 `v-color-picker` manual items), draggable lists (polish).
   - **B8** (2.5, up from 2): adds `kiosk/` and `commandPalette/`; sidebar list items, app bar/drawer props, the
     TheUpdateDialog table. The demo specs lean on this phase most.
   - **B9** (2): adds `dashboard/` and `layouts/`; echarts type paths, Janus types, `CodeStream` (already a plain prop).
   - **B4** (1.5, down from 2) and **B6** (1.5, down from 2): low counts.
   - **B10** (2.5): starts now (needs only B1). Owns `kiosk.css` (F9, the 2 `it.fails` tests), `shell.css` Vuetify 2
     internals, `themeTokens.css`, the 48/40px toolbar heights in `theming.cy.ts`, and the `--v-*` reads in
     `theming*.cy.ts`.
3. **Spec request files.** A few demo specs hard-code Vuetify 2 grid classes (`.row` in `theming`, `print-hero`,
   `kiosk`) and the Vuetify 2 `--v-primary-base` variable (`theming`, `theming-shell`). Those spec edits go through
   `docs/vue3-migration/requests/` as the plan says, or are folded into B10 (which owns the theming specs).

## 5. How to reproduce

```sh
npm ci
npm run verify          # lint, format, typecheck (ratchet), unit, build
npm run check:vue3      # templates, locale strings, phase ownership
demo/demo.sh test       # demo specs
node scripts/vue3-ready/typecheck.mjs --list   # the counted vue-tsc errors
node scripts/vue3-codemods/run-eslint-vuetify.mjs "src/**/*.vue"   # remaining Vuetify lint findings
```
