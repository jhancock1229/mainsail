# Home layouts, dashboard layouts and acknowledged layout writes

## Purpose

People arrange the screen differently on a wall display and on a laptop. Two things can be arranged and saved under a
name, switched, duplicated, exported and imported:

- **Home layouts**: the blocks on the Home page of the new interface ([shell-and-home.md](shell-and-home.md)).
- **Dashboard layouts**: the panels, columns and panel sizes of the classic dashboard.

Both save through one write path that waits for Moonraker to confirm each write and undoes a half-finished change.

## Home layouts

### Behaviour

- Home has three columns. Each column holds one to five blocks (`MAX_BLOCKS_PER_COLUMN`) shown **stacked** (`split`) or
  as **tabs** (`HomeColumnMode`). The blocks are `start`, `ready`, `last`, `job`, `problem`, `camera`, `console`, `heat`,
  `spool`, `events`, `macros`. Each block lists the states it can appear in (`homeBlocks`, `src/plugins/shellHomeLayout.ts`).
- An arrangement is kept **per state**: `idle`, `printing`, `finished`, `error` (`HomeLayoutState`). A paused print uses
  `printing` (`homeLayoutStateFor`).
- Rules (`checkArrangement`): exactly three columns; no block twice; the required block must be present (`job` in
  `printing` and `finished`, `problem` in `error`); a required block cannot share a tab strip with others; a block that scrolls (`problem`)
  cannot share a column; the stacked height must fit the column budget (600 px, 511 px while printing, because of the
  row of actions); a tab strip must fit the narrowest column. Failures are reported with the `HomeColumnProblem` codes
  (`empty`, `too-many`, `too-tall`, `tabs-too-wide`, ...), and the editor refuses what cannot fit.
- The row of actions below a print (`actions`, four of `nudge`, `speed`, `filament`, `queue`, `temperatures`, `macros`,
  `limits`, `console`) is part of the layout.
- A **named layout** is an entry under `shellHome.items.<id>` with `name`, `order` and `layout`; `shellHome.active` is the
  one in use and `shellHome.showMenu` shows or hides the Customize menu. At most 24 layouts (`MAX_HOME_LAYOUTS`); names
  are trimmed and cut to 40 characters and made unique (`src/plugins/layoutNames.ts`).
- **Repair on read**: stored data that is invalid is changed when it is read (`normalizeHomeLayoutReport` and
  `repairArrangement` return what was repaired), for example a split that cannot fit becomes tabs. The "approved
  default" (`defaultHomeArrangement`) is used when nothing valid is stored.
- **Export and import**: a JSON file with `format: "mainsail-home-layout"` and `version: 1`
  (`serializeHomeLayout`, `parseHomeLayoutImport`), at most 100 000 characters. Import refuses with one of
  `not-json`, `too-large`, `not-a-layout`, `unsupported-version`, `invalid-name`, `invalid-structure`,
  `invalid-arrangement`, `invalid-actions`.
- Where to use it: the Customize menu on Home (`ShellHomeLayoutMenu.vue`), the edit mode (`ShellHomeEditor.vue`), the
  `home` tab of the settings (`SettingsHomeTab.vue`), and the command palette (switch layout, edit layout: see
  [command-palette.md](command-palette.md)).

### Code

`src/plugins/shellHomeLayout.ts` (model, checks, repair, import), `src/store/gui/shellHomeActions.ts` (queued actions
`createHomeLayout`, `switchHomeLayout`, `renameHomeLayout`, `deleteHomeLayout`, `saveHomeEdit`, `saveHomeActions`,
`resetHomeArrangement`), `src/components/shell/home/`, `src/components/mixins/shellHomeLayouts.ts`,
`src/components/layouts/` (shared name dialog and list).

### Tests

