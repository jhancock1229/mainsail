import { mount, type ComponentMountingOptions } from '@vue/test-utils'
import { defineComponent, h, type Component, type Plugin } from 'vue'
import { toNative } from 'vue-facing-decorator'

/**
 * Test helpers for Vue 3 components (B1). They replace the Vue 2 patterns the specs used before:
 * `new X({ propsData })`, `new Vue({ render }).$mount()` and `X.options.methods`.
 */

type Options = {
    methods?: Record<string, (...args: never[]) => unknown>
    computed?: Record<string, unknown>
    extends?: Options
}

/**
 * The options object of a compiled component (what `toNative` returns), with the methods and computed of the class and
 * of the classes it extends merged in, so a spec can call a method against a stand-in for `this`.
 */
export function componentOptions<M = Record<string, (...args: never[]) => unknown>>(
    component: unknown
): { methods: M; computed: Record<string, unknown> } {
    const chain: Options[] = []
    for (let options = component as Options | undefined; options; options = options.extends) chain.unshift(options)

    const methods = Object.assign({}, ...chain.map((options) => options.methods ?? {}))
    const computed = Object.assign({}, ...chain.map((options) => options.computed ?? {}))

    return { methods: methods as M, computed }
}

/**
 * Mounts a component with @vue/test-utils. `plugins` are installed on the test app (store, i18n stand-ins and so on).
 */
export function mountComponent<T extends Component>(
    component: T,
    options: ComponentMountingOptions<T> & { plugins?: Plugin[] } = {}
) {
    const { plugins = [], global = {}, ...rest } = options
    return mount(component, {
        ...rest,
        global: { ...global, plugins: [...(global.plugins ?? []), ...plugins] },
    } as ComponentMountingOptions<T>)
}

/**
 * Mounts a decorated mixin class on its own, as a renderless component, and returns its instance.
 */
export function mountMixin<T>(
    mixin: unknown,
    options: ComponentMountingOptions<Component> & { plugins?: Plugin[] } = {}
) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const native = toNative(mixin as any)
    const host = defineComponent({ extends: native, render: () => h('div') })
    const wrapper = mountComponent(host, options)

    return { wrapper, vm: wrapper.vm as unknown as T }
}
