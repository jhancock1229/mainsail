# Vue 3 migration plan

Status: plan only. Nothing in `src/` has been changed by this document.
Measured on `origin/develop` at `efa598c` on 2026-11-30. npm facts were taken with `npm view` on the same day.

This plan moves Mainsail from Vue 2.7 + Vuetify 2 + Vuex 3 + vue-router 3 + vue-i18n 8 + vue-class-component 7 to Vue 3.5 + Vuetify 3 + Vuex 4 + vue-router 4 + vue-i18n 11, and keeps decorator class components. It is written for implementation agents: every phase lists the files it owns, the state it starts from, the state it must leave, and the commands that prove it.

---

## 0. Measured baseline

Numbers from `git grep` and `git ls-files` on `origin/develop` (`efa598c`). The counts in the brief came from a different tree, so the measured values are listed next to them.

| Item                                                              | Brief      | Measured on develop                                            | How measured                                                        |
| ----------------------------------------------------------------- | ---------- | -------------------------------------------------------------- | ------------------------------------------------------------------- |
| `.vue` files in `src/`                                            | 401        | **386**                                                        | `git ls-files src \| grep -c '\.vue$'`                              |
| `.ts`/`.js` files in `src/`                                       | 259        | **245**                                                        | `git ls-files src \| grep -cE '\.(ts\|js)$'`                        |
| Files importing `vue-class-component` or `vue-property-decorator` | 430        | **412** (385 `.vue` + 27 `.ts`)                                | `git grep -lE "vue-class-component\|vue-property-decorator" -- src` |
| Unit tests                                                        | 1,200+     | **921 tests in 28 files**, all passing                         | `npx vitest run`                                                    |
| Cypress demo specs                                                | n/a        | 10 specs, 146 `it()` (plus 1 in `cypress/e2e/dashboard.cy.ts`) | `grep -cE "^\s*it\(" cypress/demo/*.cy.ts`                          |
| `<script setup>` files                                            | n/a        | 0                                                              |                                                                     |
| `@vue/test-utils`                                                 | assumed v1 | **not installed, not imported anywhere**                       | `package.json`, `git grep test-utils`                               |

The higher counts in the brief are about what develop would hold with PRs #10 (59 files, +7,851) and #11 (85 files, +12,822) merged. Section 7 covers how those PRs are handled.

Other baseline facts:

- `npx tsc --noEmit -p .` passes but checks only `.ts` files. The `<script>` blocks in `.vue` files are **not type-checked today**: there is no `vue-tsc`, and `vite-plugin-checker` runs plain `tsc`.
- `npx eslint src` passes. CI runs `npx eslint --max-warnings 0 .` and `npx prettier --check .` in `.github/workflows/pr-checks.yml`. `ci.yml` runs build, Cypress e2e (`npm test`), Vitest and the demo specs (`demo/demo.sh test`).
- `unplugin-vue-components` registers **374 local components** from `src/components` as well as 66 Vuetify components (from the generated `components.d.ts`). Templates may depend on that auto-registration, so the plugin cannot simply be dropped.
- `build.target` is `safari12` and `browserslist` lists `safari 12`. See risk R9.

### 0.1 Vue 2 API surface in `src/` (files / hits)

| API                                                                                                                           | Files                       | Hits                | Where it is fixed                                         |
| ----------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------- | --------------------------------------------------------- |
| `Mixins(` (vue-property-decorator)                                                                                            | 388                         | 388                 | B1 codemod                                                |
| `@Prop` / `@Watch` / `@Ref` / `@Model`+`@VModel`                                                                              | 223 / 82 / 56 / 39          | 500 / 155 / 72 / 39 | B1 codemod                                                |
| `@PropSync` / `@Provide`+`@Inject` / `@Emit`                                                                                  | 1 / 2 / 0                   | 1 / 2 / 0           | B1 (by hand for `@PropSync`)                              |
| `beforeDestroy`                                                                                                               | 45                          | 45                  | B1 codemod (`beforeUnmount`)                              |
| `Vue.set` / `$set`                                                                                                            | 32                          | 188                 | A4 (store), A6 (components)                               |
| `Vue.delete` / `$delete`                                                                                                      | 7                           | 7                   | A4, A6                                                    |
| `Vue.$socket` (static on the Vue constructor)                                                                                 | 30                          | 94                  | A4                                                        |
| `this.$socket`                                                                                                                | 89                          | 177                 | B1 (`globalProperties`)                                   |
| `import Vue from 'vue'`                                                                                                       | 102                         | 102                 | A4, A6, B1                                                |
| `Vue.use` / `Vue.component` / `Vue.directive` / `new Vue(` / `Vue.prototype`                                                  | 5 / 3 / 3 / 2 / 1           | 7 / 4 / 3 / 2 / 1   | A2, B1                                                    |
| `Vue.observable`                                                                                                              | 3                           | 3                   | A4 (`reactive` from `vue`, already in 2.7)                |
| `EventBus.$on/$off` (`new Vue()` event bus)                                                                                   | 10                          | 20                  | A4 (bus), A6 (consumers)                                  |
| `.sync` modifier                                                                                                              | 9                           | 23                  | A6                                                        |
| `slot=` / `slot-scope` (old slot syntax)                                                                                      | 8                           | 29                  | A2 (all are `vue-load-image` slots)                       |
| `.native`                                                                                                                     | 1 (`charts/TempChart.vue`)  | 2                   | A6                                                        |
| `$children`                                                                                                                   | 1 (`TheCommandPalette.vue`) | 1                   | A6                                                        |
| `render(h: CreateElement)`                                                                                                    | 1 (`TheEventNotifier.vue`)  | 1                   | B1                                                        |
| `$listeners`, `$scopedSlots`, filters, functional templates, `Vue.extend`, keyCode modifiers, `$on` on components, `$destroy` | 0                           | 0                   | nothing to do                                             |
| `$emit('input')` / `$emit('change')` on custom components                                                                     | 2 / 1                       | 2 / 1               | B1 (`Codemirror.vue`, `ShellTabs.vue`, `ColorPicker.vue`) |
| `$t(` / `$tc(` / `i18n.t(`                                                                                                    | 287 / 3 / 5                 | 2,339 / 3 / 38      | B1                                                        |
| `$store`                                                                                                                      | 274                         | 1,460               | unchanged; typing in B1                                   |
| `$route` / `$router`                                                                                                          | 16                          | 28                  | unchanged                                                 |
| `::v-deep` / `>>>`                                                                                                            | 41                          | 100                 | area phases (`:deep()`)                                   |

### 0.2 Vue 2-only plugins in use

| Plugin                                                 | Consumer files          | Notes                                                                                             |
| ------------------------------------------------------ | ----------------------- | ------------------------------------------------------------------------------------------------- |
| `vue-observe-visibility`                               | 9                       | `v-observe-visibility` directive                                                                  |
| `vue-load-image`                                       | 9                       | `<vue-load-image>` with `slot="image\|preloader\|error"`                                          |
| `vue-debounce-decorator`                               | 20 (29 `@Debounce`)     |                                                                                                   |
| `overlayscrollbars-vue` 0.2 + `overlayscrollbars` 1.13 | 16 (43 hits)            | 4 calls to `osInstance().scroll(...)`, v1 `.os-content` CSS in 2 dialogs, theme CSS in `page.css` |
| `vue-inline-svg` 2                                     | 1 (`TheTopbar.vue`)     |                                                                                                   |
| `vue-toast-notification` 1                             | 18 (38 `$toast`)        | Cypress asserts `.v-toast__item`                                                                  |
| `vuedraggable` 2                                       | 8                       | default-slot `v-for` style                                                                        |
| `vue-echarts` 6                                        | 5 charts plus `main.ts` | `HeightmapChart.vue` uses `echarts-gl`                                                            |

---

## 1. Target versions

All versions and peer ranges come from `npm view <pkg> version dist-tags peerDependencies` on 2026-11-30.

### 1.1 Core

| Package               | Today   | Target                                          | Peer facts (npm)                            | Kind                                                                                                                                                            |
| --------------------- | ------- | ----------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vue`                 | ^2.7.10 | **3.5.46** (`latest`)                           | —                                           | switch (B1)                                                                                                                                                     |
| `vuetify`             | ^2.7.2  | **3.13.8** (`v3-stable`)                        | `vue ^3.5.0`, `vite-plugin-vuetify >=2.1.0` | switch (B1). `latest` is 4.3.5. Vuetify 4 is a separate, later decision (section 9).                                                                            |
| `vite-plugin-vuetify` | —       | **2.1.3**                                       | `vite >=5`, `vue ^3`, `vuetify >=3`         | new (B1). Replaces `VuetifyResolver`.                                                                                                                           |
| `vuex`                | ^3.6.2  | **4.1.0**                                       | `vue ^3.2.0`                                | switch (B1), mostly drop-in                                                                                                                                     |
| `vue-router`          | ^3.5.2  | **4.6.5** (`v4-latest`)                         | `vue ^3.5.0`                                | switch (B1). `latest` is 5.5.3 (peers `vue ^3.5.34`, `pinia` optional). Stay on 4 for the migration.                                                            |
| `vue-i18n`            | ^8.28.2 | **11.4.24** (`latest`; `stable` tag is 11.1.10) | `vue ^3.0.0`                                | switch (B1). 9.x is now only the `legacy9` tag (9.14.5). v11 removes `$tc`/`tc` and deprecates Legacy API mode, so use Composition mode with `globalInjection`. |
| `@vitejs/plugin-vue`  | —       | **6.0.11**                                      | `vue ^3.2.25`, `vite ^5–^8`                 | replaces `@pedrolamas/plugin-vue2`                                                                                                                              |

### 1.2 Class components

| Package                  | Vue 3 major on npm                                   | Published                     | Verdict        |
| ------------------------ | ---------------------------------------------------- | ----------------------------- | -------------- |
| `vue-class-component`    | **8.0.0-rc.1** (`next` tag; `latest` is still 7.2.6) | 2020-11-20, never left RC     | **Do not use** |
| `vue-property-decorator` | **10.0.0-rc.3** (`rc` tag; `latest` is still 9.1.2)  | 2021-03-09, never left RC     | **Do not use** |
| `vue-facing-decorator`   | **4.0.1** (`latest`)                                 | 2025-05-24, peer `vue ^3.0.0` | **Use this**   |

The RCs are abandoned. Both packages were last modified on 2022-06-28. `vue-facing-decorator` 4.0.1 exports `Component`, `Vue`/`Base`, `Prop`, `Watch`, `Ref`, `Emit`, `Model`/`VModel`, `Provide`, `Inject`, `Setup`, `Hook`, `mixins`, `createDecorator` and `toNative`. Its hook list includes both `beforeDestroy` and `beforeUnmount`. It has test suites for stage-2 (`experimentalDecorators`) and stage-3 decorators. This was checked by unpacking the 4.0.1 tarball. It has **no `@PropSync`**, which is used once, in `gcodeviewer/CodeStream.vue`. That one is converted by hand to a prop plus `update:currentline`. Its `index-return-cons` entry, which skips `toNative`, is marked deprecated in the source, so the codemod emits `toNative`.

### 1.3 Vue 2-only plugins and tooling

| Package                   | Today                                                              | Replacement                                                                                                                                                                                                                                                                                                                                                                                           | Kind                                                           | Phase                           |
| ------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------- |
| `vue-observe-visibility`  | ^1.0.0                                                             | Local `v-observe-visibility` directive on `IntersectionObserver` (`src/directives/observeVisibility.ts`). The only Vue 3 build is `2.0.0-alpha.1` from 2020-12-28.                                                                                                                                                                                                                                    | **local helper**                                               | A2 (works on Vue 2 and 3)       |
| `vue-load-image`          | ^0.2.0                                                             | Local `src/components/ui/LoadImage.vue` with `#image`, `#preloader` and `#error` slots. The package was last modified in 2022 and has no Vue 3 build.                                                                                                                                                                                                                                                 | **local helper**                                               | A2                              |
| `vue-debounce-decorator`  | ^1.0.1                                                             | Local `src/plugins/debounce.ts`: a method decorator that keeps one debounced function per instance in a `WeakMap`. The package was last modified in 2022 and depends on vue-class-component.                                                                                                                                                                                                          | **local helper**                                               | A2                              |
| `vue-inline-svg`          | ^2.1.3                                                             | Local `src/components/ui/InlineSvg.vue` (`fetch` + `DOMPurify`, already a dependency, + `v-html`) for the single use. The Vue 3 package would be 5.0.0 (peer `vue ^3`).                                                                                                                                                                                                                               | **local helper** (the drop-in alternative is 5.0.0)            | A2                              |
| `overlayscrollbars-vue`   | ^0.2.2 (+ `overlayscrollbars` ^1.13.1, `@types/overlayscrollbars`) | Local `src/components/ui/OverlayScrollbars.vue` wrapping **`overlayscrollbars` 2.17.1** core. It is framework-agnostic, so it works on Vue 2 and 3, and it is registered under the existing tag name `overlay-scrollbars` with the defaults that `main.ts` sets today. The Vue 3 binding `overlayscrollbars-vue` 0.5.10 (peer `vue ^3.2.25`, `overlayscrollbars ^2`) has no plugin or global options. | **rewrite** to a local wrapper                                 | A3                              |
| `vue-toast-notification`  | ^1.0.1                                                             | **3.1.3** (peer `vue ^3.0`). Same `$toast` API through `app.use(ToastPlugin, opts)`. The 3.1.3 `theme-sugar.css` keeps the `v-toast__item`, `v-toast__item--{success,error,warning}` and `v-toast__text` classes (verified in the tarball), so the Cypress selectors stay.                                                                                                                            | **drop-in** (only `main.ts` changes)                           | B1                              |
| `vuedraggable`            | ^2.24.3                                                            | **4.1.0** (`next` tag, peer `vue ^3.0.1`, ships `sortablejs` 1.14.0). Needs `item-key` and an `#item="{ element }"` slot in place of the `v-for` default slot.                                                                                                                                                                                                                                        | **rewrite** in 8 files                                         | B1 (runs), area phases (polish) |
| `vue-echarts`             | ^6.0.2                                                             | Bridge **7.0.3** first. It has peer `vue ^2.7.0 \|\| ^3.1.1` and `echarts ^5.5.1` (uses `vue-demi`), so it runs on both. Later move to **8.3.2**, which needs `echarts ^6`. `echarts-gl` 2.1.0 accepts `echarts ^5.1.2 \|\| ^6`.                                                                                                                                                                      | **drop-in** for 7, **upgrade** for 8                           | A7 (7.0.3), section 9 (8.x)     |
| `unplugin-vue-components` | ^0.22.12                                                           | **32.1.0** (peer `vue ^3`). Kept for the 374 local components and **without** `VuetifyResolver`. Vuetify is auto-imported by `vite-plugin-vuetify`.                                                                                                                                                                                                                                                   | **upgrade**, config change                                     | B1                              |
| `@pedrolamas/plugin-vue2` | ^2.4.1                                                             | `@vitejs/plugin-vue` 6.0.11                                                                                                                                                                                                                                                                                                                                                                           | **replace**                                                    | B1                              |
| `vue-template-compiler`   | ^2.7.16                                                            | Removed. Vue 3 ships `@vue/compiler-sfc`.                                                                                                                                                                                                                                                                                                                                                             | **remove**                                                     | B1                              |
| `vue-i18n-extract`        | ^2.0.7                                                             | Kept. Its dependencies are `cac`, `dot-object`, `glob`, `is-valid-glob` and `js-yaml`, with no Vue. It scans source text for `$t(`. Check that it still finds keys used as `i18n.global.t(` (section 10).                                                                                                                                                                                             | **drop-in**                                                    | B1 (check only)                 |
| `@vue/test-utils`         | not used                                                           | **2.6.0** (peer `vue 3.x`)                                                                                                                                                                                                                                                                                                                                                                            | **new**                                                        | B1                              |
| `vue-tsc`                 | not used                                                           | **3.3.14** (peer `typescript >=5.0.0`)                                                                                                                                                                                                                                                                                                                                                                | **new**. This is the first time `.vue` files get type-checked. | B1                              |
| `eslint-plugin-vue`       | ^10 (`flat/vue2-recommended`)                                      | same version, `flat/recommended`                                                                                                                                                                                                                                                                                                                                                                      | config change                                                  | B1                              |
| `eslint-plugin-vuetify`   | —                                                                  | **2.7.3** (peer `vuetify ^3 \|\| ^4`, `eslint ^8–^10`). Its `recommended` (v2→v3) rules are fixable: `no-deprecated-components/props/events/slots/classes/colors/typography/imports`.                                                                                                                                                                                                                 | **new**, used as the template codemod                          | B1                              |
| `@vue/compat`             | —                                                                  | 3.5.46 exists. **Not used** (section 2).                                                                                                                                                                                                                                                                                                                                                              | —                                                              | —                               |
| `@mdi/js`                 | ^7                                                                 | unchanged                                                                                                                                                                                                                                                                                                                                                                                             | —                                                              | —                               |

