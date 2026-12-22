# Touch / kiosk mode, PIN and the operator guard

## Purpose

A small touchscreen on or beside a printer is used by an operator who should print, pause and watch, not rewire the
printer. Touch mode gives such a screen a layout for fingers and lets the owner decide which actions need a PIN or are
blocked. The guard is a convenience for accidental taps and casual use. **It is not a security boundary**, and the UI says
so (`Kiosk.Pin.Honesty` in `src/locales/en.json`: "anyone who can reach this printer on the network can bypass it").

## Turning touch mode on and off

Touch mode is a choice **per device**, not per printer.

- `kiosk.smallScreens` (setting, per printer): `suggest` (default), `apply` or `off`. A **small touch screen** is one
  with touch and a short side of at most 600 px (`isSmallTouchScreen`, `SMALL_SCREEN_MAX_SHORT_SIDE`). On such a screen
  `suggest` offers touch mode once (`KioskSuggestion.vue`; "Don't ask again" is remembered), `apply` enters it by itself,
  `off` does nothing. On a screen that is not small and touch, nothing happens by itself.
- The device choice is `mainsail.kiosk.deviceMode` (`on` or `off`) in the browser's `localStorage`
  (`src/plugins/kioskSession.ts`). A stored choice wins over the screen (`resolveKioskMode`). Touch mode that a small
  screen applied by itself is stored as the device's choice, so a larger window, zoom or "desktop site" does not switch it
  off; leaving it then asks for the PIN.
- URL parameter, read once per page load (`parseKioskUrlParam`): `?kiosk` (empty), `?kiosk=1`, `on` or `true` turns touch
  mode on without a PIN, because whoever sets the URL is taken to be the owner. `?kiosk=0`, `off` or `false` leaves touch
  mode, and only when it is on, **through the PIN**; where touch mode never applied, nothing is stored.
- In the settings (tab `kiosk`, `SettingsKioskTab.vue`): enable or disable for this screen, the small-screen option, the
  bottom bar, pages, panels and shell tabs, the rules per action, and the PIN.
- Leaving: the "Leave touch mode" button (`Kiosk.Exit`; in the new interface it is in the rail, and shows a lock when a
  PIN is set). With a PIN it asks for it.

## What touch mode changes

| Interface                                    | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New ([shell-and-home.md](shell-and-home.md)) | The compact layout at any width (`resolveShellLayout`), the pages and tabs listed in `kiosk.hiddenShell` are hidden (`hiddenShellTabs`), the Edit-configuration tab (`machine/config`) is hidden when that action is blocked.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Classic                                      | A bottom bar of at most four pages (`BOTTOM_BAR_MAX`; `dashboard` is always first) and a "More" sheet with the other exposed pages. The dashboard shows **one panel at a time** (`KioskDashboardFrame.vue`): the status panel first, then the panels in reading order of the layout, minus `kiosk.hiddenPanels`. A horizontal swipe of at least 60 px that is not steeper than 0.5 moves to the next or previous panel and is ignored on sliders, inputs, canvas, video, data tables, tabs and the code editor (`SWIPE_*` constants). The panel follows the printer state: `print-hero` opens when a print starts, `status` after an error. `webcam`, `temperature`, `miniconsole` and `print-hero` are mounted only while open (`onDemandPanels`). |
| Both                                         | The command palette is off ([command-palette.md](command-palette.md): `enabled` is false while touch mode is active). The PIN prompt (`KioskPinDialog.vue`, `KioskPinPad.vue`) can appear over the page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

## The PIN

- 4 to 8 digits (`PIN_MIN_LENGTH`, `PIN_MAX_LENGTH`). Stored as `kiosk.pin` = `{ salt, hash, iterations }` in the
  Moonraker database: a 16-byte random salt, SHA-256 applied 2000 times (`PIN_ITERATIONS`, `createPinRecord`).
- 5 wrong attempts (`PIN_MAX_ATTEMPTS`) lock the keypad for 30 s (`PIN_LOCKOUT_MS`). The count is kept in
  `mainsail.kiosk.pinAttempts` in `localStorage`, so a reload does not reset it, and the same lockout applies to the
  address that leaves touch mode (`cypress/demo/kiosk.cy.ts`).
- No PIN set: every rule other than `block` behaves as `allow` (`effectiveActionRule`).
- Forgotten PIN: "Forgot the PIN?" resets it, but **only on a device that is not in touch mode**
  (`canResetKioskPin`); otherwise the dialog explains the way out (delete the `kiosk.pin` key of the `mainsail`
  namespace in the Moonraker database, or use a larger screen). `removeKioskPin` in `src/store/gui/actions.ts` does the
  reset.
- Only one prompt at a time. A second protected request while a prompt is open is refused with "Answer the PIN prompt
  first. This request was not sent." (`Kiosk.Refused.busy`); a request while no prompt can be shown is refused with
  `Kiosk.Refused.unavailable`.

## The operator guard

Five actions (`kioskActions`), each with a rule `allow`, `pin` or `block` in `kiosk.actions`:

