import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import legacy from '@vitejs/plugin-legacy'
import version from 'vite-plugin-package-version'
import { defineConfig } from 'vitest/config'

import Components from 'unplugin-vue-components/vite'

import path from 'path'
import buildVersion from './src/plugins/build-version.ts'
import buildReleaseInfo from './src/plugins/build-release_info.ts'
import { VitePWA, type VitePWAOptions } from 'vite-plugin-pwa'
import postcssNesting from 'postcss-nesting'

const PWAConfig: Partial<VitePWAOptions> = {
    registerType: 'autoUpdate',
    includeAssets: ['fonts/**/*.woff2', 'img/**/*.svg', 'img/**/*.png'],
    manifest: {
        name: 'Mainsail',
        short_name: 'Mainsail',
        description: 'Web interface for Klipper 3D printer firmware',
        theme_color: '#D51F26',
        display: 'standalone',
        start_url: '/',
        background_color: '#121212',
        icons: [
            {
                src: '/img/icons/icon-192.png',
                sizes: '192x192',
                type: 'image/png',
            },
            {
                src: '/img/icons/icon-192-maskable.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'maskable',
            },
            {
                src: '/img/icons/icon-512.png',
                sizes: '512x512',
                type: 'image/png',
            },
            {
                src: '/img/icons/icon-512-maskable.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
            },
        ],
    },
    workbox: {
        globPatterns: ['**/*.{js,css,html,woff,woff2,png,svg}'],
        navigateFallbackDenylist: [/^\/(access|api|printer|server|websocket)/, /^\/webcam[2-4]?/],
        runtimeCaching: [
            {
                urlPattern: /\/config\.json$/,
                handler: 'StaleWhileRevalidate',
                options: {
                    cacheName: 'config.json',
                    cacheableResponse: {
                        statuses: [0, 200],
                    },
                },
            },
        ],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
    },
    /* enable sw on development */
    devOptions: {
        enabled: true,
        type: 'module',
        suppressWarnings: true,
    },
}

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [
        VitePWA(PWAConfig),
        buildVersion(),
        buildReleaseInfo(),
        vue(),
        // B0: Vuetify 3 components and directives are auto-imported by vite-plugin-vuetify
        vuetify({ autoImport: true }),
        version(),
        // B0: vite-plugin-checker (plain tsc) dropped; vue-tsc runs separately
        Components({
            dts: true, // local components only, no VuetifyResolver
        }),
        // B0: the A9 floor setup (A9 is not merged yet): core-js usage polyfills for Safari 13
        legacy({
            renderLegacyChunks: false,
            modernPolyfills: true,
            modernTargets: ['safari >= 13', 'ios_saf >= 13'],
        }),
    ],

    css: {
        preprocessorOptions: {
            sass: {
                silenceDeprecations: ['import', 'global-builtin', 'slash-div', 'if-function'],
                quietDeps: true,
            },
            scss: {
                silenceDeprecations: ['import', 'global-builtin', 'slash-div', 'if-function'],
                quietDeps: true,
            },
        },
        postcss: {
            plugins: [postcssNesting()],
        },
    },

    build: {
        target: 'safari13',
        rolldownOptions: {
            output: {
                manualChunks: (id: string) => {
                    if (!id.includes('node_modules')) return

                    // split these libs (incl. their @lib/* scoped packages) into their own chunks
                    const chunkedLibs = ['codemirror', 'vuetify', 'echarts', 'overlayscrollbars']
                    for (const lib of chunkedLibs) {
                        if (id.includes(`/node_modules/${lib}/`) || id.includes(`/node_modules/@${lib}/`)) {
                            return lib
                        }
                    }
                },
            },
        },
    },

    envPrefix: 'VUE_',
    resolve: {
        alias: [
            { find: '@', replacement: path.resolve(import.meta.dirname, './src') },
            // B0: vue-toast-notification 3 ships only a UMD build whose require('vue') resolves to
            // vue.cjs.prod.js and drags the template compiler into the bundle. Pin `vue` to the runtime build.
            { find: /^vue$/, replacement: 'vue/dist/vue.runtime.esm-bundler.js' },
            { find: 'stream', replacement: 'stream-browserify' },
            { find: 'events', replacement: 'events' },
        ],
    },

    // 'global' is required by node polyfills (stream-browserify, events) at runtime
    define: {
        global: 'globalThis',
    },

    // Vite 8 transforms TS via Oxc, which (unlike the build) does not auto-detect
    // experimentalDecorators from tsconfig in per-file transforms (e.g. Vitest).
    // Vue 2 class components rely on legacy decorators, so enable them explicitly.
    oxc: {
        decorator: {
            legacy: true,
        },
    },

    optimizeDeps: {
        include: ['events'],
    },

    server: {
        host: '0.0.0.0',
        port: 8080,
    },

    test: {
        environment: 'node',
        include: ['tests/**/*.spec.ts'],
    },
})