---

## 2. Strategy

### 2.1 Decision: one integration branch with a single atomic switch, prepared on develop. No `@vue/compat`.

1. **Stage A, on `develop`, still Vue 2.** Normal PRs remove every Vue 2-only dependency and idiom that can be removed while staying on Vue 2. Local helpers that work on both versions replace the dead plugins. Seams (`socket` accessor, `set`/`del` helpers, a plain event emitter) shrink the later diff, and Cypress selectors move to one map. The codemods are written and tested against fixtures here while everything is still green. Every Stage A phase lands on develop with all gates green, so it ships to users as an ordinary refactor.
2. **Stage B, on `migration/vue3`.** One phase (B1) switches Vue, Vuetify, Vuex, the router, i18n, the class-component library and the build together. It runs the prepared codemods and adds temporary Vuetify 2 name shims so that templates not yet cleaned still render. Area phases (B2–B10) then clean one directory set each, in parallel, with disjoint file ownership. B11 removes the shims and the ratchets and merges into develop.

### 2.2 Why not `@vue/compat`

- **The UI library has to move with Vue.** Vuetify 2 runs only on Vue 2 and Vuetify 3 only on Vue 3 (peer `vue ^3.5.0`). Vuetify is in every template: 565 `<v-icon>`, 545 `<v-btn>`, 482 `<v-col>`, 179 `<v-list-item>` and so on (section 4). `@vue/compat` keeps Vue 2 _core_ behaviour, but Vuetify 2 relies on Vue 2 internals and has no compat layer of its own. A compat build therefore gives no intermediate state in which the UI renders. It cannot be the staged route it is meant to be.
- **The Vue core surface is small, and most of it can be fixed on Vue 2.** Section 0.1 shows no filters, `$listeners`, `$scopedSlots`, `Vue.extend`, functional templates or keyCode modifiers, and one render function. What remains (`Vue.set`, `Vue.$socket`, the event bus, `.sync`, old slot syntax) is handled in Stage A, where it stays green.
- **Compat costs two passes over the same 400 files.** One pass makes the files run under compat, and a second removes the compat flags. Two thirds of that effort goes into code that Stage A already removes.
- **Vuetify 3 with `@vue/compat` is not a supported combination as far as this plan could find.** The B0 spike confirms this rather than relying on it (section 10).

### 2.3 Why not a plain big-bang branch

A branch that converts everything by hand in one go has no green state until the end. It cannot be split between parallel agents, and it rots against develop. This plan keeps the big-bang element to exactly one phase, B1. Every rule B1 applies is a script written and unit-tested in Stage A, so B1 mostly runs scripts and fixes what is left. Everything after B1 is green at every merge.

### 2.4 Class components

- **Use `vue-facing-decorator` 4.0.1**, not vue-class-component 8 RC or vue-property-decorator 10 RC (section 1.2).
- The codemod (written in A5, run in B1) applies these mechanical changes:
  - `import Component from 'vue-class-component'` and `import { Mixins, Prop, Watch, Ref, VModel, Model, Inject, Provide } from 'vue-property-decorator'` become `import { Component, Prop, Watch, Ref, VModel, Model, Inject, Provide, mixins, toNative, Vue } from 'vue-facing-decorator'`.
  - `export default class X extends Mixins(A, B)` becomes `class X extends mixins(A, B)` followed by `export default toNative(X)`, **in `.vue` files only**. Mixin classes in `src/components/mixins/*.ts` stay plain decorated classes, because `mixins()` takes decorated classes, not native components.
  - `beforeDestroy()` becomes `beforeUnmount()` and `destroyed()` becomes `unmounted()` (45 files).
  - `@VModel`/`@Model` keep their decorator names. Their meaning changes from `value`/`input` to `modelValue`/`update:modelValue`. Parent `v-model` usages keep working. Parent `:value` + `@input` usages are rewritten by the same codemod.
  - `@PropSync` (1 use) is reported for a hand fix.
- Decorators stay **legacy (stage-2)**: `experimentalDecorators` in `tsconfig.json` and `oxc.decorator.legacy` in `vite.config.ts`. B0 confirms that this setup works with `vue-facing-decorator` on Vite 8 and Oxc.

Before (today):

```ts
import Component from 'vue-class-component'
import { Mixins, Prop } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'

@Component({ components: { Panel } })
export default class StatusPanel extends Mixins(BaseMixin) {
  @Prop({ type: String, required: true }) readonly name!: string
  beforeDestroy(): void {
    /* cleanup */
  }
}
```

After (Vue 3):

```ts
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'

@Component({ components: { Panel } })
class StatusPanel extends mixins(BaseMixin) {
  @Prop({ type: String, required: true }) readonly name!: string
  beforeUnmount(): void {
    /* cleanup */
  }
}
export default toNative(StatusPanel)
```

### 2.5 The `<script setup>` rule

**The rule stays during the migration and after it.** The house style stays decorator class components, now on `vue-facing-decorator`. The reasons:

1. 412 files follow one pattern. Agents converting in parallel need one target, and a mixed codebase in the middle of the migration doubles the review surface.
2. `BaseMixin` and 26 other mixins hold behaviour that every component inherits. Rewriting those as composables is a separate redesign, not a port.
3. `vue-facing-decorator` provides `@Setup(() => useX())` for the few places that need a Vuetify 3 composable, such as `useDisplay` and `useTheme`, so the ban does not block anything the migration needs.

The CLAUDE.md wording changes (section 8). The CRITICAL block names `vue-facing-decorator` instead of vue-class-component and vue-property-decorator, and the ban on `<script setup>` and plain Options API stays. Revisiting Composition API is listed as a follow-up in section 9, to be decided after the migration ships.

---

## 3. Phases

### 3.1 Gates (the "green state")

Every phase ends with all of these passing. `npm run verify` is added in A0 to run the first five in order.

| Gate       | Command                                                   | Notes                                                                                                                                          |
| ---------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint       | `npx eslint --max-warnings 0 . && npx prettier --check .` | the same commands as `pr-checks.yml`                                                                                                           |
| Typecheck  | `npm run typecheck`                                       | A0: `tsc --noEmit -p .`. From B1: `node scripts/vue3-ready/typecheck.mjs` (vue-tsc with a ratchet, see 3.3). From B11: `vue-tsc --noEmit -p .` |
| Unit       | `npm run test:unit`                                       | Vitest                                                                                                                                         |
| Build      | `npm run build`                                           | needs `zip` on PATH (the `build.zip` step)                                                                                                     |
| E2E smoke  | `npm test`                                                | `cypress/e2e`, the CI job "Cypress Tests"                                                                                                      |
| Demo specs | `demo/demo.sh test`                                       | the 10 `cypress/demo` specs against `demo/mock-moonraker.mjs`. Run one spec with `demo/demo.sh test --spec cypress/demo/theming.cy.ts`         |

CI must run all six on `migration/vue3` and on every `migration/vue3-*` PR. B1 adds `migration/**` to the `push`/`pull_request` branch filters in `ci.yml` and `pr-checks.yml`.

### 3.2 Shared hotspots

These files are touched by nearly every kind of change. **Only A0, A2, B1 and B11 may edit them**, plus the named owner where one is given. An area phase that needs a hotspot change writes it in `docs/vue3-migration/requests/<phase-id>.md`, a file only that phase owns. The integration owner applies the requests between waves.

