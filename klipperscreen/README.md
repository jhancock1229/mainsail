# Mainsail colour themes for KlipperScreen

Each folder in `styles/` is one theme for KlipperScreen, generated from the same palette code as the Mainsail themes
(Settings > Appearance). Every preset comes in two versions: the plain name is dark, and `-light` is light.

These themes change colours only. KlipperScreen's layout and screens stay as they are.

## Install on the printer

1. Copy the folder you want into KlipperScreen's `styles` folder, for example
   `~/KlipperScreen/styles/harbor`.
2. In `KlipperScreen.conf`, under `[main]`, set the theme:

   ```ini
   theme: harbor
   ```

   Use `harbor-light` for the light version. Then restart KlipperScreen.

KlipperScreen loads the colours from `style.css` and graph colours from `style.conf`. The theme name is read from
`theme` in `[main]` (see `screen.py`, `load_custom_theme`).

## What is checked

- Every theme defines the colour names KlipperScreen's base stylesheet uses: `bg`, `text`, `text-inv`, `lines`,
  `active`, `echo`, `warning`, `error`, `color1` to `color4` and `switch-scale-bg`.
- Every value is a 6-digit hex colour.

## Not yet checked

These files have not been loaded in KlipperScreen itself. Check them on a real screen with the checklist in
`docs/helm-device-checklist.md` before relying on them.
