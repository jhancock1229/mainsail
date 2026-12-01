import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import version from 'vite-plugin-package-version'
import { defineConfig } from 'vitest/config'

import Components from 'unplugin-vue-components/vite'

import path from 'path'
import buildVersion from './src/plugins/build-version.ts'
import buildReleaseInfo from './src/plugins/build-release_info.ts'
import { VitePWA, type VitePWAOptions } from 'vite-plugin-pwa'
import postcssNesting from 'postcss-nesting'
import legacy from '@vitejs/plugin-legacy'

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
        // Browser floor is Safari 13 / iOS 13: adds a usage-based core-js polyfill chunk for the modern build only.
        legacy({
            renderLegacyChunks: false,
            modernPolyfills: true,
            modernTargets: ['safari >= 13', 'ios_saf >= 13'],
        }),
        buildVersion(),
        buildReleaseInfo(),
        vue(),
        // Vuetify 3 components and directives used in templates are imported on demand
        vuetify({ autoImport: true }),
        version(),
        // local components only; Vuetify is handled by vite-plugin-vuetify. Type checking of .vue files
        // runs through vue-tsc in `npm run typecheck` (vite-plugin-checker could only run plain tsc).
        Components({
            dts: true,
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
            // vue-toast-notification 3 ships only a UMD build whose require('vue') resolves to vue.cjs.prod.js,
            // which drags the template compiler into the bundle (+32.6 kB gzip). Pin `vue` to the runtime build.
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
    // vue-facing-decorator class components use legacy (stage-2) decorators, so enable them explicitly.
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
        // Vuetify 3 imports its own .css files, which Node cannot load; let Vite transform them
        server: { deps: { inline: ['vuetify'] } },
    },
})
