/// <reference types="vite/client" />
/// <reference path="../../node_modules/vite-plugin-pwa/client.d.ts" />

declare module '*.vue' {
    import type { DefineComponent } from 'vue'
    const component: DefineComponent
    export default component
}
