# v96 (5.42.0) — alarms that take over, new widget (on top of v95)

## Full-screen alarm
- Reminders, routines when they start, and push messages that reach an open app now cover the whole screen with an animated gradient (pink/violet/blue for reminders, teal/blue for routines, orange/pink for messages), a clock, the title and the note.
- The ring is constant: a five-note tune that repeats every 1.2s, climbs for a few rounds then holds, until you answer. It plays even when UI sounds are off (it is an alarm). Vibration repeats too.
- Buttons: done / dismiss, snooze 5m 10m 1h, silence (keeps the screen, stops the sound), open reminders. Several alarms queue ("+N more").
- Reminders → alarm settings: full-screen on/off, constant sound on/off, routines on/off, vibrate, volume, auto-stop (1/3/10/30 min), and a "test it" button. Turning the full-screen off brings back the old small card.
- Reduced motion: gradient and bobbing stop; the ring still works.

## Widget (Android)
- Dark purple-blue gradient (teal when everything is done, slate when empty/unsynced), date header, routines done count, gradient progress bar.
- New quest row: "1/3 · <next quest>" with its own tick button (same queue the routine tick uses, so streaks and XP stay right).

## Limits (honest)
- The takeover happens while the app is open or in the background with the page alive. When the app is fully closed, Android still shows the normal alarm notification: a true lock-screen takeover needs a native full-screen-intent activity, not included.
- Widget Java/XML was syntax-checked and its ids/drawables cross-checked by test, but not built against the Android SDK here; the GitHub android workflow is the real compile.

## Release integration
- Retained the v95 version-consistency checks, shop fallback, compact layout fixes, BIOS version, and browser regression tests that the archive had reverted.
- Fixed queued alarms remaining silent after the previous alarm was silenced; each queued alarm gets a fresh ring cycle.
- Tests: 47 node files / 1007 checks; alarm browser suite 6; v95 9; v92 11; v94 6; cloud 8; gate 11; v73 13; v74 13. The legacy regress and tools suites have five failing assertions (three and two, respectively); these are not counted as passing suites.