| Action        | Label in English              | What it covers (`guardedRequests` in `src/plugins/kiosk.ts`)                                                                                                                  |
| ------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cancelPrint` | Cancel print                  | `printer.print.cancel`; G-code `CANCEL_PRINT`, `SDCARD_RESET_FILE`                                                                                                            |
| `restart`     | Restarts, power and updates   | firmware restart, Klipper, Moonraker and host restart, reboot, shutdown, service stop/start/restart, every `machine.update.*` except `status` and `refresh`, power-device off |
| `deleteFile`  | Delete, move and rename files | `server.files.delete_file`, `delete_directory`, `move`                                                                                                                        |
| `configEdit`  | Edit configuration            | file operations whose path is in the `config` root (also `copy`, `post_directory`, `zip`, `upload`), the config tab/page, G-code `SAVE_CONFIG`                                |
| `settings`    | Interface settings            | opening the settings. **Never blocked**: with a PIN it asks for it, without one it is open, whatever is stored (`effectiveActionRule`)                                        |

How requests are judged (`src/plugins/kiosk.ts`, installed by `installKioskGuards` in `src/plugins/kioskGuard.ts`):

- **Every request** over the Moonraker WebSocket and the HTTP requests made with axios pass the guard (over HTTP only
  POST, PUT, PATCH and DELETE are classified, `httpRequestMethod`)
  (`socket.setRequestGuard`, an axios request interceptor), but only while touch mode is active
  (`authorizeKiosk`). A blocked request shows a toast ("... is not available in touch mode on this printer."); a PIN
  request waits for the PIN, and a refused PIN means the request is **not sent**.
- **Tables.** `guardedRequests` and `guardedRequestPrefixes` name the guarded requests; `unguardedRequests` names, with a
  reason each, the requests that are deliberately free (reads, print start/pause/resume, queue, preferences).
  **Fail closed:** a request in neither table, and G-code that cannot be resolved, counts as every action
  (`unclassified`), so with a PIN it asks and with a block rule it is blocked.
- **G-code is read line by line** (`classifyGcode`), including `N` line numbers, macros that call other macros (to a
  depth of 6, `MACRO_DEPTH_LIMIT`), `UPDATE_DELAYED_GCODE`, renamed macros (`rename_existing`), and template code. Shell
  commands, `{...}` blocks that call functions or `run_script`, escaped line breaks inside templates and unknown command
  words are guarded by every action. Before the printer configuration has loaded only a fixed list of commands is
  known, so owner-named macros are guarded until it loads.
- **The emergency stop is never restricted**: `printer.emergency_stop` is in `unguardedRequests` ("the emergency stop is
  never restricted"), the G-code `M112` is in the list of known commands and carries no action, and the PIN prompt is
  built so that the stop buttons above the darkened page stay reachable (`KioskPinDialog.vue`; Cypress "Emergency stop
  under the PIN prompt", the compact layout at 800x480 and 480x320 and the classic layout at 800x480). A comment on that
  group says it was not run when it was written (see Known limits).
- **Pages.** A page or tab that is not exposed is blocked and the address is redirected to Home (`TheKiosk.vue`
  route guard). The page `machine` (classic) and the tab `machine/config` (new) carry the `configEdit` rule; the settings
  page carries the `settings` rule. A PIN granted for a page lasts until the page is left (`setKioskGrant`).
  The `home` page and the classic `dashboard` can never be hidden.

### Known limits

- Client side only. A direct call to Moonraker, or changing the `mainsail` database, bypasses it. The code names two
  deliberate gaps: `server.database.post_item` and `delete_item` are allowed so that preferences can be saved, which
  also allows changing or removing `kiosk.pin` (`src/plugins/kiosk.ts` comments; a test for the gap is kept on purpose).
- The settings tab explains what the rules cover and what they cannot see ("says in the settings what the rules cover
  and what they cannot see", `cypress/demo/kiosk-guard.cy.ts`).
- **Unverified:** behaviour on a real touchscreen. Only emulated sizes are tested.
- The group "Emergency stop under the PIN prompt" in `cypress/demo/kiosk.cy.ts` carries the comment "Not run in this
  change: the suite was not run, see the commit report". Whether it passes in CI was not checked for this page.

## Code

`src/plugins/kiosk.ts` (settings, rules, classification), `kioskSession.ts` (device choice, PIN prompt, lockout, grants),
`kioskGuard.ts` (installs the guard), `src/components/TheKiosk.vue`, `src/components/kiosk/` (bottom bar, more sheet,
dashboard frame, suggestion, PIN dialog and pad), `src/components/mixins/kiosk.ts`, `kioskNavigation.ts`,
`src/components/settings/SettingsKioskTab.vue`, `src/assets/styles/kiosk.css`, the `kiosk` default in
`src/store/gui/index.ts`.

## Tests

- Unit: `tests/plugins/kiosk.spec.ts` (classification of requests and G-code, PIN, rules, pages, panels, swipe),
  `tests/plugins/kioskSession.spec.ts`, `tests/plugins/kioskGuard.spec.ts`, `tests/store/gui/kiosk.spec.ts`.
- Demo: `cypress/demo/kiosk.cy.ts` (19 `it`: desktop unchanged, URL parameter, one panel at a time, swipe, suggestion
  accepted and declined, apply by itself, PIN before protected actions and never before the emergency stop, blocked
  actions, settings and leave need the PIN, lockout, leave without a PIN, recovery of a forgotten PIN);
  `cypress/demo/kiosk-guard.cy.ts` (19: config editing, scripts and macros, pages and sessions, classic touch mode);
  `cypress/demo/compact-shell.cy.ts` ("touch mode and the operator view").
