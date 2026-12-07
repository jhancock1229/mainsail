# Helm on real touchscreens: checklist

Run this on each printer before calling the Helm narrow-screen and print layouts done. The browser tests use the
demo printer and emulated sizes; they cannot show touch feel, glare, or how a real board behaves under load.

Record the printer, screen size and browser in the table at the end.

## Setup

- [ ] Open Mainsail in the kiosk browser full screen, with Settings > UI-Settings > Interface set to **Helm**.
- [ ] Confirm the screen size and orientation (landscape for 5 in and 3.5 in).
- [ ] Note the browser and its version, and whether the page scrolls at all.
- [ ] Check the browser against the floor: Safari 15.4 / iOS 15.4 or newer, or one of the last 10 Chrome or last 5 Firefox
      versions (`browserslist` in `package.json`). Older kiosk browsers are untested; record any failure with the version.

## Layout

- [ ] The top bar, the bottom bar and the page title fit with no overlap.
- [ ] No page scrolls sideways. Pages with long content scroll inside their own column.
- [ ] Every section tab has a readable name.
- [ ] The emergency stop is visible and reachable in its corner on every page.

## Touch

- [ ] Every button responds to a tap on the first try, with no double-tap needed.
- [ ] Taps are reliable at the edges of the bottom bar and of the section tabs.
- [ ] A swipe on the content changes the column. A swipe on the tab row scrolls the tabs and does not change the
      column.
- [ ] Speed-mode buttons and toggles are easy to hit with a finger, not just a stylus.

## Print screen (5 in and 3.5 in)

- [ ] Start a print. The progress card, the preview and the speed modes appear.
- [ ] The model fills in from the bottom as layers print, and the line marks the current layer.
- [ ] Switching speed changes the mode shown, and the printer's speed factor (Klipper's `M220`) matches.
- [ ] Each toggle shows the real state of its device (light, part fan, chamber fan, when present). Tapping it
      changes the device, and only devices the printer really has are shown.
- [ ] Pause, then Resume, work from every tab that shows them. Cancel asks for confirmation while printing. While paused it asks only if "confirm on cancel" is on in UI-Settings, as the print page does.
- [ ] A finished print says "Print finished" and offers Print it again.
- [ ] A cancelled print says "Print cancelled", with no percentage.
- [ ] Pause and Cancel are visible without scrolling on the smallest screens (480x272, 480x320, 320x240).

## Rotation and resize

- [ ] Rotating a tablet switches between the narrow and wide layouts without a reload.
- [ ] Changing the window size on a kiosk does not leave the page in the wrong layout.

## Colour themes

- [ ] Set `theme:` in KlipperScreen.conf and confirm the colours are readable in the dark and light versions.
- [ ] Warning and error colours are distinct from the accent colour.

## Results

| Printer | Screen | Browser | Date | Pass / fail and notes |
| ------- | ------ | ------- | ---- | --------------------- |
|         |        |         |      |                       |
