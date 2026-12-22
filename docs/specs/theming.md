# Theming, extra themes, the light/dark toggle and KlipperScreen themes

## Purpose

Let people change how Mainsail looks without writing CSS: pick a preset or tune a few tokens, export the result to a
file, and use the same colours on a KlipperScreen display. The stock look does not change until a theme is chosen.

## Two token sets

The classic interface and the new/Helm interfaces have separate tokens and separate stored settings, so a theme for one
does not leak into the other (`cypress/demo/theming-shell.cy.ts`: "does not let the theme of the classic interface leak
into the new one"). The Appearance tab (`SettingsAppearanceTab.vue`) edits whichever set belongs to the interface being
configured.

| Token          | Classic (`uiSettings.tokens`, accent in `uiSettings.primary`)                                                 | New and Helm (`uiSettings.shellTokens`)                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `accent`       | colour; default `#2196f3` (`defaultPrimaryColor`); a warning appears below contrast 3 (`MIN_ACCENT_CONTRAST`) | `default` or a hex colour; the colour used is adjusted until it reads at 4.5:1 (`MIN_SHELL_ACCENT_CONTRAST`) |
| `radius`       | whole number 0 to 24, default 4                                                                               | whole number 2 to 16, default 8                                                                              |
| `density`      | `comfortable` (default) or `compact`                                                                          | same, default `comfortable`                                                                                  |
| `font`         | `roboto` (default), `manrope`, `system`, `humanist`, `rounded`                                                | same list, default `manrope`                                                                                 |
| `chartPalette` | `classic` (default), `vivid`, `soft`, `accessible`                                                            | same list, default `classic`                                                                                 |
| `surface`      | `standard` (default), `flat`, `elevated`, `outlined`                                                          | none                                                                                                         |
| `tint`         | `neutral` (default), `accent`                                                                                 | none                                                                                                         |
| `tone`         | none                                                                                                          | `slate` (default), `graphite`, `ink`, `pine`, `plum`, `harbor`, `moss`                                       |

Invalid stored values are replaced by the default for that token (`resolveThemeTokens`, `resolveShellTokens`), one token
at a time.

How the tokens reach the page (`src/App.vue`): with the classic interface the tokens become `data-theme-*` attributes on the root element
(only for values that differ from the default, `themeRootAttributes`) and `--theme-*` CSS variables (`themeCssVariables`);
with the new and Helm interfaces the shell tokens become `--shell-*` variables (`shellCssVariables`) and the classic
tokens are not applied. The accent also becomes the Vuetify `primary` colour (`appliedPrimary`).
Font files for Roboto (`public/fonts/`) and Manrope (`public/fonts/`, used by `src/assets/styles/shell.css`) are bundled;
the other font stacks (`system`, `humanist`, `rounded`) use fonts installed on the device (**unverified**: not checked on a
device without them).

## Presets (the extra themes)

One click applies a preset in dark and light mode, and the choice is remembered (`cypress/demo/theming.cy.ts`,
`theming-shell.cy.ts`). A preset that matches the current tokens is shown as selected (`matchingPreset`,
`matchingShellPreset`). Editing a single token updates the interface at once and each token has its own reset.

- **Classic presets** (`themePresets`, `src/plugins/themeTokens.ts`): `classic` (the stock look: no accent, default
  tokens), `lagoon`, `blueprint`, `ember`, `orchid`, `workshop`.
- **New/Helm presets** (`shellThemePresets`, `src/plugins/shellTheme.ts`): `slate` (the default tokens), `ink`, `pine`,
  `plum`, `graphite`, `harbor`, `ember`, `rosewood`, `moss`, `lagoon`, `signal`. Each uses one of the seven tones.
- The named logo themes of upstream Mainsail (`themes` in `src/store/variables.ts`: mainsail, klipper, voron, ...) and
  `custom.css` in the `.theme` folder are unchanged. For `custom.css` written against Vuetify 2 see
  [docs/vue3-migration/RELEASE-NOTES.md](../vue3-migration/RELEASE-NOTES.md): the class and variable names changed, and an
  old rule stops matching without an error.

## Theme files

Export writes a JSON file; import reads one. `src/plugins/themeFile.ts`:

```json
{
  "format": "mainsail-theme",
  "version": 1,
  "interface": "new",
  "name": "optional",
  "tokens": { "radius": 8, "tone": "ink" }
}
```

- `interface` is `classic` (also assumed when missing) or `new`. A file for the other interface is refused
  (`otherInterface`) when the importing side states which one it wants.
- A file longer than 4096 characters (`MAX_THEME_FILE_SIZE`) is refused (`tooLarge`); so is anything that is not JSON
  (`notJson`), is not a Mainsail theme (`notTheme`), has another version (`unsupportedVersion`), has a key outside
  `format`, `version`, `interface`, `name`, `tokens`, or a token outside the set of its interface (`unknownKey`), a value
  that is not allowed (`invalidValue`), or a name longer than 60 characters. **A refused file changes nothing.**
- The accent is written only when it is a custom colour.
- Tests: `tests/plugins/themeFile.spec.ts` (15 `it`), and in the demo "exports the theme to a file that can be imported
  again" and "rejects theme files with unknown or invalid content and changes nothing".

## Light and dark mode and the toggle

- `uiSettings.mode`: `dark` (the default value of the setting), `light` or `auto`. `auto` follows the system
  (`prefers-color-scheme: dark`, `resolveDarkMode`). `uiSettings.showModeToggle` (default `true`) shows a button in the top
  bar, in the rail of the new interface and in the Helm bar.
- One click switches to the other mode: from dark to light and from light to dark. In `auto` it switches to the opposite
  of what the system is showing and so leaves `auto` (`toggledThemeMode`). The button's tooltip says what a click will
  do. The choice is remembered after a reload and the toggle can be removed in the settings
  (`cypress/demo/mode-toggle.cy.ts`: five tests).
- Mainsail's own class `html.theme--dark` / `html.theme--light` is set from the first page load, which the release notes
  list as a change from Vuetify 2.

## KlipperScreen themes

`klipperscreen/` holds one KlipperScreen style per shell preset and mode: 11 presets x dark and light = 22 files, the
plain name for dark (`klipperscreen/styles/harbor/style.css`) and `-light` for light. They change colours only.

- Generated by `klipperScreenTheme` in `src/plugins/klipperScreenTheme.ts` from the same palette code as the shell
  themes. The file starts with a header comment naming the generator.
- Install: copy the folder into KlipperScreen's `styles`, copy an `images` folder from `material-dark` (dark themes) or
  `material-light` (light themes) into it, set `theme: <name>` under `[main]` in `KlipperScreen.conf`, restart. The icons
  are not in this repository. Full steps: [klipperscreen/README.md](../../klipperscreen/README.md).
- Checks in `tests/plugins/klipperScreenTheme.spec.ts`: the files equal what the generator writes, there is no
  `style.conf`, every colour name used by KlipperScreen's base stylesheet is defined as a 6-digit hex value, text is
  readable (4.5:1, `KLIPPERSCREEN_MIN_CONTRAST`) on the background and the active background, the status colours and the
  text in status popups are readable, and information, warning and error differ in hue. Regenerate with
  `UPDATE_KLIPPERSCREEN_THEMES=1 npx vitest run tests/plugins/klipperScreenTheme.spec.ts`.
- **Not checked:** the files have not been loaded in KlipperScreen itself (its README says so); the manual check is the
  "Colour themes" part of [docs/helm-device-checklist.md](../helm-device-checklist.md).

## Code

`src/plugins/themeTokens.ts` (classic tokens, contrast maths, chart palettes, presets), `shellTheme.ts` (shell tokens,
palettes, presets, variables), `themeFile.ts`, `themeMode.ts`, `klipperScreenTheme.ts`;
`src/components/settings/SettingsAppearanceTab.vue` and `src/components/settings/Appearance/` (preset cards and
previews); `src/components/mixins/theme.ts`; `src/App.vue` (applies variables and attributes).

## Tests

`tests/plugins/themeTokens.spec.ts` (32 `it`), `shellTheme.spec.ts` (23), `themeFile.spec.ts` (15), `themeMode.spec.ts`
(5), `klipperScreenTheme.spec.ts`; demo `cypress/demo/theming.cy.ts` (7), `theming-shell.cy.ts` (10),
`mode-toggle.cy.ts` (5).

## Known limits

- The classic `accent` is stored under `uiSettings.primary` (the older setting), so the accent in the Appearance tab and
  the primary colour in the UI settings are the same value (demo test "keeps the primary colour setting of the UI
  settings in sync with the accent").
- Presets are fixed in code; custom presets are not stored, only exported as files.
