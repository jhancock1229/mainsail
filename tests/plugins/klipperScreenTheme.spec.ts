import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrastRatio, hexToHsl } from '@/plugins/themeTokens'
import { KLIPPERSCREEN_MIN_CONTRAST, klipperScreenThemes, popupTextOn } from '@/plugins/klipperScreenTheme'

const stylesDir = path.resolve(__dirname, '../../klipperscreen/styles')
const REQUIRED = [
    'bg',
    'text',
    'text-inv',
    'lines',
    'active',
    'echo',
    'warning',
    'error',
    'color1',
    'color2',
    'color3',
    'color4',
    'switch-scale-bg',
]
const themes = klipperScreenThemes()

const colourOf = (css: string, name: string): string => {
    const match = css.match(new RegExp(`@define-color ${name} (#[0-9a-fA-F]{6});`))
    if (match === null) throw new Error(`missing ${name}`)
    return match[1]
}
const hueDistance = (a: number, b: number): number => Math.min(Math.abs(a - b), 360 - Math.abs(a - b))

if (process.env.UPDATE_KLIPPERSCREEN_THEMES) {
    it('writes the themes into klipperscreen/styles', () => {
        themes.forEach(({ folder, css }) => {
            fs.mkdirSync(path.join(stylesDir, folder), { recursive: true })
            fs.writeFileSync(path.join(stylesDir, folder, 'style.css'), css)
        })
    })
}

describe('KlipperScreen themes', () => {
    it.each(themes.map((theme) => theme.folder))('%s is the file the generator writes', (folder) => {
        const theme = themes.find((entry) => entry.folder === folder)
        expect(fs.readFileSync(path.join(stylesDir, folder, 'style.css'), 'utf8')).toBe(theme?.css)
    })

    it.each(themes.map((theme) => theme.folder))(
        '%s has no style.conf, so KlipperScreen keeps its graph colours',
        (folder) => {
            expect(fs.existsSync(path.join(stylesDir, folder, 'style.conf'))).toBe(false)
        }
    )

    it.each(themes.map((theme) => theme.folder))('%s defines every colour name with a hex value', (folder) => {
        const css = fs.readFileSync(path.join(stylesDir, folder, 'style.css'), 'utf8')
        REQUIRED.forEach((name) => expect(() => colourOf(css, name), name).not.toThrow())
    })

    it.each(themes.map((theme) => theme.folder))('%s has readable text on the background', (folder) => {
        const css = fs.readFileSync(path.join(stylesDir, folder, 'style.css'), 'utf8')
        expect(contrastRatio(colourOf(css, 'text'), colourOf(css, 'bg'))).toBeGreaterThanOrEqual(
            KLIPPERSCREEN_MIN_CONTRAST
        )
    })

    it.each(themes.map((theme) => theme.folder))('%s has readable text on the active background', (folder) => {
        const css = fs.readFileSync(path.join(stylesDir, folder, 'style.css'), 'utf8')
        expect(contrastRatio(colourOf(css, 'text'), colourOf(css, 'active'))).toBeGreaterThanOrEqual(
            KLIPPERSCREEN_MIN_CONTRAST
        )
    })

    it.each(themes.map((theme) => theme.folder))('%s has readable status text on the background', (folder) => {
        const css = fs.readFileSync(path.join(stylesDir, folder, 'style.css'), 'utf8')
        const background = colourOf(css, 'bg')
        ;['echo', 'warning', 'error'].forEach((name) =>
            expect(contrastRatio(colourOf(css, name), background), name).toBeGreaterThanOrEqual(
                KLIPPERSCREEN_MIN_CONTRAST
            )
        )
    })

    it.each(themes.map((theme) => theme.folder))('%s has readable text inside its popups', (folder) => {
        ;['echo', 'warning', 'error'].forEach((name) => {
            const css = fs.readFileSync(path.join(stylesDir, folder, 'style.css'), 'utf8')
            const popup = colourOf(css, name)
            expect(contrastRatio(popupTextOn(popup), popup), name).toBeGreaterThanOrEqual(KLIPPERSCREEN_MIN_CONTRAST)
        })
    })

    it.each(themes.map((theme) => theme.folder))('%s has readable text on the updater button', (folder) => {
        const css = fs.readFileSync(path.join(stylesDir, folder, 'style.css'), 'utf8')
        expect(contrastRatio(colourOf(css, 'text'), colourOf(css, 'color3'))).toBeGreaterThanOrEqual(
            KLIPPERSCREEN_MIN_CONTRAST
        )
    })

    it.each(themes.map((theme) => theme.folder))('%s sets popup text on the label KlipperScreen draws', (folder) => {
        const css = fs.readFileSync(path.join(stylesDir, folder, 'style.css'), 'utf8')
        ;['echo', 'warning', 'error'].forEach((name) => expect(css, name).toContain(`.message_popup_${name} label`))
    })

    it.each(themes.map((theme) => theme.folder))('%s tells information, warning and error apart by hue', (folder) => {
        const css = fs.readFileSync(path.join(stylesDir, folder, 'style.css'), 'utf8')
        const hues = ['echo', 'warning', 'error'].map((name) => hexToHsl(colourOf(css, name))[0])
        for (let i = 0; i < hues.length; i++) {
            for (let j = i + 1; j < hues.length; j++) expect(hueDistance(hues[i], hues[j])).toBeGreaterThanOrEqual(30)
        }
    })
})
