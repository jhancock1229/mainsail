/* eslint-disable vue/one-component-per-file -- the shims are throwaway wrappers, deleted in B11 */
import { defineComponent, h, type App, type Component } from 'vue'
import { VCheckboxBtn } from 'vuetify/components/VCheckbox'
import { VListSubheader } from 'vuetify/components/VList'
import { VTable } from 'vuetify/components/VTable'
import { VTabsWindow, VTabsWindowItem } from 'vuetify/components/VTabs'
import { VExpansionPanelText, VExpansionPanelTitle } from 'vuetify/components/VExpansionPanel'

/**
 * B1 shims (plan 3.6): temporary global components with Vuetify 2 tag names, so templates the codemods
 * could not convert still render. The area phases B2–B9 remove every use in their files, and B11 deletes
 * this file. In development each shim logs a one-time warning naming the tag.
 */
const warned = new Set<string>()
function warnOnce(name: string) {
    if (!import.meta.env.DEV || warned.has(name)) return
    warned.add(name)
    window.console.warn(`[vuetify2Shims] <${name}> is a Vuetify 2 tag rendered through a temporary shim`)
}

// renders its default slot inside `tag` with the old Vuetify 2 class, so existing styles still match
function passthrough(name: string, tag: string, cls: string) {
    return defineComponent({
        name,
        setup(_props, { slots }) {
            warnOnce(name)
            return () => h(tag, { class: cls }, slots.default?.())
        },
    })
}

// forwards attrs and slots to the Vuetify 3 equivalent
function alias(name: string, target: Component) {
    return defineComponent({
        name,
        inheritAttrs: false,
        setup(_props, { attrs, slots }) {
            warnOnce(name)
            return () => h(target, attrs, slots)
        },
    })
}

export function installVuetify2Shims(app: App): void {
    app.component('VListItemContent', passthrough('VListItemContent', 'div', 'v-list-item-content'))
    app.component('VListItemIcon', passthrough('VListItemIcon', 'div', 'v-list-item-icon'))
    app.component('VListItemAvatar', passthrough('VListItemAvatar', 'div', 'v-list-item-avatar'))
    app.component('VSubheader', alias('VSubheader', VListSubheader))
    app.component('VSimpleTable', alias('VSimpleTable', VTable))
    app.component('VSimpleCheckbox', alias('VSimpleCheckbox', VCheckboxBtn))
    app.component('VTabsItems', alias('VTabsItems', VTabsWindow))
    app.component('VTabItem', alias('VTabItem', VTabsWindowItem))
    app.component('VExpansionPanelHeader', alias('VExpansionPanelHeader', VExpansionPanelTitle))
    app.component('VExpansionPanelContent', alias('VExpansionPanelContent', VExpansionPanelText))
}
