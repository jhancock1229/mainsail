import fs from 'fs'
import zlib from 'zlib'
import path from 'path'
const dir = process.argv[2]
let t = { js: [0, 0], css: [0, 0] }
const rows = []
for (const f of fs.readdirSync(dir)) {
    const ext = path.extname(f).slice(1)
    if (!t[ext]) continue
    const b = fs.readFileSync(path.join(dir, f))
    const g = zlib.gzipSync(b, { level: 9 }).length
    t[ext][0] += b.length
    t[ext][1] += g
    rows.push([f, b.length, g])
}
rows.sort((a, b) => b[1] - a[1])
for (const r of rows.slice(0, +process.argv[3] || 12))
    console.log(r[0].padEnd(50), (r[1] / 1024).toFixed(1).padStart(9), (r[2] / 1024).toFixed(1).padStart(8))
console.log(
    'TOTAL js',
    (t.js[0] / 1024).toFixed(1),
    'kB gzip',
    (t.js[1] / 1024).toFixed(1),
    '| css',
    (t.css[0] / 1024).toFixed(1),
    'gzip',
    (t.css[1] / 1024).toFixed(1),
    '| files',
    rows.length
)
