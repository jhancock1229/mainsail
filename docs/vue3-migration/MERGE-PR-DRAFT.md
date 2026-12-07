# Draft: PR `migration/vue3` -> `develop`

Status: DRAFT, not opened. Opening this PR needs the owner's approval. Merge method: **merge commit** (plan 7.3), so the per-phase history stays visible. Numbers below are from `migration/vue3` at e860a54 (all review fixes and the Safari 15.4 floor merged).

## Description

Moves Mainsail from Vue 2.7 + Vuetify 2 to Vue 3.5 + Vuetify 3.

| Area | Before | After |
|---|---|---|
| Vue | 2.7 | 3.5 |
| UI | Vuetify 2 | Vuetify 3.13 |
| Store / router | Vuex 3, vue-router 3 | Vuex 4.1, vue-router 4.6 |
| i18n | vue-i18n 8 | vue-i18n 11 (composition mode) |
| Class components | vue-class-component + vue-property-decorator | vue-facing-decorator 4.0.1 |
| Browser floor | (implicit) | Safari 15.4 / iOS 15.4 (Vuetify 3's documented minimum) |

The "Outdated Browser" warning threshold is unchanged (Safari 16.5.2).

How it was done: 11 prep PRs on `develop` while still on Vue 2 (selector map, local replacements for dead plugins, OverlayScrollbars wrapper, typed seams, codemods, CSS fallbacks, vue-echarts 7, Safari floor), then the switch (B1) and ten area phases on `migration/vue3`, each reviewed. Plan, metrics and review notes are in `docs/vue3-migration/`.

## What changed for users

- Same features. Visual differences are intended and small (Vuetify 3 spacing and focus styles). The visual-baseline spec shows no unexplained difference.
- **Custom CSS (`custom.css`) written for Vuetify 2 will stop matching.** See `docs/vue3-migration/RELEASE-NOTES.md` (variable renames, class renames, overlays now render outside `#app`).
- Browser floor is Safari/iOS 15.4. Older iOS devices (iPhone 5s/6, old iPads stuck on iOS 12) are no longer supported.
- JS gzip total is about 2.55 MB (2,547,969 B across `dist/assets/*.js`), roughly 2% below the Vue 2 build; CSS gzip is about 88 kB. The Safari 15.4 floor removed core-js and the polyfill chunk (about 77 kB gzip less in that step).

## Verification

- CI: build, lint, format, type check (`vue-tsc`, no ratchet), unit tests (1,577), template and locale compile check (415 templates, 24,734 locale strings), class guard (0 findings in 698 files), emits guard, browser-floor check, bundle size, demo suite 304/304 (CI; one palette-shortcut flake passed on rerun).
- Independent reviews (Fable) of B8, B11 and the whole branch against `develop`. The whole-branch review found two blockers and four important regressions that no test caught (Enter in number inputs sending `undefined=undefined` G-code and double move-to; presets not saveable; editor highlighting/empty editor; slow typing in the config editor; sliders ignoring the keyboard; a viewer icon rendering as text). All fixed in #46 and #47 with regression tests and new guards.
- WebKit (Playwright 26.6) simulation of the final head: all seven pages (dashboard, console, files, history, heightmap, timelapse, config) load with 0 console and page errors on iPhone 13 and 1500px desktop profiles. Not a real Safari 15.4 device.

## Risks and rollback

- Real-device behaviour on Safari/iOS 15.4+ is unverified (see device checklist below).
- Printer-affecting paths to smoke-test on a real printer before release: number inputs (Machine limits, pressure advance, retraction, AFC), move-to, speed/fan/flow sliders, temperature presets, config editor save.
- Rollback: revert the merge commit; `vue2-final` (1eccbbf) is the last Vue 2 state.

## Device checklist (Safari/iOS 15.4 or later)

Any iPhone on iOS 15.4+ (a Safari 15.4+ simulator also works). Load the demo (`demo/demo.sh up`, LAN address) or a real printer. Smoke: dashboard renders and resizes on rotation; dialog, menu, tooltip and settings dialog open and close; file list scrolls, sorts, selects; console accepts input; theme switch; charts resize. Full: history page; start and cancel a print; heightmap; G-code viewer; each webcam type in use; command palette; drag and drop in dashboard settings; phone and tablet layouts, including the Helm bar and small-screen shell; touch, safe areas, the iOS keyboard. Device-only: button icon spacing, text-field padding, alert close buttons, inset tabs, fan/tool slider rows, Panel toolbar padding, `:focus-visible` and `:has()` styles, `position: sticky`, `100vh` on iOS, overlay scrolling, opening a file in the editor, importing a layout or theme.

## Follow-ups (not in this PR)

- Unsanitised `v-html` that also exists on `develop`: history job note and metadata (`HistoryListEntryJob`), maintenance notes, notification descriptions, git commit messages (`GitCommitsListDayCommit`), update-manager messages (`TheUpdateDialog`), `ConfigFilesPanel` svg, `vue-toast-notification` innerHTML.
- Codex-review items: restore status checks in `gui/actions.ts`; English fallback locale load in `plugins/i18n.ts`; `longpress` document scroll listener cleanup; reproduce the unconfirmed ones (maintenance backup, init-cleanup loop, MediaMTX race).
- Timelapse sort setting is read from the G-code files settings but saved under timelapse (bug present on `develop`).
- Vuetify 3 creates a tooltip overlay node per tooltip (about 26% more DOM nodes on the dashboard): consider lazy tooltips.
- `npm run build` no longer type-checks (CI does, with `vue-tsc`).
- Optional: rename column-settings keys `text`/`value` to `title`/`key`; shared helper for text-field `@update:error`.
- Spec docs describing merged features (`docs/project-specs`).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
