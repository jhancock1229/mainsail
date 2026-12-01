// Reads the "ready" globs of the Vue 3 migration ratchet (plan 3.3): every scripts/vue3-ready/<phase-id>.txt lists the
// globs of the files a phase has finished. Blank lines and lines starting with # are ignored.
import fs from 'node:fs'
import path from 'node:path'

const here = path.dirname(new URL(import.meta.url).pathname)

export function readyGlobs(dir = here) {
    return fs
        .readdirSync(dir)
        .filter((name) => name.endsWith('.txt'))
        .sort()
        .flatMap((name) =>
            fs
                .readFileSync(path.join(dir, name), 'utf8')
                .split('\n')
                .map((line) => line.trim())
                .filter((line) => line && !line.startsWith('#'))
        )
}

/** Converts a glob with `**`, `*`, `?` and `{a,b}` into an anchored regular expression for repo-relative paths. */
export function globToRegExp(glob) {
    let out = ''
    for (let i = 0; i < glob.length; i++) {
        const c = glob[i]
        if (c === '*' && glob[i + 1] === '*') {
            // `**/` matches zero or more directories, a trailing `**` anything
            if (glob[i + 2] === '/') {
                out += '(?:.*/)?'
                i += 2
            } else {
                out += '.*'
                i += 1
            }
        } else if (c === '*') out += '[^/]*'
        else if (c === '?') out += '[^/]'
        else if (c === '{') {
            const end = glob.indexOf('}', i)
            out +=
                '(?:' +
                glob
                    .slice(i + 1, end)
                    .split(',')
                    .map(escape)
                    .join('|') +
                ')'
            i = end
        } else out += escape(c)
    }
    return new RegExp('^' + out + '$')
}

const escape = (s) => s.replace(/[.+^$()|[\]\\]/g, '\\$&')

export function matcher(globs = readyGlobs()) {
    const res = globs.map(globToRegExp)
    return (file) => res.some((re) => re.test(file.split(path.sep).join('/')))
}
