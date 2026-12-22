# Notifications, event rules and the error explainer

## Purpose

Tell people what the printer did (a print started, finished, failed, paused, Klipper stopped, filament ran out) in the
way they choose, and turn Klipper's raw error text into a plain explanation with buttons for the usual fix.

## Printer events

`TheEventNotifier.vue` (mounted once, renders nothing) watches a snapshot of the printer (`buildPrinterSnapshot`: Klipper
state, print state, and each enabled `filament_switch_sensor` or `filament_motion_sensor` with whether it sees filament)
and compares it with the previous one (`detectPrinterEvents` in `src/plugins/printerEvents.ts`).

| Event (`printerEventNames`) | Severity | Fires when                                                                         |
| --------------------------- | -------- | ---------------------------------------------------------------------------------- |
| `printStarted`              | info     | print state becomes `printing` and was not `printing` or `paused`                  |
| `printFinished`             | success  | print state becomes `complete`                                                     |
| `printFailed`               | error    | print state becomes `error`, or Klipper faults while a print was running or paused |
| `printPaused`               | warning  | `printing` becomes `paused`                                                        |
| `klipperError`              | error    | Klipper state becomes `error` or `shutdown`                                        |
| `filamentRunout`            | warning  | a sensor that saw filament stops seeing it while the print state was `printing`    |

Rules that keep it quiet and correct (all in `printerEvents.ts` unless noted):

- **Nothing fires on page load**: the first snapshot has no predecessor, so a print that has failed already or a Klipper
  that is shut down already is not announced (demo: "stays quiet on page load for ...").
- **No event for a cancelled print.** The state `cancelled` is not an event.
- **One notification per cause.** A pause caused by a runout and a failed print caused by a Klipper error are dropped as
  follow-ups when their cause fired in the last 30 s (`dropFollowUpEvents`, `FOLLOW_UP_WINDOW_MS`).
- `printPaused` and `printFailed` wait 1.5 s (`SETTLE_DELAY_MS` in `TheEventNotifier.vue`) and are cancelled if the state
  has changed by then (`isEventStillCurrent`, `partitionPendingEvents`): a pause that resumes at once is not told, and a
  pause, resume and pause again right away is told once (demo: "tells a pause once when ...").
- **Timelapse frames are not pauses**: while the timelapse macro `TIMELAPSE_TAKE_FRAME` has `is_paused`, a `paused` print is
  read as `printing`.
- A Klipper error waits up to 5 s for Klipper's message (`KLIPPER_MESSAGE_MAX_WAIT_MS`) so the toast can explain it.
- Only events that have at least one channel switched on are processed.

## Rules and channels

`alerts` (`src/plugins/notificationRules.ts`, default from `getDefaultAlertSettings`):

| Key                      | Meaning                                          | Default |
| ------------------------ | ------------------------------------------------ | ------- |
| `notifyEnabled`          | master switch; off sends nothing                 | `true`  |
| `explainErrors`          | show the plain explanation of errors (see below) | `true`  |
| `events.<event>.toast`   | a toast in the interface                         | `true`  |
| `events.<event>.sound`   | a short tone                                     | `false` |
| `events.<event>.browser` | a browser notification                           | `false` |

Channels (`resolveChannels`):

- **Sound** plays a pattern by severity with the Web Audio API (`notificationSound.ts`): info one 660 Hz note; success
  660 Hz then 880 Hz; warning two 587 Hz notes; error three falling notes (523, 392, 311 Hz). A browser can refuse to
  play sound before the page was used; the helper returns `false` then (**unverified** what the user sees).
- **Browser notification** needs the Notification API, a secure context (HTTPS or localhost) and permission
  (`getBrowserNotificationStatus`: `granted`, `default`, `denied`, `unsupported`, `insecure`). When it is selected but not
  available, the event is shown as a **toast instead** and the settings say why (demo: "falls back to a toast and says why
  when browser notifications are blocked").
- The settings tab (`notifications`, `SettingsNotificationsTab.vue`) has a test button per event that uses that event's
  rules. The rules are part of the backup and restore in the general settings (demo: "offers the notification rules for
  backup in the general settings").
- A toast for an error opens the dashboard when clicked; a test notification does not.

## Error explainer

`explainError(message, { klipperState })` in `src/plugins/errorExplainer.ts` matches the raw message against a table of
patterns (`errorIds`: `timerTooClose`, `lostCommunication`, `mcuUnableToConnect`, `thermistorOutOfRange`,
`heaterNotHeating`, `extrudeBelowMinTemp`, `moveOutOfRange`, `mustHomeFirst`, `filamentRunout`, `emergencyStop`,
`configError`, `unknown`, `filamentMissing`). Each has a title and a list of suggested actions from `firmwareRestart`,
`restart`, `klipperLog`, `home`, `reheat`, `openConfig`.

- Filtering by state: restart actions are offered only while Klipper is in `error` or `shutdown`; `home` and `reheat` only
  while it is `ready`.
- Placeholder messages (`Shutdown...`, `Disconnected...`) and empty text are not explained.
- An unknown message is shown as it is (`known: false`, its first line as the summary) with Firmware restart and the
  Klipper log; **the original message is one click away** for known ones (demo: "explains the Klipper error ... and keeps the
  original message one click away").
- `reheat` takes the target from the file: the first-layer bed temperature for `heater_bed` and the first-layer extruder
  temperature for `extruder*`, only if it is above 0 and at most 500 (`resolveReheatTarget`).
- `filamentMissing` (`explainMissingFilament`) is raised for a paused print where a sensor sees no filament.
- `explainErrors` off shows the raw messages as before (demo: "shows the raw messages as before when the explanations are
  switched off").
- Where it is shown: `src/components/ui/ErrorExplainer.vue` in the status panel and Klipper state panel (classic), and in
  the Home error block and the Fix page of the new shell. The `openConfig` action goes through the operator guard when touch
  mode blocks config editing ([kiosk-touch-mode.md](kiosk-touch-mode.md); demo "does not open the config from the error
  explanation when config editing is blocked").

## Code

`src/plugins/printerEvents.ts`, `notificationRules.ts`, `notificationSound.ts`, `errorExplainer.ts`;
`src/components/TheEventNotifier.vue`, `src/components/mixins/eventNotifications.ts`, `src/components/ui/ErrorExplainer.vue`,
`src/components/settings/SettingsNotificationsTab.vue`; the `alerts` default in `src/store/gui/index.ts`. The in-app list of
notifications (announcements, Klipper warnings, the browser warning) is a different feature: `src/store/gui/notifications/`
and `src/components/notifications/`.

## Tests

`tests/plugins/printerEvents.spec.ts` (41 `it`), `errorExplainer.spec.ts` (26), `notificationRules.spec.ts` (16),
`notificationSound.spec.ts` (4); `cypress/demo/notifications.cy.ts` (25 `it`: explaining each Klipper error, actions, the
rule matrix, quiet on load, a runout told once, a pause told once, test buttons, blocked browser notifications, rules kept
after a reload). The simulated errors and runout come from `demo/demo.sh fail|error|runout`
([demo-and-tests.md](demo-and-tests.md)).

## Known limits

- The rule table is the six events times three channels (`events` in `alerts`); nothing else can be keyed.
- The notifier is a component of the running page. No code for push notifications or a background worker was found, so
  sound and browser notifications are expected to need an open Mainsail tab (**unverified** in a browser).
- The explainer only knows the patterns in the table; other messages are shown raw.