- `package.json`, `package-lock.json`
- `vite.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `.github/workflows/*`, `cypress.demo.config.ts`
- `src/main.ts`, `src/App.vue`
- `src/plugins/vuetify.ts`, `src/plugins/i18n.ts`, `src/plugins/router.ts`, `src/routes/index.ts`
- `src/plugins/webSocketClient.ts`, `src/plugins/eventBus.ts`, plus `src/plugins/socket.ts` and `src/plugins/reactivity.ts` (new in A4; A4 owns them during Stage A)
- `src/store/index.ts`, `src/store/types.ts`, `src/store/variables.ts`. The rest of `src/store/**` and of `src/plugins/**` (including `src/plugins/codemirror/**`) is owned by A4 in Stage A and by B1 in Stage B. Area phases do not edit them.
- `src/directives/**` (registered in `main.ts`)
- `src/types/**` (`shims-vue.d.ts`, `vuetify.ts`, `vuedraggable.ts`, `vue-load-image.d.ts`, `echarts*.ts`; new `vue-augment.d.ts`)
- `src/components/mixins/**`, which all 388 `Mixins(...)` components inherit from (`theme.ts` is owned by B10)
- `src/locales/*.json` (22 files). Expected change: none, apart from the 3 `$tc` call sites in components. **No phase adds locale strings.** A phase that needs one files a request.
- `cypress/demo/support.ts` and the new `cypress/demo/selectors.ts`
- `src/plugins/vuetify2Shims.ts` (new in B1, deleted in B11)
- `scripts/vue3-ready/**` ratchet infrastructure (B1 creates it; each area phase adds **only its own** `<phase-id>.txt`)

### 3.3 The ratchet that keeps B2–B10 green

After B1, `vue-tsc` and `eslint-plugin-vuetify` would report errors in every template that is not yet clean. To keep gates green without blocking parallel work:

- `scripts/vue3-ready/typecheck.mjs` runs `vue-tsc --noEmit` on the whole project. It fails on errors in `.ts` files and in any file matched by a glob in `scripts/vue3-ready/*.txt`, and it reports the rest as a count.
- `eslint.config.mjs` (B1) reads the same `*.txt` globs and applies `eslint-plugin-vuetify` `recommended` plus `vue/no-deprecated-*` as `error` to those files only.
- An area phase is done when it adds `scripts/vue3-ready/<phase-id>.txt` listing its globs and the gates stay green. Each phase writes a different file, so parallel phases do not collide.
- B11 deletes the ratchet and turns both checks on for the whole project.

### 3.4 Phase overview

Sizes are in **agent sessions**, meaning one Sonnet implementation session of normal length. "Lane" marks what can run in parallel. Phases in the same lane letter run one after another, and different lanes run in parallel.

| ID  | Phase                                                  | Branch                                        | Base             | Depends on | Lane | Size |
| --- | ------------------------------------------------------ | --------------------------------------------- | ---------------- | ---------- | ---- | ---- |
| A0  | Gates and CI baseline                                  | `chore/vue3-prep-a0-gates`                    | develop          | —          | —    | 1    |
| A1  | Cypress selector map and visual baseline               | `chore/vue3-prep-a1-selectors`                | develop          | A0         | X    | 1    |
| A2  | Local helpers for dead Vue 2 plugins                   | `chore/vue3-prep-a2-helpers`                  | develop          | A0         | Y    | 2    |
| A3  | OverlayScrollbars 2 local wrapper                      | `chore/vue3-prep-a3-overlayscrollbars`        | develop          | A2         | Y    | 1    |
| A7  | vue-echarts 7 bridge                                   | `chore/vue3-prep-a7-echarts`                  | develop          | A3         | Y    | 1    |
| A4  | Store and plugin seams                                 | `chore/vue3-prep-a4-seams`                    | develop          | A0         | Z    | 2    |
| A6  | Component Vue 2 idioms                                 | `chore/vue3-prep-a6-idioms`                   | develop          | A2, A4     | Z    | 1    |
| A5  | Codemod toolkit                                        | `chore/vue3-prep-a5-codemods`                 | develop          | A0         | W    | 2    |
| A8  | Freeze: land or park PRs #10 and #11, tag `vue2-final` | — (human)                                     | develop          | A1–A7      | —    | 0    |
| B0  | Spike (throwaway)                                      | `migration/vue3-spike`                        | `vue2-final`     | A5         | —    | 1    |
| B1  | The switch                                             | `migration/vue3-b1-switch` → `migration/vue3` | `vue2-final`     | B0         | —    | 3    |
| B2  | Shared UI kit: `ui/`, `inputs/`                        | `migration/vue3-b2-ui-kit`                    | `migration/vue3` | B1         | —    | 2    |
| B3  | Machine and motion panels                              | `migration/vue3-b3-machine`                   | `migration/vue3` | B2         | P    | 2    |
| B4  | MMU and AFC                                            | `migration/vue3-b4-mmu-afc`                   | `migration/vue3` | B2         | Q    | 2    |
| B5  | Files, jobs, history, status                           | `migration/vue3-b5-files`                     | `migration/vue3` | B2         | R    | 3    |
| B6  | Other panels and dialogs                               | `migration/vue3-b6-panels`                    | `migration/vue3` | B2         | S    | 2    |
| B7  | Settings                                               | `migration/vue3-b7-settings`                  | `migration/vue3` | B2         | T    | 2    |
| B8  | Shell and app chrome                                   | `migration/vue3-b8-shell`                     | `migration/vue3` | B2         | U    | 2    |
| B9  | Pages, webcams, charts, console, G-code viewer         | `migration/vue3-b9-pages`                     | `migration/vue3` | B2         | V    | 2    |
| B10 | Theme and global CSS                                   | `migration/vue3-b10-theme`                    | `migration/vue3` | B1         | O    | 2    |
| B11 | Finalise and merge to develop                          | `migration/vue3`                              | —                | B3–B10     | —    | 2    |

Total: **Stage A 11 sessions, Stage B 25 sessions, 36 in all**. With the parallel lanes the critical path is A0 → A2 → A3 → A7 → B0 → B1 → B2 → B5 → B11 = 1 + 2 + 1 + 1 + 1 + 3 + 2 + 3 + 2 = **16 sessions**. On top of that come develop syncs (section 7.2, about 0.25 sessions each) and a contingency of 9–17 sessions (section 6.2).

### 3.5 Stage A phases (develop, Vue 2)

All Stage A phases must leave the app behaving exactly as before. They are refactors. Each one lands through a normal PR to develop.

#### A0. Gates and CI baseline (1 session)

- **Files:** `package.json` (scripts only), `.github/workflows/ci.yml`.
- **Work:** add `"typecheck": "tsc --noEmit -p ."` and `"verify": "eslint --max-warnings 0 . && npm run format:check && npm run typecheck && npm run test:unit && npm run build"` (the same lint scope as `pr-checks.yml`; `npm run lint` covers only `src`). Add a CI job that runs `npm run typecheck`.
- **Entry:** develop green.
- **Exit:** `npm run verify`, `npm test` and `demo/demo.sh test` pass locally and in CI, and the typecheck job is visible in CI.
- **Verify:** `npm run verify && npm test && demo/demo.sh test`

#### A1. Cypress selector map and visual baseline (1 session). Lane X.

- **Files:** `cypress/demo/selectors.ts` (new), `cypress/demo/*.cy.ts`, `cypress/demo/support.ts`, `cypress/demo/visual-baseline.cy.ts` (new), and in `src/` only `src/components/panels/StatusPanel.vue` (to add `data-tab` attributes).
- **Work:**
  - Move every Vuetify class selector in the demo specs (section 5.3) into named constants in `selectors.ts`, for example `sel.activeDialog = '.v-dialog--active'` and `sel.activeMenu = '.menuable__content__active'`. Specs import these and no longer contain raw `.v-*` strings.
  - Where a spec depends on Vuetify behaviour rather than a class, add a Mainsail-owned attribute. The case found is `.v-tab[href="#status"]` in `print-hero.cy.ts`, because Vuetify 3 tabs do not render `href`. Add `data-tab="status|files|history|jobqueue"` to the `<v-tab>`s in `StatusPanel.vue`.
  - Add `visual-baseline.cy.ts`, which only takes `cy.screenshot()`s of each page, the settings dialog tabs and the main dialogs at 1500×1100 and 600×900. It asserts nothing. CI uploads the screenshots as an artifact, and area phases compare against them.
- **Entry:** A0 merged.
- **Exit:** `git grep -nE "\.v-[a-z]|menuable__|theme--" -- cypress/demo ':!cypress/demo/selectors.ts'` finds nothing. All demo specs pass.
- **Verify:** `npm run verify && demo/demo.sh test`

#### A2. Local helpers for dead Vue 2 plugins (2 sessions). Lane Y.

- **Files:** `src/main.ts`, `package.json`/lock (owner during A2), `src/directives/observeVisibility.ts` (new), `src/components/ui/LoadImage.vue` (new), `src/components/ui/InlineSvg.vue` (new), `src/plugins/debounce.ts` (new), `src/types/vue-load-image.d.ts` (delete), `tests/plugins/debounce.spec.ts` (new), and the 39 consumer files from `git grep -lE "@Debounce\(|v-observe-visibility|vue-load-image|inline-svg|slot-scope|\sslot=\"" -- src` (this includes `main.ts`).
- **Work:**
  - `v-observe-visibility`: a directive with the same value contract (a callback `(isVisible, entry)`), registered in `main.ts` with `Vue.directive`. B1 switches it to `app.directive`.
  - `<vue-load-image>`: becomes `<load-image>` with `#image`, `#preloader` and `#error` slots. The old `slot=` attributes become `v-slot`, which removes all 29 old-syntax slots in the code base.
  - `@Debounce(ms)`: same signature, so call sites change only their import path. The implementation must debounce per instance (a `WeakMap<object, Fn>`) and must not touch vue-class-component internals, so it survives the switch unchanged. Add unit tests for per-instance behaviour.
  - `<inline-svg>`: fetch the URL, sanitise with DOMPurify (SVG profile) and render with `v-html`. Keep the `class` binding that `TheTopbar.vue` uses.
  - Remove `vue-observe-visibility`, `vue-load-image`, `vue-debounce-decorator` and `vue-inline-svg` from `package.json`.
- **Entry:** A0 merged.
- **Exit:** none of the four packages is in `package.json` or imported anywhere, the app renders the same, and all gates pass.
- **Verify:** `npm run verify && demo/demo.sh test`

#### A3. OverlayScrollbars 2 local wrapper (1 session). Lane Y.

- **Files:** `src/components/ui/OverlayScrollbars.vue` (new), `src/main.ts`, `package.json`/lock, `src/assets/styles/page.css` (the `.os-*` rules only), the 16 consumer files (`git grep -lE "overlay-scrollbars|OverlayScrollbars" -- src`), and the 2 dialogs with `::v-deep .os-content` (`HistoryListPanelDetailsDialog.vue`, `HistoryListPanelNoteDialog.vue`).
- **Work:**
  - Wrap `OverlayScrollbars(el, options)` from `overlayscrollbars` 2.x in a component registered globally as `overlay-scrollbars`. It applies the defaults `main.ts` sets today (theme `os-theme-light`, `scrollbars.autoHide` `'scroll'` on Safari touch devices and `'move'` otherwise, `visibility: 'auto'`) and maps the one per-use `:options="{ overflowBehavior: { x: 'hidden' } }"` to `{ overflow: { x: 'hidden' } }`.
  - Expose `scrollTo({ y: '0%' | '100%' })` and `viewport()` methods, and replace the 4 `osInstance().scroll(...)` calls in `TheSettingsMenu.vue`, `TheUpdateDialog.vue`, `MiniconsolePanel.vue` and `pages/Console.vue`.
  - Replace v1 `.os-content` selectors with the v2 viewport and content selectors, and check the `html.theme--light .os-theme-light > .os-scrollbar > ...` rules against the v2 DOM.
  - Remove `overlayscrollbars-vue` and `@types/overlayscrollbars`, and bump `overlayscrollbars` to `^2.17.1`.
- **Entry:** A2 merged (A2 and A3 both edit `main.ts` and `package.json`).
- **Exit:** the console autoscroll, settings tab scroll, updater log scroll and mini-console behave as on develop. All gates pass.
- **Verify:** `npm run verify && demo/demo.sh test --spec cypress/demo/command-palette.cy.ts,cypress/demo/notifications.cy.ts`, then a full `demo/demo.sh test`.

#### A7. vue-echarts 7 bridge (1 session). Lane Y.

- **Files:** `package.json`/lock, `src/main.ts` (the ECharts lines), `src/components/charts/**` (7), `src/types/echarts.ts`, `src/types/echarts-gl.d.ts`.
- **Work:** move `vue-echarts` from ^6.0.2 to 7.0.3 (keep `echarts` ^5.5) and fix any typing changes. Check that `HeightmapChart.vue` still renders with `echarts-gl`.
- **Entry:** A3 merged.
- **Exit:** the temperature chart, history charts and 3D heightmap render. All gates pass.
- **Verify:** `npm run verify && demo/demo.sh test --spec cypress/demo/temperature-cards.cy.ts`, plus a manual check of the Heightmap page in `demo/demo.sh up`.

#### A4. Store and plugin seams (2 sessions). Lane Z.

- **Files:** `src/store/**` (55 files import `vue`), `src/plugins/{webSocketClient,eventBus,commandPaletteBus,shellUpload,helpers,printTimeline}.ts`, `src/plugins/socket.ts` (new), `src/plugins/reactivity.ts` (new), `tests/store/**`. **Not** `src/main.ts`.
- **Work:**
  - `src/plugins/socket.ts` exports `setSocket()` and `getSocket()`. `webSocketClient.ts` calls `setSocket()` and keeps assigning `Vue.$socket` and `Vue.prototype.$socket` until B1. Replace all 94 `Vue.$socket` uses in `src/store/**` with `getSocket()`.
  - `src/plugins/reactivity.ts` exports `set(obj, key, value)` and `del(obj, key)`, implemented with `Vue.set` and `Vue.delete` on Vue 2. Replace `Vue.set` and `Vue.delete` in `src/store/**` and `src/plugins/helpers.ts`. In B1 the bodies become a plain assignment and `delete`, and the call sites stay as they are.
  - `Vue.observable(...)` becomes `reactive(...)` from `vue` (in 2.7) in `commandPaletteBus.ts` and `shellUpload.ts`.
  - `eventBus.ts` becomes a small typed emitter with `on/off/emit` and the same event names. To avoid editing consumers here, keep `$on/$off/$emit` as aliases. A6 renames the consumers.
  - Update `tests/store/gui/dashboardLayouts.spec.ts`, which stubs `Vue.$socket`, to stub `setSocket()`.
- **Entry:** A0 merged.
- **Exit:** `git grep -nE "Vue\.(set|delete|\\\$socket|observable)" -- src/store src/plugins` finds nothing outside `webSocketClient.ts` and `reactivity.ts`. All gates pass.
- **Verify:** `npm run verify && demo/demo.sh test`

#### A6. Component Vue 2 idioms (1 session). Lane Z.

- **Files:** the component files listed by `git grep -lE "\\\$set\(|\\\$delete\(|Vue\.set\(|EventBus|\.sync\b|\.native\b|\\\$children" -- src/components src/pages` (24 files at `efa598c`), and `src/plugins/eventBus.ts` (to drop the aliases).
- **Work:**
  - `this.$set` and `Vue.set` become `set` from `@/plugins/reactivity`.
  - EventBus consumers use `on/off`.
  - The 23 `.sync` uses in 9 files become `:x="..."` plus `@update:x="..."`, which works on Vue 2 and 3. Watch out for `:options.sync` on `v-data-table`, since B1 replaces those tables' option handling anyway.
  - `@mouseenter.native` and `@mouseleave.native` in `TempChart.vue` go on a wrapping `<div>`.
  - `$children[0]?.$refs.dialog` in `TheCommandPalette.vue` becomes a `ref` exposed by `StartPrintDialog`.
- **Entry:** A2 and A4 merged.
- **Exit:** the grep above finds nothing. All gates pass.
- **Verify:** `npm run verify && demo/demo.sh test`

#### A5. Codemod toolkit (2 sessions). Lane W.

- **Files:** `scripts/vue3-codemods/**` (new), `tests/codemods/**` (new, with fixtures). Nothing in `src/`.
- **Work:** Node scripts that parse templates with `vue-eslint-parser`, which is already installed through `eslint-plugin-vue`, does not depend on the Vue version and is what `eslint-plugin-vuetify` uses, and parse script blocks with the TypeScript compiler API (`typescript` is installed). Do **not** add `@vue/compiler-sfc` 3, because it would clash with the 2.7 copy that `vue` brings. Each script is idempotent and writes a report of what it could not convert:
  1. `class-components.mjs`: the vue-class-component / vue-property-decorator to vue-facing-decorator rules in 2.4.
  2. `activator-slots.mjs`: `#activator="{ on, attrs }"` / `v-slot:activator="{ on }"` plus `v-bind="attrs" v-on="on"` become `#activator="{ props }"` plus `v-bind="props"`, including the rare cases with renamed bindings (`{ on: onMenu }`). 125 slots in 76 files.
  3. `model-props.mjs`: on custom components (not `v-*` tags), `:value` + `@input` become `v-model` or `:model-value` + `@update:model-value`.
  4. `vuetify-runtime-api.mjs`: `$vuetify.breakpoint.X` becomes `$vuetify.display.X` (21 hits). `$vuetify.theme.dark` reads become `$vuetify.theme.global.current.dark` (26 hits), and writes are reported for a hand fix.
  5. `run-eslint-vuetify.mjs`: a wrapper that runs `eslint --fix` with `eslint-plugin-vuetify` `recommended` on a glob and collects what is left.
- Fixture tests cover each rule against real snippets copied from `src/` (dialog with `@VModel`, a panel with `Mixins(BaseMixin, ControlMixin)`, a menu with an activator, a tooltip nested in a menu activator).
- **Entry:** A0 merged.
- **Exit:** `npm run test:unit` includes the codemod tests and passes. A dry run over `src/` (`node scripts/vue3-codemods/run-all.mjs --dry src`) produces a report with counts that match section 0.1 within 5%.
- **Verify:** `npm run verify`

#### A8. Freeze (human, 0 sessions)

- Decide on PRs #10 and #11 (section 7.3). Recommended: merge both into develop now.
- Tag the last Vue 2 develop commit `vue2-final`. Announce the develop soft freeze (section 7.2).

### 3.6 Stage B phases (`migration/vue3`)

#### B0. Spike (1 session, throwaway, not merged)

- **Branch:** `migration/vue3-spike` from `vue2-final`.
- **Questions it must answer**, written up in the B1 PR description:
  1. `vue-facing-decorator` 4 with legacy decorators through Vite 8's Oxc transform and through Vitest: does a 3-level `mixins(BaseMixin, ControlMixin)` chain work, including `@Watch` on inherited getters?
  2. `vue-tsc` on a class component: are `this.$store`, `this.$t` and `this.$socket` typed, and how many errors does an untouched panel produce?
  3. Vuetify 3.13 on the Safari 12 build target: does `vite build` with `target: 'safari12'` succeed, and which CSS features in `vuetify/styles` fall outside the `browserslist`? (R9)
  4. Do vue-i18n 11 (`legacy: false`, `globalInjection: true`), `$t` in class components and the plural syntax in `src/locales/*.json` work? Do all 22 locale files compile? (`|` appears 60 times across them, `@` never.)
  5. Do `$vuetify.theme.themes.dark.colors.primary` writes through the instance property update `--v-theme-primary`, as `App.vue` needs?
  6. Do the Vuetify 2 name shims (B1) render `v-list-item-content`, `v-subheader` and `v-tab-item` acceptably?
- **Exit:** a go/no-go note. Codemods are fixed back on develop (A5 follow-up) if needed.
- **Verify:** none (throwaway). Record which gates the spike reached.

#### B1. The switch (3 sessions, one agent, sequential)

This is the only phase whose internal commits are not each green. It runs on `migration/vue3-b1-switch` and merges into `migration/vue3` (created from `vue2-final`) only when every gate passes.

- **Files:** all shared hotspots (3.2), plus every `.vue`/`.ts` file under `src/` through the codemods, `tests/components/**` (3 files), `cypress/demo/selectors.ts`, `cypress/demo/support.ts`, and new files `src/plugins/vuetify2Shims.ts`, `src/types/vue-augment.d.ts`, `tests/setup/mount.ts` and `scripts/vue3-ready/**`.
- **Checkpoint 1 (session 1): tooling and bootstrap**
  - Dependencies: section 1. Remove `@pedrolamas/plugin-vue2`, `vue-template-compiler`, `vue-class-component` and `vue-property-decorator`. Add `@vitejs/plugin-vue`, `vite-plugin-vuetify`, `vue-facing-decorator`, `vue-tsc`, `@vue/test-utils` and `eslint-plugin-vuetify`.
  - `vite.config.ts`: `vue()`, `vuetify({ autoImport: true })`, and `Components({ dts: true })` without `VuetifyResolver`. Keep `oxc.decorator.legacy`. Keep the `vuetify` entry in `manualChunks`.
  - `tsconfig.json`: drop the `vuex` path override and the `./node_modules/vuetify/types` typeRoot, and add `vueCompilerOptions` for vue-tsc.
  - `src/types/vue-augment.d.ts`: `declare module 'vue' { interface ComponentCustomProperties { $store: Store<any>; $socket: WebSocketClient; $toast: ToastPluginApi } }`. `Store<any>` keeps today's untyped `$store` behaviour on purpose (R5).
  - `src/main.ts`: `createApp(App)` with `.use(vuetify).use(router).use(store).use(i18n).use(ToastPlugin, { duration: 3000 })`, `app.directive(...)` for `longpress`, `responsive-class` and `observe-visibility`, `app.component('EChart', ECharts)`, `app.component('LoadImage', ...)` and `app.component('OverlayScrollbars', ...)`. The WebSocket plugin uses `app.config.globalProperties.$socket` and `setSocket()`. Theme init uses `vuetify.theme.change(mode !== 'light' ? 'dark' : 'light')`.
  - `src/plugins/vuetify.ts`: `createVuetify` with `theme.defaultTheme: 'dark'`, `theme.variations` for the colours that need `-lighten-N` CSS variables (section 4.3), `icons: { defaultSet: 'mdi', aliases, sets: { mdi } }` from `vuetify/iconsets/mdi-svg`, `display: { mobileBreakpoint: 768, thresholds: { xs: 0, sm: 600, md: 960, lg: 1264, xl: 1904 } }` to keep the Vuetify 2 breakpoints (section 4.6), and `directives: { Touch, Ripple }`. Add `import 'vuetify/styles'`.
  - `src/plugins/i18n.ts`: `createI18n({ legacy: false, globalInjection: true, locale, fallbackLocale, messages: {}, warnHtmlMessage: false })`. `setAndLoadLocale` uses `i18n.global.setLocaleMessage` and `i18n.global.locale.value`. Change the 38 `i18n.t(` calls in 5 files to `i18n.global.t(`, and the 3 `$tc(key, n, named)` calls to `$t(key, n, { named })`.
  - `src/plugins/router.ts`: `createRouter({ history: createWebHistory(import.meta.env.BASE_URL), routes })`. `src/routes/index.ts`: replace the Vue 2 `AsyncComponent`/`Component` types with `RouteComponent`.
  - `src/store/index.ts`: `createStore(...)`. Drop `Vue.use(Vuex)`. `src/plugins/reactivity.ts` bodies become plain assignment and `delete`.
  - `TheEventNotifier.vue`: rewrite `render(h)` with `h` from `vue`. `DynamicCamLoader.ts` and `CodemirrorAsync.ts`: change `Vue.component(...)` to `defineAsyncComponent`.
- **Checkpoint 2 (session 2): codemods across `src/`**
  - Run `scripts/vue3-codemods/run-all.mjs src` (class components, activator slots, model props, runtime API), then the `eslint-plugin-vuetify` autofix on all `.vue` files. Fix the reported leftovers only as far as needed for the app to compile and render. Cosmetic leftovers are recorded for the area phases.
  - Convert `vuedraggable` in its 8 files to 4.1.0's `#item="{ element }"` + `item-key` form. The app does not run without this.
  - `src/plugins/vuetify2Shims.ts`: register temporary global components named `VListItemContent`, `VListItemIcon`, `VListItemAvatar`, `VSubheader`, `VSimpleTable`, `VSimpleCheckbox`, `VTabsItems`, `VTabItem`, `VExpansionPanelHeader` and `VExpansionPanelContent`. Each is a thin wrapper over its Vuetify 3 equivalent (section 4.1) and logs a one-time dev warning naming the file. B11 deletes them.
  - Rewrite the 3 component and mixin tests that use `new X({ propsData })` / `new Mixin()` to `@vue/test-utils` 2 `mount` through `tests/setup/mount.ts` (section 5.1).
- **Checkpoint 3 (session 3): CSS variables, selectors, green-up**
  - Global CSS: rewrite `var(--v-<color>-base)` as `rgb(var(--v-theme-<color>))` and `--v-<color>-lighten<n>` as `rgb(var(--v-theme-<color>-lighten-<n>))` (44 uses in 20 files, section 4.3), so that colours are right before B10 polishes the theme.
  - Change `.v-application.theme--dark|light` selectors to `.v-theme--dark|light` where Vuetify sets the class. **Keep** `html.theme--dark|light`, which `App.vue` sets itself (lines 357–358).
  - `cypress/demo/selectors.ts`: switch every constant to its Vuetify 3 value (section 5.3).
  - Set up the ratchet (3.3): `scripts/vue3-ready/typecheck.mjs`, plus `eslint.config.mjs` reading `scripts/vue3-ready/*.txt`, changing `flat/vue2-recommended` to `flat/recommended`, and adding `eslint-plugin-vuetify`. Write `scripts/vue3-ready/b1.txt` listing `src/main.ts`, `src/App.vue`, `src/plugins/**`, `src/store/**`, `src/routes/**`, `src/types/**`, `src/directives/**` and `src/components/mixins/**`.
  - CI: run on `migration/**`.
- **Entry:** `vue2-final` tagged, B0 go, A1–A7 merged.
- **Exit:** all six gates pass on `migration/vue3`. The app boots against the demo printer, and all 146 demo `it()`s and the e2e smoke test pass. No Vue 2 package remains in `package.json`.
- **Verify:** `npm run verify && npm test && demo/demo.sh test`, plus `git grep -nE "vue-class-component|vue-property-decorator|from 'vuetify/lib|Vue\.(use|component|directive|set|delete|observable)\(" -- src` finds nothing.

#### Area phases B2–B10: common definition

Every area phase does the same things, limited to the files it owns:

1. Remove all use of the B1 shims in its files and convert to real Vuetify 3 structure (section 4.1).
2. Fix every `eslint-plugin-vuetify` `recommended` error and every `vue-tsc` error in its files.
3. Replace Vuetify 2 internal selectors in its scoped styles (section 4.7), and change `::v-deep` to `:deep()`.
4. Compare against the A1 visual baseline screenshots for its pages and fix layout regressions: density, button variants, list spacing.
5. Add `scripts/vue3-ready/<phase-id>.txt` with its globs.
6. It does **not** edit hotspots (3.2) or Cypress specs. A failing demo spec is fixed in the component. If the spec itself has to change, that goes in a request file.

- **Entry for each:** B2 merged into `migration/vue3` (B10 needs only B1), and the phase branch is rebased on the current `migration/vue3`.
- **Exit for each:** all gates pass with its `.txt` added, no shim tag remains in its globs (`git grep -nE "<v-(list-item-content|list-item-icon|list-item-avatar|subheader|simple-table|simple-checkbox|tabs-items|tab-item|expansion-panel-header|expansion-panel-content)\b" -- <globs>` finds nothing), and its pages are visually checked against the baseline.
- **Verify for each:** `npm run verify && npm test && demo/demo.sh test`

| ID  | Owns (globs, disjoint)                                                                                                                                                                                                                                                                                                                              | Files              | Special attention                                                                                                                                                                                                                                                                                            | Size |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| B2  | `src/components/ui/**`, `src/components/inputs/**`                                                                                                                                                                                                                                                                                                  | 27 (+2 from A2/A3) | `Panel.vue` is used by 84 files, so this phase runs before the other areas. `Codemirror.vue` (`v-model`), `ColorPicker.vue` (`update:color` no longer exists in v3, see 4.4), `NumberInput`/`MoveToInput` (text-field slots `append`/`append-outer`)                                                         | 2    |
| B3  | `src/components/panels/{Machine,Heightmap,ToolheadControls,Extruder,Spoolman}/**`, `src/components/panels/{ExtruderControlPanel,ToolheadControlPanel,MachineSettingsPanel,SpoolmanPanel,KlippyStatePanel,MinSettingsPanel}.vue`, `src/components/dialogs/{Devices,Heightmap,Spoolman,Emergency}*.vue`, `src/pages/{Machine,Heightmap}.vue`          | ~66                | `ConfigFilesPanel.vue` (`v-data-table` with a full-row `#item` slot and `isSelected, select`), `SpoolmanChangeSpoolDialog.vue` (data table), `UpdatePanel/*` (`.v-data-table__*` CSS)                                                                                                                        | 2    |
| B4  | `src/components/panels/{Mmu,Afc}/**`, `src/components/panels/{MmuPanel,AfcPanel}.vue`, `src/components/dialogs/{Mmu,Afc}*.vue`                                                                                                                                                                                                                      | ~60                | `MmuEditTtgMapDialogDetails.vue` (data table); `theme--dark` CSS in `Mmu*` (8 hits); `.v-application` in `AfcPanelExtruder`/`AfcPanelUnitLane`                                                                                                                                                               | 2    |
| B5  | `src/components/panels/{Gcodefiles,Status,PrintHero,History,Timelapse}/**`, `src/components/panels/{GcodefilesPanel,HistoryListPanel,HistoryStatisticsPanel,JobqueuePanel,StatusPanel,PrintHeroPanel}.vue`, `src/components/dialogs/{Start,History,Gcodefiles,Timelapse,Jobqueue,Add,Confirmation}*.vue`, `src/pages/{Files,History,Timelapse}.vue` | ~68                | 3 of the 8 data tables (`GcodefilesPanelTable`, `HistoryListPanel`, `TimelapseFilesPanel`: selection, sorting, custom headers, `:options` sync); `StatusPanel` tabs (`print-hero.cy.ts`); context menus (`EventBus`); `JobqueuePanel` draggable                                                              | 3    |
| B6  | `src/components/panels/{Temperature,Miscellaneous}/**`, `src/components/panels/{TemperaturePanel,MiscellaneousPanel,LedEffectsPanel,MacrogroupPanel,MacrosPanel,MiniconsolePanel,WebcamPanel,FarmPrinterPanel}.vue`, `src/components/dialogs/{Macro,Miscellaneous,The,About}*.vue`                                                                  | ~42                | `temperature-cards.cy.ts` (checkbox ripple selector, tooltip), `FarmPrinterPanel` (`v-hover` slot), macros `v-item-group` (`redesigned-shell.cy.ts`)                                                                                                                                                         | 2    |
| B7  | `src/components/settings/**`                                                                                                                                                                                                                                                                                                                        | 50                 | `SettingsAppearanceTab.vue` (colour picker, `v-select` `#item` slots, `@Inject`), `SettingsCommandPaletteTab`, `SettingsMacrosTabExpert`, `SettingsNavigationTab`, `Dashboard/Sortable*` (draggable), `SettingsGCodeViewerTab`                                                                               | 2    |
| B8  | `src/components/shell/**`, `src/components/helm/**`, `src/components/The*.vue` (14), `src/components/notifications/**`                                                                                                                                                                                                                              | 42                 | `TheSettingsMenu`, `TheCommandPalette` (dialog `content-class`, tabs), `TheTopbar`/`TheSidebar` (`v-app-bar`, `v-navigation-drawer`: `app`, `clipped` and `mini-variant` are gone in v3), `TheEditor` (`v-treeview`, snackbar `#action`), `TheUpdateDialog` (data table). The demo specs lean on these most. | 2    |
| B9  | `src/pages/{Dashboard,Console,Farm,Viewer,Webcam,PageNotFound}.vue`, `src/components/webcams/**`, `src/components/charts/**`, `src/components/console/**`, `src/components/gcodeviewer/**`                                                                                                                                                          | 35                 | `gcodeviewer/Viewer.vue` (WebGL `@sindarius/gcodeviewer`, snackbars), `HeightmapChart.vue` (`echarts-gl`), `CodeStream.vue` (`@PropSync`), `DynamicCamLoader.ts`                                                                                                                                             | 2    |
| B10 | `src/assets/styles/**`, `src/plugins/{themeTokens,shellTheme,themeMode,klipperScreenTheme,themeFile}.ts`, `src/components/mixins/theme.ts`, `cypress/demo/{theming,theming-shell,mode-toggle}.cy.ts`                                                                                                                                                | 16                 | `themeTokens.css` (74 `.v-application` selectors), `shell.css` (842 lines, `.v-btn--has-bg`, `.v-input__slot`, `.v-menu__content`, `.v-tabs-bar`), the toolbar heights of 48px and 40px asserted in `theming.cy.ts`, and the CSS variable format (section 4.3)                                               | 2    |

B3–B10 are parallel. Their globs do not overlap. The `src/components/dialogs/` prefixes are assigned exactly once. B1 adds `scripts/vue3-ready/check-overlap.mjs`. It expands every glob in the table above against `git ls-files src` and fails if a file matches two phases or no phase. Run it before B3 starts and in every area PR.

#### B11. Finalise (2 sessions)

- **Files:** hotspots, `src/plugins/vuetify2Shims.ts` (delete), `scripts/vue3-ready/**` (delete), `scripts/vue3-codemods/**` and `tests/codemods/**` (delete once #10 and #11 have landed, section 7.3), `docs`, `CLAUDE.md`, `AGENTS.md`, `agent_docs/**`.
- **Work:**
  - Delete the shims and the ratchet. Turn on `eslint-plugin-vuetify` `recommended` for all of `src`, and make `typecheck` run `vue-tsc --noEmit -p .`.
  - Apply the open `docs/vue3-migration/requests/*.md` and delete them.
  - Update the docs (section 8).
  - Merge `origin/develop` one last time and replay its changes (7.2). Open the PR `migration/vue3` → `develop`.
- **Entry:** B3–B10 merged.
- **Exit:** all gates pass with no ratchet, `git grep -nE "vuetify2Shims|vue3-ready" -- .` finds nothing, and the docs are updated.
- **Verify:** `npm run verify && npm test && demo/demo.sh test`

---

## 4. Vuetify 2 → 3 changes this code base actually uses

Counts are `git grep` hits in `src/` on `efa598c`. Multi-line opening tags are common: 584 `<v-...` tags have their attributes on the next lines, so single-line prop counts below are **lower bounds**. The authoritative list is what `eslint-plugin-vuetify` reports in B1.

### 4.1 Components

| Vuetify 2 tag (uses)                                                                                                                                                                                                                                                                                                                 | Vuetify 3                                                                | Notes                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `v-list-item-content` (19)                                                                                                                                                                                                                                                                                                           | removed                                                                  | Content goes directly in `v-list-item`, or in its `title`/`subtitle` slots. Shimmed in B1.                                                                                                                                                                                                           |
| `v-list-item-icon` (10)                                                                                                                                                                                                                                                                                                              | removed                                                                  | `prepend-icon` / `#prepend`                                                                                                                                                                                                                                                                          |
| `v-list-item-avatar` (1)                                                                                                                                                                                                                                                                                                             | removed                                                                  | `v-avatar` in `#prepend`                                                                                                                                                                                                                                                                             |
| `v-list-item-action` (6)                                                                                                                                                                                                                                                                                                             | `v-list-item-action`                                                     | still exists. Layout differs (put it in `#append`).                                                                                                                                                                                                                                                  |
| `v-list-item-title` / `-subtitle` (25 / 9)                                                                                                                                                                                                                                                                                           | same                                                                     |                                                                                                                                                                                                                                                                                                      |
| `v-subheader` (17)                                                                                                                                                                                                                                                                                                                   | `v-list-subheader`                                                       |                                                                                                                                                                                                                                                                                                      |
| `v-simple-table` (5)                                                                                                                                                                                                                                                                                                                 | `v-table`                                                                |                                                                                                                                                                                                                                                                                                      |
| `v-simple-checkbox` (8)                                                                                                                                                                                                                                                                                                              | `v-checkbox-btn`                                                         |                                                                                                                                                                                                                                                                                                      |
| `v-tabs-items` (2) / `v-tab-item` (8)                                                                                                                                                                                                                                                                                                | `v-tabs-window` / `v-tabs-window-item` (or `v-window` / `v-window-item`) | `v-tab` `href="#x"` becomes `value="x"`                                                                                                                                                                                                                                                              |
| `v-expansion-panel-header` / `-content` (in 3 files)                                                                                                                                                                                                                                                                                 | `v-expansion-panel-title` / `-text`                                      |                                                                                                                                                                                                                                                                                                      |
| `v-data-table` (8, in `TheUpdateDialog`, `MmuEditTtgMapDialogDetails`, `SpoolmanChangeSpoolDialog`, `GcodefilesPanelTable`, `HistoryListPanel`, `ConfigFilesPanel`, `Status/Gcodefiles`, `TimelapseFilesPanel`)                                                                                                                      | `v-data-table`                                                           | headers `text`→`title`, `value`→`key`; `item-key`→`item-value`; `sort-by` becomes `[{ key, order }]` and `sort-desc` is removed; `#item` slot props become `{ item, index, internalItem, isSelected(item), toggleSelect(item) }` (functions, no `select`); `:options.sync` becomes `@update:options` |
| `v-treeview` (1, `TheEditor.vue`)                                                                                                                                                                                                                                                                                                    | `v-treeview` (in core, not labs: present in 3.13.8 `lib/components`)     | different item and activation API                                                                                                                                                                                                                                                                    |
| `v-hover` (1, `FarmPrinterPanel.vue`)                                                                                                                                                                                                                                                                                                | `v-hover`                                                                | slot `{ hover }` becomes `{ isHovering, props }` and needs `v-bind="props"`                                                                                                                                                                                                                          |
| `v-overlay` (1)                                                                                                                                                                                                                                                                                                                      | `v-overlay`                                                              | `value` becomes `model-value`, `absolute` becomes `contained`                                                                                                                                                                                                                                        |
| `v-app-bar` / `v-app-bar-nav-icon` / `v-navigation-drawer` / `v-main` / `v-app` (1 each)                                                                                                                                                                                                                                             | same names                                                               | `app` and `clipped` removed (layout is automatic), `mini-variant` becomes `rail`                                                                                                                                                                                                                     |
| `v-btn-toggle` (12), `v-item-group` (15)                                                                                                                                                                                                                                                                                             | same                                                                     | `.v-btn--active` becomes `.v-btn--selected`                                                                                                                                                                                                                                                          |
| `v-color-picker` (15)                                                                                                                                                                                                                                                                                                                | same                                                                     | the `update:color` event is gone (it emits `update:modelValue` in the input format). `src/types/vuetify.ts` `VColorPickerColor` goes away.                                                                                                                                                           |
| `v-snackbar` (8)                                                                                                                                                                                                                                                                                                                     | same                                                                     | `#action="{ attrs }"` (6) becomes `#actions`; `top/right/bottom` become `location`                                                                                                                                                                                                                   |
| `v-timeline` / `-item` (2 / 5)                                                                                                                                                                                                                                                                                                       | same                                                                     | `dense` becomes `density`, `small` becomes `size`, `left/right` become `side`                                                                                                                                                                                                                        |
| `v-img` (4), `v-badge` (2), `v-chip` (15), `v-alert` (27), `v-card*`, `v-divider`, `v-spacer`, `v-progress-*`, `v-slider`, `v-textarea`, `v-combobox`, `v-autocomplete`, `v-select`, `v-switch`, `v-checkbox`, `v-text-field`, `v-tooltip`, `v-menu`, `v-dialog`, `v-form`, `v-toolbar*`, `v-expand-transition`, `v-fade-transition` | same names                                                               | prop, slot and event changes below                                                                                                                                                                                                                                                                   |

No `v-layout`/`v-flex`, `v-list-item-group`, `v-overflow-btn` or `v-data-iterator` are used.

### 4.2 Grid

`v-row` (327), `v-col` (482) and `v-container` (33) keep their names. Props such as `cols`, `sm`, `md`, `lg`, `no-gutters` (6), `dense`, `align` and `justify` carry over (62 single-line `cols/sm/md/lg` uses in 15 files). What changes are the **rendered classes**: `.row` becomes `.v-row` and `.col-N` becomes `.v-col-N`. They are used in 9 places in 4 `src/` files (`HistoryListPanelDetailsDialog.vue` and `HistoryListPanelNoteDialog.vue` `::v-deep .os-content .row`, and others) and in Cypress (`.v-main .row` 4 times: `support.ts`, `print-hero.cy.ts`).

### 4.3 Theming and CSS variables

| Vuetify 2                                                                                                                                        | Vuetify 3                                                                                                                                          | Uses                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `theme: { dark: true, options: { customProperties: true } }`                                                                                     | `theme: { defaultTheme: 'dark' }`. CSS variables are always on.                                                                                    | `src/plugins/vuetify.ts`                                                                                  |
| `--v-primary-base` (hex)                                                                                                                         | `--v-theme-primary` is an **`r,g,b` triplet** (verified in 3.13.8 `composables/theme.js`, `genCssVariables`), so use `rgb(var(--v-theme-primary))` | 16 `--v-primary-base`, 9 `--v-error-base`, 4 `--v-success-base`, 1 each `--v-warning/info/secondary-base` |
| `--v-primary-lighten1` etc.                                                                                                                      | `theme.variations: { colors: [...], lighten: n, darken: n }` generates `--v-theme-primary-lighten-1`                                               | 9 `--v-primary-lighten*`, 4 `--v-secondary-lighten*`                                                      |
| `.theme--dark` / `.theme--light` on `.v-application` and components                                                                              | `.v-theme--dark` / `.v-theme--light` (`${prefix}theme--${name}`, verified)                                                                         | 74 hits in 30 `src/` files. **Mainsail's own `html.theme--*`** class (set in `App.vue`) stays.            |
| `$vuetify.theme.dark` (26)                                                                                                                       | read: `$vuetify.theme.global.current.dark`; write: `vuetify.theme.change('dark' \| 'light')` (exists in 3.13.8)                                    | `App.vue`, `mixins/theme.ts`, others                                                                      |
| `$vuetify.theme.themes.{dark,light}.primary = x` (2)                                                                                             | `$vuetify.theme.themes.{dark,light}.colors.primary = x`                                                                                            | `App.vue` (B0 question 5)                                                                                 |
| `$vuetify.theme.currentTheme.warning`                                                                                                            | `$vuetify.theme.current.colors.warning`                                                                                                            | `App.vue`                                                                                                 |
| `vuetify.framework.theme.dark = ...`                                                                                                             | `vuetify.theme.change(...)`                                                                                                                        | `main.ts`                                                                                                 |
| `red--text` style classes (52 in 29 files: `red` 16, `error` 8, `primary` 7, `info` 5, others)                                                   | `text-red`, `text-error`, ...                                                                                                                      |                                                                                                           |
| `grey lighten-2` style background modifiers (19 in 13 files)                                                                                     | `bg-grey-lighten-2`                                                                                                                                |                                                                                                           |
| `text--primary` / `text--secondary` / `text--disabled` (70 in 40 files)                                                                          | `text-high-emphasis` / `text-medium-emphasis` / `text-disabled`                                                                                    |                                                                                                           |
| Typography classes in `class=""`: `body-2` 32, `caption` 10, `overline` 10, `subtitle-1` 10, `subtitle-2` 9, `body-1` 7, `title` 5, `headline` 3 | `text-body-2`, `text-caption`, `text-overline`, `text-subtitle-1/2`, `text-body-1`, `text-h6`, `text-h5`                                           | `eslint-plugin-vuetify` `no-deprecated-typography` fixes these                                            |
| Mainsail's `--v-btn-text-primary` (3), `--v-toolbar-base` (2)                                                                                    | these are Mainsail-defined names that happen to start with `--v-`. Rename them to `--ms-*` in B10 so they cannot clash with Vuetify 3 variables.   | `App.vue`, `themeTokens.css`                                                                              |

### 4.4 v-model and events

| Vuetify 2                                                                                          | Vuetify 3                                                                                 | Uses (single-line)                                                    |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `v-model` on Vuetify inputs                                                                        | same (`modelValue`)                                                                       | 515 `v-model=` in 162 files, no change                                |
| `:value=` on `v-dialog`/`v-menu`/`v-navigation-drawer`/`v-snackbar`/`v-tooltip`                    | `:model-value=`                                                                           | 9 in 8 files                                                          |
| `@input=` on Vuetify components                                                                    | `@update:model-value=`                                                                    | part of 9 in 6 files (`ShellTabs` emits its own `input`, which stays) |
| `@change=` on inputs, selects, checkboxes, sliders                                                 | `@update:model-value=` (slider end: `@end`)                                               | 35 in 21 files                                                        |
| `:input-value=` (checkbox, switch, list item, chip)                                                | `:model-value=` or `:active=`                                                             | 7 in 5 files                                                          |
| `@click:append` / `append-icon` / `append-outer-icon` / `#append` / `#append-outer` on text fields | `@click:append-inner` / `append-inner-icon` / `append-icon` / `#append-inner` / `#append` | 2 / 17 / 5 / 2                                                        |
| `item-text` / `item-value`                                                                         | `item-title` / `item-value`                                                               | 3 / 1                                                                 |
| `@VModel` components (39 files)                                                                    | parent `v-model` unchanged; component now uses `modelValue`/`update:modelValue`           | B1 codemod                                                            |

### 4.5 Slots

| Vuetify 2                                                       | Vuetify 3                                                                         | Uses                                                                                                                                                        |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `#activator="{ on, attrs }"` + `v-bind="attrs" v-on="on"`       | `#activator="{ props }"` + `v-bind="props"`                                       | **125 slots in 76 files** (124 `v-on="on"`, 119 `v-bind="attrs"`); A5 codemod                                                                               |
| `#item="{ item }"` on `v-select`/`v-combobox`                   | `#item="{ item, props }"` with `<v-list-item v-bind="props">`, data in `item.raw` | `SettingsAppearanceTab` (3), `SettingsCommandPaletteTab`, `SpoolmanChangeSpoolDialog`, `MmuEditTtgMapDialogDetails`, `TheUpdateDialog`, `Status/Gcodefiles` |
| `#item="{ index, item, isSelected, select }"` on `v-data-table` | see 4.1                                                                           | `GcodefilesPanelTable`, `HistoryListPanel`, `ConfigFilesPanel`, `TimelapseFilesPanel`                                                                       |
| `#action="{ attrs }"` on `v-snackbar`                           | `#actions`                                                                        | 6 (`TheEditor`, `TheTopbar`, `TheUploadSnackbar`, `Viewer` ×2, `ConfigFilesPanel`)                                                                          |
| `#no-data`                                                      | same                                                                              | 8                                                                                                                                                           |
| `#label`, `#prepend`, `#append`, `#default`, `#img`             | mostly the same (text-field `append` meaning shifts, see 4.4)                     | 2 / 3 / 5 / 11 / 1                                                                                                                                          |
| Mainsail `Panel` slots `#buttons` (78), `#icon` (1)             | unchanged (not Vuetify)                                                           | —                                                                                                                                                           |

### 4.6 Breakpoints and display

- `$vuetify.breakpoint.*` (21 hits in 8 files: `mdAndUp` 6, `smAndDown` 4, `lgAndUp` 4, `smAndUp` 2, `mdAndDown` 2, `xs`, `xl`, `mobile`) becomes `$vuetify.display.*`, with the same property names (verified in 3.13.8 `composables/display.d.ts`).
- The Vuetify 3 default thresholds differ from Vuetify 2's: lg starts at 1280 instead of 1264, xl at 1920 instead of 1904, and v3 adds xxl. B1 sets `display.thresholds` to the v2 values so layouts do not shift. `mobileBreakpoint: 768` carries over. The demo specs run at 1500×1100 (lg in both), and `helm-narrow.cy.ts` tests the narrow layout.
- `mobile-breakpoint=` props (5) on data tables and drawers: check each one in its area phase.

### 4.7 Props

| Vuetify 2 prop (single-line uses)                                                                                                                                                              | Vuetify 3                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `dense` (255 in 92 files)                                                                                                                                                                      | `density="compact"` (`v-row` keeps `dense`)                                             |
| `outlined` (219 in 69)                                                                                                                                                                         | `variant="outlined"`                                                                    |
| `text` on `v-btn` (130 in 62)                                                                                                                                                                  | `variant="text"`                                                                        |
| `depressed` (3)                                                                                                                                                                                | `variant="flat"`                                                                        |
| `x-small/small/large/x-large` (433 in 127; 74 on `v-btn`, 236 combined size or position props on `v-icon`)                                                                                     | `size="x-small"` etc.                                                                   |
| `tile` (142 in 83; 92 on `v-btn`)                                                                                                                                                              | `rounded="0"`                                                                           |
| `left/right/top/bottom` booleans (223 in 111; 77 on `v-tooltip`)                                                                                                                               | `location="top"` etc. On `v-icon` inside a button, `left`/`right` become `start`/`end`. |
| `offset-y`/`offset-x` (56 in 45; 46 on `v-menu`; also `:offset-y="true"` forms)                                                                                                                | removed (default)                                                                       |
| `absolute`/`fixed` (65 in 44)                                                                                                                                                                  | `location` + `position`, case by case                                                   |
| `filled`/`solo` (11 in 5)                                                                                                                                                                      | `variant="filled"` / `variant="solo"`                                                   |
| `background-color` (51 in 27)                                                                                                                                                                  | `bg-color`                                                                              |
| `hide-details` (306 in 73)                                                                                                                                                                     | same                                                                                    |
| `two-line`/`three-line` (53 in 24 combined with `link`)                                                                                                                                        | `lines="two"` / `lines="three"` (`link` stays)                                          |
| `app`/`clipped` (6 in 3)                                                                                                                                                                       | removed                                                                                 |
| `icon` on `v-btn` (100 in 77)                                                                                                                                                                  | same boolean, or `:icon="mdiX"`                                                         |
| `color=` (241), `:loading` (81), `disabled` (442), `max-width` (39), `close-on-content-click` (36), `content-class` (7), `attach` (3), `persistent-hint` (2), `counter` (10), `scrollable` (3) | same                                                                                    |

### 4.8 Icons (`@mdi/js`)

- Vuetify 2: `icons: { iconfont: 'mdiSvg' }`, with path strings passed as slot text (`<v-icon>{{ mdiX }}</v-icon>`, 509 inline plus 39 multi-line `<v-icon>` blocks) and as props (`append-icon="..."`, 17).
- Vuetify 3: `import { aliases, mdi } from 'vuetify/iconsets/mdi-svg'` (present in 3.13.8 `lib/iconsets`) and `icons: { defaultSet: 'mdi', aliases, sets: { mdi } }`. Slot text still works: 3.13.8 `VIcon.js` reads the default slot's text node as the icon (`slotIcon`). So the 548 slot usages need **no change**, and the 213 files importing `@mdi/js` stay as they are. `:icon="mdiX"` is preferred for new code.

### 4.9 Vuetify 2 internal classes used in `src/` styles (28 files)

These must be rewritten by hand or deleted in the owning area phase. They have no automatic equivalent: `v-input__slot` (7), `v-toolbar__title` (5), `v-toolbar__content` (4), `v-text-field__slot` (4), `v-menu__content` (4), `v-data-table__wrapper` (4), `v-input__control` (3), `v-timeline-item__*` (7), `v-progress-circular__underlay` (2), `v-picker__body` (2), `v-input__append-inner` (2), `v-icon__svg` (2), `v-data-table-header__icon` (2), `v-treeview-node__level` (2), `v-select__selections`, `v-snack__wrapper`, `v-navigation-drawer__{image,content}`, `v-data-table__{table,expanded,empty-wrapper}`, `v-card__{text,actions}`, `v-alert__{icon,border}`, `v-tooltip__content`, `v-text-field__details` (1 each), and in `shell.css`/`themeTokens.css`: `.v-btn--has-bg` (5), `.v-tabs-bar`, `.v-tabs-items`, `.v-text-field--outlined`, `.v-text-field--solo`, `.v-dialog--fullscreen`. The `v-toast__*` classes (3) belong to vue-toast-notification and stay.

---

## 5. Test strategy

### 5.1 Unit tests (Vitest)

- **There are no `@vue/test-utils` v1 tests to port.** The package is not installed. Of the 921 tests in 28 files, all but 4 files are plain TypeScript tests of store getters, mutations and plugins. They do not change apart from the seams in A4.
- The 4 files that touch Vue:
  - `tests/components/MarkdownPreview.spec.ts` uses `new MarkdownPreview({ propsData })` and `$destroy()`. **Preferred (B1):** move `renderedMarkdown` into a pure function in `src/plugins/` and test that, so the test no longer needs Vue. **Fallback:** `mount(MarkdownPreview, { props })` from `@vue/test-utils` 2 in B1.
  - `tests/components/mixins/zoffset.spec.ts` and `settingsGeneralDatabase.spec.ts` use `new Mixin()` and `Object.defineProperty($store/$t)`. In Vue 3 a class decorated with `vue-facing-decorator` cannot be instantiated as a component. B1 rewrites these as `mount(defineComponent({ mixins: [toNative(Mixin)], template: '<div/>' }), { global: { mocks: { $store, $t } } })` through `tests/setup/mount.ts`.
  - `tests/store/gui/dashboardLayouts.spec.ts` stubs `Vue.$socket`. A4 changes it to `setSocket()`.
- `tests/plugins/shellNavigation.spec.ts` reads `src/routes/index.ts` and `src/components/TheSettingsMenu.vue` as text and matches `name: '...'`. The codemods must keep those literals, and A5 adds a fixture for it.
- `tests/setup/mount.ts` (B1) creates `createVuetify()`, a test i18n and a mock store, for any new component tests.
- **About the 1,200+ figure:** develop has 921 tests. If PRs #10 and #11 land first (section 7.3), their 20 or so new spec files are expected to bring the count near the brief's figure. They are almost all plugin and store tests, which survive unchanged. `tests/components/ShellHomeEditor.spec.ts` and `TheCommandPalette.spec.ts` in #11 need checking for `new Component(...)` patterns at merge time.
- Gate: the test count must not drop between phases. Every PR reports `Tests N passed` and N is ≥ the previous N.

### 5.2 Cypress

- 10 demo specs (146 `it()`) and 1 e2e smoke test. **No `data-cy` or `data-test` attributes exist.** Specs select by Vuetify classes, Mainsail classes and text.
- Stability approach:
  1. A1 puts every Vuetify selector in `cypress/demo/selectors.ts`. B1 changes values only in that file.
  2. Prefer Mainsail-owned hooks for anything new: `.command-palette`, `.status-panel`, `.panel-toolbar`, `.temperature-card__presets`, `[data-setting=...]`, `html.theme--dark|light` (Mainsail sets this in `App.vue`), and the new `data-tab`.
  3. The A1 visual baseline gives a reference for each page.
- `notifications.cy.ts` asserts `.v-toast__item` 10 times. vue-toast-notification 3.1.3 keeps that class (verified), so no change.

### 5.3 Cypress selectors that depend on Vuetify 2 classes

The brief named `v-list-item__` and `v-dialog__content`. **Neither occurs** in `cypress/` (0 hits). The list below is what does occur (`git grep -hoE '\.v-[a-z_-]+' -- cypress`).

| Vuetify 2 selector                                                                                                                                            | Hits                                               | Vuetify 3 equivalent                                                                                              | Verified in 3.13.8                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `.v-dialog--active`                                                                                                                                           | **63** (8 specs + `support.ts`)                    | `.v-dialog.v-overlay--active`                                                                                     | `v-overlay--active` set in `VOverlay` (`vuetify.js` l.13014); `.v-dialog` in CSS |
| `.v-dialog--active.command-palette`                                                                                                                           | 2                                                  | `.v-overlay--active .command-palette` (`content-class` now goes on `.v-overlay__content`)                         | partly. Check in B1 where `content-class` lands.                                 |
| `.menuable__content__active`                                                                                                                                  | 12                                                 | `.v-menu.v-overlay--active .v-overlay__content` (for tooltips `.v-tooltip.v-overlay--active .v-overlay__content`) | `.v-overlay__content` 65 CSS hits; `menuable__content` 0                         |
| `.v-menu__content`                                                                                                                                            | 1                                                  | `.v-menu > .v-overlay__content`                                                                                   | yes                                                                              |
| `.v-tooltip__content.menuable__content__active`                                                                                                               | 1                                                  | `.v-tooltip.v-overlay--active .v-overlay__content`                                                                | yes                                                                              |
| `.v-tab--active`                                                                                                                                              | 6                                                  | `.v-tab--selected`                                                                                                | `selectedClass: 'v-tab--selected'`                                               |
| `.v-tab[href="#status"]` etc.                                                                                                                                 | 6                                                  | `[data-tab="status"]` (added in A1)                                                                               | v3 tabs render no `href`                                                         |
| `.v-window-item--active`                                                                                                                                      | 3                                                  | `.v-window-item--active` (unchanged)                                                                              | default selected class                                                           |
| `.v-input--selection-controls__ripple`                                                                                                                        | 6                                                  | `.v-selection-control__input`                                                                                     | 22 CSS hits                                                                      |
| `.v-input--checkbox`                                                                                                                                          | 1                                                  | `.v-checkbox`                                                                                                     | yes                                                                              |
| `.v-input--switch`                                                                                                                                            | 1                                                  | `.v-switch`                                                                                                       | yes                                                                              |
| `.v-color-picker__input input`                                                                                                                                | 3                                                  | `.v-color-picker-edit__input input`                                                                               | 7 CSS hits                                                                       |
| `.v-slider__thumb-container`                                                                                                                                  | 2                                                  | `.v-slider-thumb`                                                                                                 | 7 CSS hits                                                                       |
| `.v-application` + `have.class 'theme--dark'`                                                                                                                 | 17 / 15                                            | `.v-application` + `v-theme--dark`                                                                                | `.v-application` 1 CSS hit; `${prefix}theme--${name}`                            |
| `html` + `have.class 'theme--light'`                                                                                                                          | in 3 specs                                         | unchanged (Mainsail-owned)                                                                                        | —                                                                                |
| `getComputedStyle(.v-application).getPropertyValue('--v-...')` (`theming*.cy.ts`)                                                                             | 6                                                  | `--v-theme-*` triplets, or Mainsail `--shell-*` variables on `html`                                               | B10 owns these specs                                                             |
| `.v-main .row`                                                                                                                                                | 4                                                  | `.v-main .v-row`                                                                                                  | grid class change                                                                |
| `.v-btn.warning--text`, `.v-btn.success--text`                                                                                                                | 2                                                  | `.v-btn.text-warning`, `.v-btn.text-success`                                                                      | theme class generator l.248                                                      |
| `.v-btn--icon`                                                                                                                                                | 1                                                  | `.v-btn--icon` (unchanged)                                                                                        | 10 CSS hits                                                                      |
| `.v-btn-toggle`                                                                                                                                               | 8                                                  | unchanged                                                                                                         | 11 CSS hits                                                                      |
| `.v-main`, `.v-app-bar`, `.v-navigation-drawer`, `.v-btn`, `.v-list-item`, `.v-alert`, `.v-tab`, `.v-chip`, `.v-icon`, `.v-input`, `.v-item-group`, `.v-card` | 15 / 9 / 2 / 24 / 17 / 13 / 11 / 2 / 4 / 2 / 2 / 1 | unchanged block names                                                                                             | CSS hits for each                                                                |
| `.v-toast`, `.v-toast__item`                                                                                                                                  | 1 / 10                                             | unchanged (vue-toast-notification 3.1.3)                                                                          | `theme-sugar.css`                                                                |

Panel toolbar heights asserted in `theming.cy.ts` (48px default, 40px compact) depend on Vuetify toolbar density. B10 owns this.

---

## 6. Risks and size

### 6.1 Risks, ordered by expected cost

| #      | Risk                                               | Why it can blow up                                                                                                                                                                                                                                                                                                                                                                                                                               | Mitigation                                                                                                                                                                                                                                      | Added cost if it hits |
| ------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| **R1** | **Class-component conversion**                     | 412 files, 388 `Mixins(...)` chains over 27 mixins, `@Watch` on inherited getters, `@Ref` types, legacy decorators through Oxc, and `vue-facing-decorator`'s different `@VModel` meaning. The official Vue 3 class packages are abandoned RCs, so one less-used library carries the whole code base. `vue-tsc` support for class-component templates is weak, so many errors surface as `any` or false positives, which makes the ratchet noisy. | B0 spike; codemod with fixtures in A5; ratchet (3.3). The fallback if `vue-facing-decorator` fails in B0 is a codemod to `defineComponent` with `mixins: []` in Options API. That would be a rule change (section 2.5) and roughly +6 sessions. | +2 to +6 sessions     |
| **R2** | **CSS coupled to Vuetify 2 internals and theming** | `themeTokens.css` (74 `.v-application` selectors), `shell.css` (842 lines), BEM internals in 28 files, CSS variables change from hex to `r,g,b`, and density changes alter heights that `theming.cy.ts` asserts to the pixel. Visual regressions are not caught by the functional specs.                                                                                                                                                         | B1 does the variable rewrite once. B10 owns the theme layer. A1 visual baseline.                                                                                                                                                                | +2 to +4 sessions     |
| **R3** | **Data tables, lists and selects**                 | 8 `v-data-table`, 4 of them with full-row `#item` slots and selection (`isSelected, select`); 179 `v-list-item` with v2 sub-structure; `v-select` `#item` slots now wrap items in `raw`. The file browser (B5) is the part of the UI used most.                                                                                                                                                                                                  | Shims keep lists rendering after B1. B5 gets 3 sessions.                                                                                                                                                                                        | +1 to +3 sessions     |
| R4     | `overlayscrollbars` 1 → 2                          | the API is completely different (`scroll()` is gone, new DOM and theme CSS)                                                                                                                                                                                                                                                                                                                                                                      | done in A3 on Vue 2, isolated behind a local wrapper                                                                                                                                                                                            | +0.5                  |
| R5     | Vuex 4 typings                                     | `$store` must be declared through `ComponentCustomProperties`. Typing it as `Store<RootState>` would surface hundreds of errors in code that `vue-tsc` has never checked.                                                                                                                                                                                                                                                                        | declare `Store<any>` (today's behaviour), and tighten later                                                                                                                                                                                     | +0.5                  |
| R6     | ECharts and WebGL                                  | `echarts-gl` surface chart via `vue-echarts`; `@sindarius/gcodeviewer` creates its own canvas (`Viewer.vue`) and is framework-agnostic                                                                                                                                                                                                                                                                                                           | A7 bridges to vue-echarts 7 on Vue 2, so the chart risk is gone before B1                                                                                                                                                                       | +0.5                  |
| R7     | vuedraggable 4                                     | slot API change in 8 files, including nested `Sortable`/`SortableItem`; PR #11 adds more                                                                                                                                                                                                                                                                                                                                                         | done in B1 because the app cannot run without it                                                                                                                                                                                                | +0.5                  |
| R8     | vue-i18n 11                                        | Composition mode in class components through `globalInjection`; `$tc` removed; runtime message compiler, and if a strict CSP is ever needed, `@intlify/unplugin-vue-i18n` 11.2.8 precompilation                                                                                                                                                                                                                                                  | B0 question 4                                                                                                                                                                                                                                   | +0.5                  |
| R9     | **Browser support**                                | `build.target: 'safari12'` and `browserslist: safari 12`. Vue 3 and Vuetify 3 CSS may need newer Safari (Vuetify 3 styles use modern CSS). Klipper screens running old WebKit (KlipperScreen and older tablets) could break. **Not verified.**                                                                                                                                                                                                   | B0 question 3. If it fails, the maintainers decide on a new minimum before B1.                                                                                                                                                                  | product decision      |
| R10    | Develop drift                                      | Every develop commit during Stage B has to be replayed through the codemods                                                                                                                                                                                                                                                                                                                                                                      | soft freeze; sync procedure (7.2)                                                                                                                                                                                                               | +0.25 per sync        |
| R11    | Local auto-registered components                   | `unplugin-vue-components` resolves 374 local components; config changes in B1 could drop some silently (they render as unknown elements with no build error)                                                                                                                                                                                                                                                                                     | keep the plugin; compare the generated `components.d.ts` before and after B1                                                                                                                                                                    | +0.25                 |

**The three biggest:** R1 (class components on `vue-facing-decorator`), R2 (CSS and theming coupled to Vuetify 2 internals), and R3 (data tables, lists and selects).

### 6.2 Size

| Stage                                        | Sessions                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Stage A (A0–A7)                              | 11                                                                                                                  |
| Stage B (B0–B11)                             | 25                                                                                                                  |
| **Total nominal**                            | **36**                                                                                                              |
| Contingency (sum of the R1–R11 ranges above) | +9 to +17                                                                                                           |
| **Expected range**                           | **45–53 sessions**. The critical path is 16 sessions nominal and about 22 with contingency, using the lanes in 3.4. |

---

## 7. Branches, syncing and the open PRs

### 7.1 Branch names

- Stage A: `chore/vue3-prep-<phase-id>-<slug>`, PRs into `develop` (Conventional Commit titles such as `refactor(store): route socket access through getSocket()`).
- Stage B integration branch: **`migration/vue3`**, created from the `vue2-final` tag.
- Stage B phase branches: **`migration/vue3-<phase-id>-<slug>`**, PRs into `migration/vue3`.
- Spike: `migration/vue3-spike` (never merged).

### 7.2 Keeping up with develop

- **Soft freeze on develop from `vue2-final` until B11:** only bug fixes and translation updates. New features wait or follow the replay procedure. `src/locales/*.json` updates from translators merge with no conflicts, because the migration does not touch locale keys.
- **`migration/vue3` merges `origin/develop`** (merge, not rebase, because parallel phase branches are based on it) **at the end of every wave and at least once a week**: after B1, after B2, mid-way through B3–B10, and before B11. The integration owner does each sync:
  1. `git merge origin/develop` and resolve conflicts by keeping the Vue 3 side.
  2. Run `node scripts/vue3-codemods/run-all.mjs $(git diff --name-only <last-sync>..origin/develop -- src)` on the files develop changed.
  3. Run the gates.
- **Phase branches rebase onto `migration/vue3`** before opening their PR and again right before merge. They are short-lived and private to one agent, so rebasing is safe.
- B11 opens `migration/vue3` → `develop` as one PR with a merge commit, so the per-phase history stays visible.

### 7.3 PRs #10 and #11

Both PRs are open against develop, `mergeable_state: clean` (checked with `gh api` on 2026-11-30), and large:

- **#10** `feat/touch-kiosk-mode`: 59 files, +7,851/−185. It adds `src/components/kiosk/*` (6 components), `TheKiosk.vue`, `SettingsKioskTab.vue`, 2 mixins and 4 plugins. It touches the hotspots `App.vue`, `main.ts`, `webSocketClient.ts`, `store/gui/*`, `locales/en.json`, `mixins/{shell,settingsGeneralDatabase}.ts`, `TheSettingsMenu`, `TheTopbar`, `TheCommandPalette` and 11 `shell/*` files.
- **#11** `feat/dashboard-grid-layouts`: 85 files, +12,822/−368. It adds `dashboard/*`, `layouts/*` and `shell/home/*`, and changes `settings/Dashboard/Sortable*` (draggable), `charts/TempChart.vue`, `App.vue`, `mixins/{base,commandPalette,settingsGeneralDatabase}.ts`, `store/gui/*`, `locales/en.json`, `cypress.demo.config.ts` and `demo/*`.

**Recommendation: merge both into develop before `vue2-final` (A8), #10 first, then rebase #11 onto it.** They overlap with each other: `App.vue`, `TheCommandPalette.vue`, `mixins/settingsGeneralDatabase.ts`, `shell/settingsTabs.ts`, `shell/ShellHome*.vue`, `store/gui/{actions,getters,index,types}.ts`, `webSocketClient.ts`, `locales/en.json`, `pages/Dashboard.vue` and `cypress/demo/*`. Landed before the switch, their ~20,000 lines go through the same codemods as everything else, and their new directories fall into the area phases: `kiosk/` and `dashboard/`, `layouts/` and `shell/home/` join **B8**, which then grows to about 3 sessions.

**If either PR is not ready by A8**, it waits for B11 and is then brought across with the replay procedure:

1. Rebase the PR onto `vue2-final` (Vue 2), so it conflicts only with Stage A changes.
2. Run `node scripts/vue3-codemods/run-all.mjs <files changed by the PR>` and the `eslint-plugin-vuetify` autofix, and convert its new components by hand where the report says so.
3. Rebase onto the migrated `develop`, resolving conflicts in favour of the codemodded PR side for its own new files and the develop side for hotspots.
4. Run all gates, including the PR's new demo specs (`compact-shell`, `kiosk`, `kiosk-guard`, `dashboard-layouts`, `home-layouts`), which use the selector map.

For this reason `scripts/vue3-codemods/` and `tests/codemods/` are deleted only **after both PRs have landed** (B11, or a later follow-up).

---

## 8. Documents to update at the end (B11)

| File                                          | Change                                                                                                                                                                                                                                                                                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLAUDE.md`                                   | Stack line to "Vue 3.5 + TypeScript ... Vuetify 3, Vuex 4, vue-router 4, vue-i18n 11, and Vite". The CRITICAL block to "Use class components with **vue-facing-decorator** (`@Component`, `@Prop`, `@Watch`, `mixins()`, `export default toNative(...)`). Do NOT use `<script setup>` or plain Options API." Add `npm run typecheck`. |
| `AGENTS.md`                                   | same content as `CLAUDE.md` (it duplicates it today)                                                                                                                                                                                                                                                                                  |
| `agent_docs/ARCHITECTURE.md`                  | stack line; `src/plugins/` note for `socket.ts`, `reactivity.ts`, `debounce.ts`; mention the local `ui/LoadImage`, `ui/InlineSvg` and `ui/OverlayScrollbars`                                                                                                                                                                          |
| `agent_docs/VUE_TYPESCRIPT.md`                | vue-facing-decorator rules: imports, `mixins()`, `toNative` in `.vue` files only, member order with `beforeUnmount`, `@VModel` means `modelValue`, `@Setup` for composables, `emits`; links to vue-facing-decorator docs in place of the vue-class-component and vue-property-decorator links; "Cleanup in `beforeUnmount`"           |
| `agent_docs/UI_I18N.md`                       | Vuetify 3 links (spacing, flex, typography `text-*` classes); icons with `:icon="mdiX"` or slot text and the `mdi-svg` iconset; vue-i18n 11 link, `$t(key, n)` for plurals (no `$tc`), `i18n.global.t` in `.ts`                                                                                                                       |
| `agent_docs/CODE_STYLE.md`                    | `@Debounce` now comes from `@/plugins/debounce`                                                                                                                                                                                                                                                                                       |
| `agent_docs/CODE_REVIEW.md`                   | "`beforeDestroy` cleans up" becomes "`beforeUnmount` cleans up"; add a "no Vuetify 2 props or classes" check (lint enforces it)                                                                                                                                                                                                       |
| `agent_docs/examples/VueComponentExample.vue` | rewrite in the new style (it uses `beforeDestroy` today, lines 21 and 60)                                                                                                                                                                                                                                                             |
| `agent_docs/CONTRIBUTING.md`                  | add `npm run typecheck` to "Before Submitting"                                                                                                                                                                                                                                                                                        |
| `agent_docs/UX_LAWS.md`                       | no Vue or Vuetify references found; no change                                                                                                                                                                                                                                                                                         |
| `README.md`                                   | the Vuetify link (line 122) to the v3 docs                                                                                                                                                                                                                                                                                            |
| `docs/specs/`                                 | **not present** on develop; nothing to update                                                                                                                                                                                                                                                                                         |
| `docs/helm-device-checklist.md`               | no Vue or Vuetify references found; recheck at B11                                                                                                                                                                                                                                                                                    |
| `docs/vue3-migration/PLAN.md`                 | mark as done, and record the actual session counts per phase against the estimates                                                                                                                                                                                                                                                    |

---

## 9. Out of scope (follow-ups after the merge)

- Vuetify 4 (4.3.5 is `latest`). Decide after the 3.x migration ships, then use `eslint-plugin-vuetify` `recommended-v4`.
- vue-echarts 8.3.2 + echarts 6 (+ echarts-gl 2.1.0).
- vue-router 5.
- Pinia in place of Vuex.
- Composition API and `<script setup>`, which is a change to the house style rule (2.5).
- Tightening `$store` typing to `Store<RootState>`.

## 10. What this plan could not verify, and how to check it

| Item                                                                                                                                                                                    | How to check                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `vue-facing-decorator` 4 with legacy decorators under Vite 8 Oxc and Vitest, including multi-level `mixins()`                                                                           | B0 question 1                                                                                                                                 |
| `@vue/compat` not supported with Vuetify 3                                                                                                                                              | not needed for the decision (2.2); check the Vuetify 3 FAQ or B0 if anyone wants to revisit compat                                            |
| Safari 12 / `browserslist` support of Vue 3.5 + Vuetify 3.13 output                                                                                                                     | B0 question 3: `vite build` with `target: 'safari12'`, then load the demo in Safari 12 or 13 (or BrowserStack). Product decision if it fails. |
| `$vuetify.theme.themes.dark.colors.primary` write through the instance property                                                                                                         | B0 question 5                                                                                                                                 |
| Exact DOM placement of `content-class` on `v-dialog` in 3.13 (`.command-palette` selector)                                                                                              | B1 checkpoint 3: inspect in the demo and set `sel.commandPalette`                                                                             |
| OverlayScrollbars 2 DOM and theme class names against `page.css`                                                                                                                        | A3, in the browser                                                                                                                            |
| `vue-i18n-extract` 2.0.7 finding `i18n.global.t('...')` keys                                                                                                                            | B1: `npm run i18n-extract` before and after, and compare the counts of unused keys                                                            |
| Vuex 4.1.0 `types/index.d.ts` path (the `tsconfig` path override is removed in B1)                                                                                                      | B1 typecheck                                                                                                                                  |
| Single-line grep counts for props in section 4 are lower bounds (584 multi-line tags)                                                                                                   | B1: the `eslint-plugin-vuetify` report gives the exact numbers                                                                                |
| Per-component Vuetify 2 → 3 prop and slot mappings in section 4 not listed as "verified" come from the Vuetify 3 upgrade guide and `eslint-plugin-vuetify` rules, not from running code | B1 eslint report, then area phases                                                                                                            |
