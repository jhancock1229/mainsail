# Architecture

**Stack:** Vue 3.5, Vuetify 3, Vuex 4, vue-router 4, vue-i18n 11, vue-facing-decorator 4, TypeScript (strict), Vite

**Browser floor:** Safari 15.4 / iOS 15.4 (`build.target` `safari15.4` and the `browserslist` in `package.json`). The
only polyfill is `src/polyfills.ts` (imported first in `src/main.ts`, `AbortSignal.timeout`), and the build ships no
core-js; `npm run check:browser-floor` checks the build.

## Project Structure

| Directory                | Purpose                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------- |
| `src/components/`        | Vue components by feature (dialogs/, panels/, inputs/, webcams/, console/, charts/) |
| `src/components/mixins/` | Reusable Vue mixins                                                                 |
| `src/pages/`             | Page components (Dashboard, Console, Files, Settings)                               |
| `src/store/`             | Vuex modules                                                                        |
| `src/plugins/`           | Vue plugins and utilities                                                           |
| `src/directives/`        | `longpress`, `responsive-class` and `observe-visibility`, registered in `main.ts`   |
| `src/locales/`           | Translation JSON files                                                              |
| `src/types/`             | TypeScript type definitions (`vue-augment.d.ts` types `$store` and `$socket`)       |

## Plugins and local replacements

- `src/plugins/socket.ts`: `getSocket()` / `setSocket()`. Store modules and plain `.ts` files use `getSocket()`;
  components can use `this.$socket`.
- `src/plugins/reactivity.ts`: `set()` / `del()`, the replacement for Vue 2's `Vue.set` / `Vue.delete`.
- `src/plugins/debounce.ts`: the `@Debounce(ms)` method decorator (debounces per instance).
- `src/plugins/eventBus.ts`: a small typed emitter with `on` / `off` / `emit`.
- `src/components/ui/LoadImage.vue` (`<load-image>` with `#image`, `#preloader` and `#error` slots),
  `src/components/ui/InlineSvg.vue` (fetches and sanitises an SVG) and `src/components/ui/OverlayScrollbars.vue`
  (`<overlay-scrollbars>`, OverlayScrollbars 2) replace Vue 2-only plugins.

## Vuex Store Modules

### `src/store/socket/`

WebSocket connection state

### `src/store/server/`

Moonraker API state with submodules:

- `announcements/` - Server announcements
- `history/` - Print history and statistics
- `jobQueue/` - Print job queue
- `power/` - Power device management
- `sensor/` - Sensor data
- `spoolman/` - Filament spool management
- `timelapse/` - Timelapse recording
- `updateManager/` - Software updates

### `src/store/printer/`

Printer state (temperatures, toolhead, extruders)

### `src/store/gui/`

UI state with submodules:

- `console/` - Console settings
- `gcodehistory/` - G-code command history
- `heightmap/` - Bed mesh visualization
- `macros/` - Macro management
- `maintenance/` - Maintenance tracking
- `miscellaneous/` - Misc UI settings
- `navigation/` - Navigation state
- `notifications/` - UI notifications
- `presets/` - Temperature presets
- `reminders/` - User reminders
- `remoteprinters/` - Multi-printer config
- `webcams/` - Webcam configuration

### `src/store/files/`

File browser state

### `src/store/farm/`

Multi-printer management

### `src/store/editor/`

Config file editor state

### `src/store/gcodeviewer/`

G-code viewer state