`tests/plugins/shellHomeLayout.spec.ts` (87 `it`), `tests/store/gui/shellHome.spec.ts`,
`tests/components/ShellHomeEditor.spec.ts`, `tests/components/mixins/shellHomeNotice.spec.ts`,
`cypress/demo/home-layouts.cy.ts` (20 `it`, four groups: the approved default, edit mode, named layouts, "nothing
scrolls, whatever is chosen"). Demo data: `demo/demo.sh home-layouts [named|corrupt]`.

## Dashboard layouts (classic interface)

### Behaviour

- The classic dashboard has four viewports, `mobile`, `tablet`, `desktop`, `widescreen`. The number of columns is
  `dashboard.columns.<viewport>.count` with these limits: mobile 1 to 1, tablet 1 to 2 (default 2), desktop 1 to 3
  (default 2), widescreen 1 to 4 (default 3) (`columnLimits`, `src/plugins/dashboardNamedLayouts.ts`). Column widths
  are in 24 units with a minimum of 4 per column (`COLUMN_WIDTH_UNITS`, `MIN_COLUMN_WIDTH_UNITS`) and are refused when
  they do not add up. The panels per column are the older keys (`desktopLayout1`, `widescreenLayout3`, ...).
- **Panel size** (`dashboard.panelDensity.<panel>`): `compact`, `normal` or `expanded`; only `miniconsole`, `temperature`
  and `print-hero` can be expanded.
- **Named layouts**: `dashboard.namedLayouts` = `active` and `items.<id>` = `name`, `order`, `snapshot` (panels,
  state layouts, columns, density). At most 24, default id `default`. A dashboard that never had a second layout has no
  stored entry for its only layout: the entry is created when a second one is made (`materializeActiveLayout`).
  `dashboard.showLayoutBar` shows the layout bar on the dashboard (`DashboardLayoutBar.vue`).
- **State layouts** (`dashboard.stateLayouts`, `enabled` by default): the dashboard can show another arrangement while a
  print runs (`printing`) or after an error (`error`). `resolveDashboardLayoutState`: `idle` when the feature is off or
  Klipper is not ready, `error` for a Klipper `error` or `shutdown` or a print state `error`, `printing` for `printing`
  and `paused`. Where the user stored no printing or error layout, one is derived from the idle layout
  (`deriveStateLayout` in `src/plugins/dashboardLayoutState.ts`: while printing it promotes `print-hero`, `webcam`
  and `temperature` and demotes `toolhead-control`; after an error it promotes `miniconsole` and `print-hero`). The
  printing and error layouts can be edited while the printer is idle and reset.
- **Export and import**: `format: "mainsail-dashboard-layout"`, `version: 1`, at most 200 000 characters; refusals
  `not-json`, `too-large`, `not-a-layout`, `unsupported-version`, `invalid-name`, `invalid-structure`, `unknown-panel`,
  `duplicate-panel`, `invalid-columns`, `invalid-density`.
- Edit mode on the dashboard hides and shows panels, moves them by dragging, changes their size, the number of columns
  and the widths (also by dragging the divider). The same can be changed in the settings (`SettingsDashboardTab.vue`,
  `src/components/settings/Dashboard/Layouts.vue`).

### Code

`src/plugins/dashboardNamedLayouts.ts`, `src/plugins/dashboardLayoutState.ts`, `src/store/gui/dashboardLayoutActions.ts`,
`src/store/gui/dashboardLayoutDefaults.ts`, `src/components/dashboard/` (layout bar, column controls and widths, panel
slot), `src/components/mixins/dashboardLayouts.ts`, `dashboardPanelDensity.ts`, `src/plugins/dashboardEditBus.ts`.

### Tests

`tests/plugins/dashboardNamedLayouts.spec.ts` (57), `tests/plugins/dashboardLayoutState.spec.ts` (21),
`tests/store/gui/dashboardLayouts.spec.ts`, `tests/store/gui/dashboardNamedLayouts.spec.ts`,
`tests/components/DashboardColumnWidths.spec.ts`, `cypress/demo/dashboard-layouts.cy.ts` (17),
`cypress/demo/state-layouts.cy.ts` (6). Demo data: `demo/demo.sh layouts [named|legacy|corrupt]`.

## Acknowledged writes and the other-window rule

`src/store/gui/layoutSync.ts` is the one write path for both kinds of layout.

1. **One at a time.** Every layout action runs in a queue (`inOrder`), so a read that returns while an earlier change
   is being written cannot undo it.
2. **Acknowledged.** A write goes out as `server.database.post_item` or `delete_item` and the local copy changes only
   after Moonraker answers. A write is sent only while the socket is open; offline it is refused, not lost. A request
   without an answer within 5 s (`LAYOUT_REPLY_TIMEOUT`) fails instead of blocking the queue.
3. **Undone together.** The writes of one action are a unit (`writeTogether`). When one is not acknowledged, the keys
   written so far are put back, newest first, each after a read of the stored value. The action reports one of
   `saved`, `stale`, `queued`, `invalid`, `unavailable` (nothing changed), `inconsistent` (the put-back failed too: the
   stored layout may not match the screen, reload) or `unknown` (a key could not be read back; reload to see what is
   stored). The messages are chosen by `layoutNotice` (`src/plugins/layoutRefusals.ts`).
4. **Other windows.** Each action first reads the stored `dashboard` (or `shellHome`) and replaces the local copy when
   it differs (`syncDashboard`, `syncHome`). If another window changed the **active layout**, the edit is not applied
   and returns `stale`: the screen loads the other window's layout and a notice says "The layout was switched in another window. It was
   loaded again and nothing was changed." (`Dashboard.Layouts.ChangedElsewhere`). If another window changed a key that this action was about to write, that key
   is left as the other window wrote it. Tested in `cypress/demo/dashboard-layouts.cy.ts` and `home-layouts.cy.ts`
   ("reloads instead of saving when another window switched the layout").
5. An edit may only name the actions in `editableActions`; `saveSetting` is not one of them, so an edit cannot write an
   arbitrary key (`editRefusal`).
6. **Live sync.** `startLayoutPolling` (`src/store/gui/layoutPoll.ts`) reads the stored `dashboard` and `shellHome` every
   3 s, and at once when the page becomes visible or the connection returns. It replaces the local copy when two reads in
   a row, a full interval apart, give the same new value: a layout switch is many writes, and a read between them is not
   taken over. It waits while the page is hidden, a layout is edited, a layout action runs, a dialog or menu is open, the
   layout settings are shown, or a text area with content (the console) has the focus, so rule 4 still decides about edits
   made on an older copy. The active layout is
   shared by all windows. Collapsed panels (`dashboard.nonExpandPanels`) are not taken over. Tests:
   `tests/store/gui/layoutPoll.spec.ts`, `cypress/demo/live-layouts.cy.ts`.

### Known limits

- **A change shows in other windows after up to about 6 s**, not at once: Moonraker sends no notification when its
  database changes, so each window polls (see above).
- On a link so slow that a running layout switch leaves the stored value unchanged for a whole interval, two reads can
  still give the same half-written layout. The next polls correct it, unless an edit started in between.
- The ordering argument that justifies the read-after-lost-write rule is a comment in `layoutSync.ts` that cites
  Moonraker source files and line numbers. **Unverified here**: those lines were not checked against Moonraker.
- A refused or failed action tells the user in a toast; the exact copy is under `Dashboard.Layouts` in `en.json`.
- Layout data written by older builds is read as is: `cypress/demo/dashboard-layouts.cy.ts` ("loads an arrangement from
  before named layouts unchanged", "survives corrupt layout settings").
