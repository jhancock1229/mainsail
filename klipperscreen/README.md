# Mainsail colour themes for KlipperScreen

Each folder in `styles/` is one theme for KlipperScreen, generated from the same palette code as the Mainsail
themes (Settings > Appearance). Every preset comes in two versions: the plain name is dark, and `-light` is light.

These themes change colours only. KlipperScreen's layout and screens stay as they are.

## Install on the printer

KlipperScreen also needs a folder of icons next to each theme. The icons are not in this repository, so copy them
from KlipperScreen's own themes on the printer:

1. Copy the theme folder into KlipperScreen's `styles` folder, for example `~/KlipperScreen/styles/harbor`.
2. Copy an icons folder into it. Dark themes use the dark icons, light themes use the light icons:

   ```sh
   # dark theme (for example harbor)
   cp -r ~/KlipperScreen/styles/material-dark/images ~/KlipperScreen/styles/harbor/

   # light theme (for example harbor-light)
   cp -r ~/KlipperScreen/styles/material-light/images ~/KlipperScreen/styles/harbor-light/
   ```

3. In `KlipperScreen.conf`, under `[main]`, set the theme:

   ```ini
   theme: harbor
   ```

   Use `harbor-light` for the light version. Then restart KlipperScreen.

Without step 2 every icon is missing (KlipperScreen looks for icons in the theme's `images` folder).

## What is checked

`tests/plugins/klipperScreenTheme.spec.ts` checks every theme:

- the file matches what the generator writes;
- there is no `style.conf`, so KlipperScreen keeps its own graph colours;
- every colour name KlipperScreen's base stylesheet uses is defined, with a 6-digit hex value;
- text is readable on the background and on the active background;
- the status colours (information, warning, error) are readable on the background;
- text inside the status popups is readable;
- information, warning and error differ in hue.

Regenerate the files after changing the Mainsail palette:

```sh
UPDATE_KLIPPERSCREEN_THEMES=1 npx vitest run tests/plugins/klipperScreenTheme.spec.ts
```

## Not yet checked

These files have not been loaded in KlipperScreen itself. Check them on a real screen with
`docs/helm-device-checklist.md` before relying on them.
