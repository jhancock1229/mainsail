# Mainsail AI Guidelines

Mainsail is a Vue 3.5 + TypeScript web interface for Klipper 3D printer firmware, using Vuetify 3, Vuex 4, vue-router 4,
vue-i18n 11, and Vite.

> **CRITICAL:** Use class components with **vue-facing-decorator** (`@Component`, `@Prop`, `@Watch`, `mixins()`,
> `export default toNative(...)`).
> Do NOT use `<script setup>` or plain Options API.

## Commands

- `npm run serve` - Dev server (port 8080)
- `npm run build` - Production build
- `npm run lint:fix` - Fix linting
- `npm run format` - Format code
- `npm run typecheck` - Type check with vue-tsc (templates included)
- `npm run test:unit` - Unit tests (Vitest)
- `npm run test:ui` - E2E tests (Cypress)
- `npm run verify` - Lint, format check, typecheck, unit tests and build
- `npm run check:browser-floor` - Check `dist/` against the Safari 15.4 / iOS 15.4 floor (run after a build)
- `demo/demo.sh test` - Browser tests against the simulated printer

## Guidelines

| Topic                             | File                                                         |
| --------------------------------- | ------------------------------------------------------------ |
| Project structure & store modules | [agent_docs/ARCHITECTURE.md](agent_docs/ARCHITECTURE.md)     |
| Vue Class Components & TypeScript | [agent_docs/VUE_TYPESCRIPT.md](agent_docs/VUE_TYPESCRIPT.md) |
| Formatting, naming, patterns      | [agent_docs/CODE_STYLE.md](agent_docs/CODE_STYLE.md)         |
| Vuetify, icons, i18n              | [agent_docs/UI_I18N.md](agent_docs/UI_I18N.md)               |
| Code review checklist             | [agent_docs/CODE_REVIEW.md](agent_docs/CODE_REVIEW.md)       |
| Git workflow & PRs                | [agent_docs/CONTRIBUTING.md](agent_docs/CONTRIBUTING.md)     |
| UX design decisions (Laws of UX)  | [agent_docs/UX_LAWS.md](agent_docs/UX_LAWS.md)               |
