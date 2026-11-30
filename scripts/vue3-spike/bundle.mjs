// Bundles one framework-only entry (no app code) and prints minified and gzip sizes.
import { build } from 'rolldown'
import zlib from 'zlib'

const dir = process.argv[2]
const out = await build({
    input: dir + '/entry.js',
    write: false,
    cwd: dir,
    platform: 'browser',
    transform: {
        define: {
            'process.env.NODE_ENV': '"production"',
            __VUE_OPTIONS_API__: 'true',
            __VUE_PROD_DEVTOOLS__: 'false',
            __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
            __VUE_I18N_FULL_INSTALL__: 'true',
            __VUE_I18N_LEGACY_API__: 'false',
            __INTLIFY_PROD_DEVTOOLS__: 'false',
            __INTLIFY_JIT_COMPILATION__: 'false',
            __INTLIFY_DROP_MESSAGE_COMPILER__: 'false',
        },
    },
    output: { format: 'esm', minify: true },
})
const code = out.output[0].code
console.log(
    dir.split('/').pop(),
    (code.length / 1024).toFixed(1),
    'kB',
    (zlib.gzipSync(code, { level: 9 }).length / 1024).toFixed(1),
    'kB gzip'
)
