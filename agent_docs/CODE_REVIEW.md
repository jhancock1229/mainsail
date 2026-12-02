# Code Review

## How to Review

- Comment only when confidence >80% an issue exists
- One sentence per comment when possible
- Focus on changed files only
- Propose minimal fixes with line references

## Checklist

### Code Quality ([CODE_STYLE.md](CODE_STYLE.md))

- [ ] TypeScript types explicit and correct
- [ ] No unused variables, imports, or dead code
- [ ] Early returns used (no deep nesting)
- [ ] Functions follow single responsibility
- [ ] Magic numbers replaced with named constants

### Vue Components ([VUE_TYPESCRIPT.md](VUE_TYPESCRIPT.md))

- [ ] Class component with vue-facing-decorator (`mixins()`, `export default toNative(...)`), no `<script setup>`
- [ ] Class member order correct (`@Prop` → Data → Getters → `@Watch` → Lifecycle → Methods)
- [ ] `beforeUnmount` cleans up all resources
- [ ] Emitted events are declared in `@Component({ emits })`
- [ ] Complex template logic extracted to computed properties

### UI & i18n ([UI_I18N.md](UI_I18N.md))

- [ ] All UI text uses `$t()`
- [ ] New strings in `en.json` alphabetically sorted
- [ ] Vuetify utility classes preferred over custom CSS
- [ ] No Vuetify 2 components, props, slots or classes (`eslint-plugin-vuetify` reports components and props in
      templates, but classes only in static `class="..."` attributes; `npm run check:vue2-classes` covers `:class`
      bindings, class strings in scripts, HTML strings and CSS selectors such as `.col`, `red--text`, `text--disabled`,
      `subtitle-2` and `::v-deep`, plus `${color}--text`, colour names with a space modifier such as `'grey darken-3'`
      and bare colour classes such as `{ success: on }` in `:class` bindings and `*Class`/`*Classes` getters; check
      `:deep()` rules and colours passed through other names by hand)

### Performance

- [ ] `@Debounce(ms)` (`@/plugins/debounce`) on inputs triggering API calls
- [ ] `throttle()` on resize handlers
- [ ] No raw `console.log`

### Browser floor (Safari 15.4 / iOS 15.4)

- [ ] `npm run check:browser-floor` passes; a new API Safari 15.4 lacks is polyfilled (`src/polyfills.ts`) or guarded
      and listed in `scripts/browser-floor/allowed-apis.json` with its chunk, count and guard. Web workers load no
      polyfills
