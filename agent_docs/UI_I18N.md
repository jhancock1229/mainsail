# UI & Internationalization

## Vuetify

Use Vuetify 3 utility classes instead of custom CSS (`ma-2`, `d-flex`, `text-h6`, `text-medium-emphasis`, ...).
`eslint-plugin-vuetify` (`recommended`, all of `src`) reports Vuetify 2 components and props in templates, such as
`v-list-item-content`, `v-subheader`, `outlined` or `left`/`right` on icons. It reports Vuetify 2 classes such as
`subtitle-1` only in a static `class="..."` attribute: classes in `:class` bindings, in strings in scripts, in CSS
selectors and Vuetify 2 component class names (`v-subheader`) are not reported. `npm run check:vue2-classes` (part of
`npm run verify`) checks those: use `text-error`, `text-disabled`, `text-medium-emphasis`/`text-high-emphasis`,
`text-subtitle-2`, `<v-col cols="12" md="4">` (Vuetify 3 has no `.col-*` or `.row` classes) and `:deep()` instead of
`error--text`, `text--disabled`, `text--secondary`/`text--primary`, `subtitle-2`, `class="col-12 col-md-4"` and
`::v-deep`.

Documentation: [Vuetify 3 Spacing](https://vuetifyjs.com/en/styles/spacing/) | [Flex](https://vuetifyjs.com/en/styles/flex/) | [Typography](https://vuetifyjs.com/en/styles/text-and-typography/) | [Upgrade guide](https://vuetifyjs.com/en/getting-started/upgrade-guide/)

Theme colours are CSS variables in the `rgb(var(--v-theme-primary))` form. Mainsail's own CSS variables must not
start with `--v-` (Vuetify's prefix); use `--ms-` or a feature prefix such as `--theme-` or `--shell-`.

## Icons

Import icons from `@mdi/js`, assign them to a class property and use them in the template, either as the slot text
(`<v-icon>{{ mdiCheck }}</v-icon>`) or through an icon prop (`:icon="mdiCheck"`, `:prepend-icon="mdiCheck"`).
Vuetify uses the `mdi-svg` icon set (`src/plugins/vuetify.ts`), so the path strings render as SVG.

Icon search: [Material Design Icons](https://pictogrammers.com/library/mdi/)

## Internationalization

All UI text must use `$t()` for localization.
No hardcoded user-facing strings.

- In templates and components: `$t('Key')`. Plurals use `$t('Key', n)` (there is no `$tc`), named values
  `$t('Key', { name })`, both together `$t('Key', n, { named: { name } })`.
- In plain `.ts` files: `import i18n from '@/plugins/i18n'` and `i18n.global.t('Key')`.
- vue-i18n 11 compiles every message strictly: `{name}`, `|` for plurals and `@:` for links. `npm run check:compile`
  compiles all locale strings.

Documentation: [vue-i18n](https://vue-i18n.intlify.dev/)

### Locale Files

Location: `src/locales/`
Format: JSON with alphabetically sorted keys (case-insensitive)

Sorting is enforced by ESLint/Prettier.

### Adding New Strings

1. Add to `en.json` first
2. Place in alphabetical order within the section
