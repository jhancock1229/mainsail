# Command palette

## Purpose

One search box that reaches every page, macro, file, setting tab and common printer action by typing a few letters, so a
feature is a keystroke away on a desktop and a tap away from the top bar or rail.

## Behaviour

- **Open and close.** The shortcut (default `mod+k`: Ctrl+K, Cmd+K on macOS, `DEFAULT_PALETTE_SHORTCUT`) toggles it
  from anywhere; so does the button in the top bar (classic) or the search button in the rail (new). Esc closes it.
  Arrow keys and Tab move the selection, Enter runs the selected command. Typing the shortcut key without the modifier
  does not open it.
- **The shortcut stays with the code editor's search.** While a code editor has focus the shortcut is left alone
  (`isEditorSearchTarget`).
- **Groups** (`paletteGroups`): `actions`, `navigation`, `macros`, `files`, `settings`. Results are sectioned, with
  `pinned` and `recent` sections first and an `unavailable` section for commands that cannot run now.
  - **Actions:** Home (`G28`), Pause, Resume, Cancel print, Cool down, Firmware restart, Emergency stop, one "Preheat
    <name>" per temperature preset, and "switch to classic" / "switch to new" (`action:switchInterface`; from Helm the
    palette treats the interface as `new`).
  - **Navigation:** the navigation entries (`naviPoints` of the navigation mixin; **unverified:** exactly which entries the new shell
    supplies), plus "switch to <layout>" and "edit layout"
    for the named dashboard layouts and the named Home layouts ([layouts.md](layouts.md)). The edit entries appear when
    there is at least one layout.
  - **Macros:** the printer's macros except the ones hidden in the macro settings.
  - **Files:** the G-code files, newest first; running one opens the start-print dialog for it.
  - **Settings:** one entry per settings tab.
- **Unavailable commands** stay listed with a reason (`disabledReason`: not connected, Klipper not ready, "while
  printing", already paused, no print running, ...). Pause needs a running print, Resume a paused one, Cancel a running
  or paused one; Home, Cool down, presets and files are offered only while no print runs.
- **Danger.** Cancel print, Firmware restart and Emergency stop always ask first (`confirmText`); Cool down asks only
  when `uiSettings.confirmOnCoolDown` is on. The command palette's emergency stop therefore asks even though the top-bar
  stop only asks when `confirmOnEmergencyStop` is on (default off).
- **Matching.** A fuzzy matcher scores an exact match, a prefix, a word start, text inside, initials and scattered
  letters (`fuzzyMatch`, `SCORE_*` constants), also matches keywords (for example `M112`, `estop`, `abort`) and group words
  ("macro", "settings"), and boosts pinned (+80) and recent (+60) commands. The match is highlighted in the title.
- **Pin and recent.** `Alt+P` inside the palette pins or unpins the selected command; pinned commands are listed first
  and can be unpinned in the settings. The last 8 commands run are remembered (`MAX_RECENT_COMMANDS`).
- **Shortcut setting.** Changed in the settings by recording a key press. Esc cancels the recording and keeps the current
  shortcut; it can be reset. Refused: no modifier (`NeedsModifier`, except F-keys and Shift alone does not count),
  unsupported keys such as Esc, Enter, Tab and the arrows (`Unsupported`), and browser shortcuts such as Ctrl+A/C/F/L/N/Q/R/S/T/V/W/X/Z, F5, F11, F12
  (`Reserved`).
- **Off switch.** `commandPalette.enabled`; the palette is also off while touch mode is active
  ([kiosk-touch-mode.md](kiosk-touch-mode.md)).

## Settings keys

`commandPalette` (`src/store/gui/index.ts`, type `PaletteSettings`): `enabled` (default `true`), `shortcut` (default
`mod+k`), `pinned` (command ids), `recent` (command ids, at most 8). Read through `sanitizePaletteSettings`, so an invalid
shortcut falls back to the default and non-string ids are dropped. The settings tab is `command-palette`
(`SettingsCommandPaletteTab.vue`).

## Code

| What                                              | Where                                                                                         |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Commands, matching, shortcuts, settings           | `src/plugins/commandPalette.ts`                                                               |
| The dialog and the global key handler             | `src/components/TheCommandPalette.vue`, `src/components/commandPalette/CommandPaletteRow.vue` |
| Opening a settings tab, current shell, shell tabs | `src/plugins/commandPaletteBus.ts`, `src/components/mixins/commandPalette.ts`                 |

## Tests

- Unit: `tests/plugins/commandPalette.spec.ts` (84 `it`), `tests/components/TheCommandPalette.spec.ts`,
  `tests/store/gui/commandPalette.spec.ts`.
- Demo: `cypress/demo/command-palette.cy.ts` (19 `it`), among them: opens with the shortcut and with the top-bar button,
  goes to a page with the keyboard only, runs a macro and remembers it, finds a macro by its initials and a file by its
  folder, sends the G-code of a preheat preset and of the cool-down, asks before an emergency stop, respects hidden
  macros, opens a tab of the settings, pins favourites and keeps them after a reload, changes and resets the shortcut,
  keeps the current shortcut when recording is cancelled with Esc, can be turned off and on, leaves the shortcut to the
  code editor's search.

## Known limits

- The key handler is registered on `window` in the capture phase; a page that captures the same key earlier is not
  covered by any test.
- **Unverified:** how the palette behaves with an input method editor beyond the `isComposing` check in `onKeydown`.
