import { defineComponent, h, type App } from 'vue'
import { VListSubheader } from 'vuetify/components/VList'
import { VTable } from 'vuetify/components/VTable'
import { VTabsWindow, VTabsWindowItem } from 'vuetify/components/VTabs'
import { VExpansionPanelText, VExpansionPanelTitle } from 'vuetify/components/VExpansionPanel'

/**
 * B1 shims (plan 3.6): temporary Vuetify 2 tag names over their Vuetify 3 equivalents, so templates
 * the codemods could not convert still render. Deleted in B11.
 */
const warned = new Set<string>()
function warnOnce(name: string) {
    if (!import.meta.env.DEV || warned.has(name)) return
    warned.add(name)
    window.console.warn(`[vuetify2Shims] <${name}> is a Vuetify 2 shim`)
}

// a wrapper that renders its default slot inside `tag` with a Vuetify 2-like class
function passthrough(name: string, tag: string, cls: string) {
    return defineComponent({
        name,
        inheritAttrs: true,
        setup(_props, { slots }) {
            warnOnce(name)
            return () => h(tag, { class: cls }, slots.default?.())
        },
    })
}

// a wrapper that forwards attrs and slots to a Vuetify 3 component
function alias(name: string, target: unknown) {
    return defineComponent({
        name,
        inheritAttrs: false,
        setup(_props, { attrs, slots }) {
            warnOnce(name)
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            return () => h(target as any, attrs, slots)
        },
    })
}

export function installVuetify2Shims(app: App): void {
    app.component('VListItemContent', passthrough('VListItemContent', 'div', 'v-list-item-content'))
    app.component('VListItemIcon', passthrough('VListItemIcon', 'div', 'v-list-item-icon'))
    app.component('VListItemAvatar', passthrough('VListItemAvatar', 'div', 'v-list-item-avatar'))
    app.component('VSubheader', alias('VSubheader', VListSubheader))
    app.component('VSimpleTable', alias('VSimpleTable', VTable))
    app.component('VTabsItems', alias('VTabsItems', VTabsWindow))
    app.component('VTabItem', alias('VTabItem', VTabsWindowItem))
    app.component('VExpansionPanelHeader', alias('VExpansionPanelHeader', VExpansionPanelTitle))
    app.component('VExpansionPanelContent', alias('VExpansionPanelContent', VExpansionPanelText))
}
