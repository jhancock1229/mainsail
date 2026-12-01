# Vue & TypeScript

## Class Components (vue-facing-decorator)

Write components as classes with [vue-facing-decorator](https://facing-dev.github.io/vue-facing-decorator/) 4.
Never use `<script setup>` or plain Options API (`defineComponent({ data, methods })`).

See canonical example: [examples/VueComponentExample.vue](examples/VueComponentExample.vue)

### Imports and export

- Import everything from `vue-facing-decorator`: `Component`, `Prop`, `Watch`, `Ref`, `VModel`, `Emit`, `Inject`,
  `Provide`, `Setup`, `mixins`, `toNative`.
- Extend mixins with `mixins(BaseMixin, OtherMixin)` (lower-case; the Vue 2 `Mixins()` is gone).
- A `.vue` file ends with `export default toNative(MyComponent)`. Mixins in `src/components/mixins/*.ts` export the
  class itself (`export default class BaseMixin extends Vue`), never `toNative`, so other classes can extend them.
- A class that needs to extend another component's class imports that class, not the `toNative` value.

### Props, v-model and events

- Props: `@Prop({ type: String, required: true }) readonly title!: string`. Give every prop a `type`, and `required`
  or `default`.
- `@VModel()` binds `modelValue` / `update:modelValue` (Vue 3). Parents use `v-model="x"`, or `:model-value` with
  `@update:model-value`. There is no `value` / `input` pair any more.
- Declare the events a component emits: `@Component({ emits: ['close', 'update:modelValue'] })`. Undeclared events
  also land on the root element as native listeners.
- No `.sync` and no `.native`: use `:x` with `@update:x`, and put DOM listeners on an element.
- `@Setup(() => useSomething())` brings a composable into a class field. Use it only for third-party composables.

### Templates

- Multi-statement inline handlers must be arrow functions (`@click="() => { a(); b() }"`). Prettier removes the `;`
  that Vue 3 needs to read a plain statement list.
- vue-tsc checks templates. Props declared with decorators are not typed in a parent's template, so arrow functions
  passed as props need explicit parameter types.

### Class Member Order

1. `@Prop` / `@VModel` declarations
2. Data fields (class properties)
3. Getters (computed properties)
4. `@Watch` decorators
5. Lifecycle hooks (`created`, `mounted`, `beforeUnmount`, `unmounted`)
6. Methods

## TypeScript

Use explicit types for props, return values, and complex objects.
Use `@/` alias for imports (e.g., `import { foo } from '@/store/types'`).

`npm run typecheck` runs `vue-tsc --noEmit -p .` over `.ts` and `.vue` files, templates included. It must stay at 0
errors.

## Template Best Practices

Extract complex logic into computed properties.
Keep templates declarative - no inline filtering or complex expressions.

## Cleanup in beforeUnmount

Always clean up resources in `beforeUnmount` (Vue 3 has no `beforeDestroy` / `destroyed`):

- Event listeners
- Timers and intervals
- Observers (ResizeObserver, MutationObserver)
- ECharts instances
- WebSocket/WebRTC connections

Callbacks that can still fire after unmount (image `load`/`error`, timers, socket replies) must check that their
`@Ref` element still exists: Vue 3 sets template refs to `null` on unmount.
