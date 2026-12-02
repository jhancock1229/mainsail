# Vue 3 / Vuetify 3 release notes

Mainsail moved from Vue 2 + Vuetify 2 to Vue 3 + Vuetify 3 (see [PLAN.md](PLAN.md)). For people who use the
interface nothing has to be done: settings, layouts and themes carry over. This page lists what changes for people who
style Mainsail themselves.

## Custom CSS (`.theme/custom.css`)

Mainsail still loads `custom.css` from the `.theme` folder of the config root, after its own styles, exactly as before.
What changed is the markup and the variables it styles: Vuetify 3 renamed most of its classes and CSS variables. A rule
written for Vuetify 2 does not cause an error, it simply stops matching, so a custom theme can look half-applied after
the update without any message. Check your `custom.css` against the tables below.

### CSS variables

| Before (Vuetify 2)                                              | Now (Vuetify 3)                                                     | Note                                                                                                                                             |
| --------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `var(--v-primary-base)` (a hex colour)                          | `rgb(var(--v-theme-primary))`                                       | `--v-theme-*` holds an `r,g,b` triplet such as `33,150,243`, not a colour: wrap it in `rgb()`. Transparency: `rgba(var(--v-theme-primary), 0.5)` |
| `--v-secondary-base`, `--v-error-base`, `--v-success-base`, ... | `--v-theme-secondary`, `--v-theme-error`, `--v-theme-success`, ...  | same triplet format, for `primary`, `secondary`, `error`, `info`, `success` and `warning`                                                        |
| `--v-primary-lighten1`, `--v-primary-darken2`, ...              | `--v-theme-primary-lighten-1`, `--v-theme-primary-darken-2`, ...    | triplets as well; Mainsail generates `-lighten-1` to `-4` and `-darken-1` to `-4` for `primary` and `secondary` only                             |
| (none)                                                          | `--v-theme-background`, `--v-theme-surface`, `--v-theme-on-surface` | new: page background, card background and the text colour on cards, all triplets                                                                 |
| `--v-btn-text-primary`                                          | `--ms-btn-text-primary`                                             | Mainsail's own variable (text colour on primary buttons). Renamed so it cannot clash with Vuetify 3, which owns the `--v-` prefix                |
| `--v-toolbar-base`                                              | `--ms-toolbar-base`                                                 | Mainsail's own variable, read by the toolbars of the file editor and of the Markdown preview. Set it under the new name                          |
| `--color-primary`, `--color-logo`, `--color-warning`            | unchanged                                                           | still plain colours, no `rgb()` needed                                                                                                           |

### Classes

| Before (Vuetify 2)                                                       | Now (Vuetify 3)                                                                                     |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `.theme--dark` / `.theme--light` on `.v-application` and every component | `.v-theme--dark` / `.v-theme--light` on `.v-application`, on cards, lists, dialogs and so on        |
| `html.theme--dark` / `html.theme--light` (Mainsail's own class)          | unchanged, and now set from the first page load (before, dark mode only got it after a mode switch) |
| `.v-btn--outlined`, `.v-btn--text`, `.v-btn--depressed`                  | `.v-btn--variant-outlined`, `.v-btn--variant-text`, `.v-btn--variant-flat`                          |
| `.primary--text`, `.red--text`                                           | `.text-primary`, `.text-red`                                                                        |
| `.primary`, `.grey.darken-3` (background colour)                         | `.bg-primary`, `.bg-grey-darken-3`                                                                  |
| `.text--primary`, `.text--secondary`, `.text--disabled`                  | `.text-high-emphasis`, `.text-medium-emphasis`, `.text-disabled`                                    |
| `.row`, `.col`, `.col-12`, `.col-md-6`                                   | `.v-row`, `.v-col`, `.v-col-12`, `.v-col-md-6`                                                      |
| `.subtitle-1`, `.body-2`, `.caption`, `.headline`, `.title`              | `.text-subtitle-1`, `.text-body-2`, `.text-caption`, `.text-h5`, `.text-h6`                         |
| `.v-input__slot`, `.v-text-field--outlined fieldset`                     | `.v-field`, `.v-field--variant-outlined .v-field__outline`                                          |
| `.v-list-item__title`, `.v-subheader`                                    | `.v-list-item-title`, `.v-list-subheader`                                                           |
| `.v-main__wrap`                                                          | gone: style `.v-main`                                                                               |
| `.v-dialog--active`, `.v-dialog__content`                                | `.v-dialog.v-overlay--active`; the dialog box is `.v-dialog > .v-overlay__content`                  |
| `.v-menu__content`, `.menuable__content__active`                         | `.v-menu > .v-overlay__content` (open: `.v-menu.v-overlay--active > .v-overlay__content`)           |
| `.v-toolbar__content`, `.v-app-bar`, `.v-navigation-drawer__content`     | unchanged                                                                                           |

### Dialogs, menus and tooltips are no longer inside `#app`

Vuetify 3 renders every dialog, menu, tooltip and select list into a `.v-overlay-container` element directly under
`<body>`, next to `#app` rather than inside it. A selector that starts with `#app` or `.v-application` therefore no longer
reaches them. Start such rules at `.v-overlay-container`, at the overlay itself (`.v-dialog`, `.v-menu`), or at `html`
for the light or dark variant. Overlays carry their own `.v-theme--dark` / `.v-theme--light` class.

### Examples

Each pair below was checked in the built app (Chromium and WebKit): the "before" rule no longer changes anything, the
"after" rule applies.

```css
/* before: primary-coloured outline on outlined buttons */
.v-btn--outlined {
  border-color: var(--v-primary-base);
}
/* after */
.v-btn.v-btn--variant-outlined {
  border-color: rgb(var(--v-theme-primary));
}

/* before: cards in dark mode */
.theme--dark.v-card {
  background-color: #263238;
}
/* after: either the Vuetify class on the card or Mainsail's class on <html> */
.v-card.v-theme--dark,
html.theme--dark .v-card {
  background-color: #263238;
}

/* before: a tinted dialog header */
.v-application .v-dialog .v-card .v-toolbar {
  background-color: rgba(33, 150, 243, 0.3);
}
/* after: dialogs live in .v-overlay-container, outside .v-application */
.v-overlay-container .v-dialog .v-card .v-toolbar {
  background-color: rgba(var(--v-theme-primary), 0.3);
}

/* before: Mainsail's text colour on primary buttons */
.my-button {
  color: var(--v-btn-text-primary);
}
/* after */
.my-button {
  color: var(--ms-btn-text-primary);
}

/* before: primary-coloured text in bold */
.primary--text {
  font-weight: 700;
}
/* after */
.text-primary {
  font-weight: 700;
}
```

## Other notes

- The oldest supported Safari / iOS version is listed under "Browser Support" in the [README](../../README.md#browser-support).
