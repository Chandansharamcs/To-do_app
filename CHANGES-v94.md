# v94 (5.40.0) — what changed (on top of v93, see CHANGES-v93.md and CHANGES-v92.md)

## Native Android reminder alarms
- `src/lib/reminderJobs.mjs` (pure, tested) turns reminders into alarm jobs:
  - weekday reminders = one repeating alarm per day (never expires);
  - one-off and monthly = exact one-shot alarms computed in IST (monthly: next 6 months, 31 = last day), so the old day-28 clamp is gone and phone timezone no longer matters;
  - snooze is its own alarm; ids are collision-free (16-id block per reminder).
- Bridge: dedicated high-importance "Reminders" channel, **Snooze 10 min / Done** buttons on the notification (work with the app closed), batch-then-individual scheduling so one bad entry cannot drop the rest, `reminderStatus()` and `fixReminderAccess()` (notification permission + exact-alarm switch).
- Reminders tool shows "android alarms on · N armed" or a one-tap "fix" (Android app only).

## The nine ideas
1. **Linked tools:** ⏰ button on a task with a due date creates a reminder at its due time.
2. **Today brief ("needs you"):** overdue / due today / next 3 days (tick off from here), streaks at risk with hours left and whether a freeze will cover it, next reminder.
3. **Expenses:** monthly budgets (overall + per category) with progress bars and "on pace to go over" warnings. (Recurring bills, CSV export, year view already existed.) Fixed along the way: budgets are now actually persisted.
4. **Focus stats:** finished pomodoro blocks are logged (`tasksh.focus.v1`); weekly review shows focus minutes per day.
5. **Weekly review ritual:** up to 3 goals per week with tick-off, "save this week" snapshot, past-weeks history, one-tap "remind me Sundays 7pm".
6. **Shop depth:** coin history tab (earned/spent, last 7 days, last 40 changes); every wallet change is logged.
7. **Share card:** 1080x1350 image of your week in your theme colours (system share sheet, or PNG download).
8. **Import:** tools → import: Todoist CSV, Google Tasks Takeout JSON, any CSV with a title column, or plain lines (dates read, duplicates skipped, max 500).
9. **Housekeeping:** CI now builds and enforces a bundle-size budget (`scripts/size-budget.mjs`); 13 new test files/specs; update log entry; fixed a time-format bug (`istParts` fields are `h`/`m`).

## Tests
- 43 node test files / 946 checks pass (`SKIP_TESTS=native.test.mjs npm test`); browser suites `v92.spec.mjs` 11/11 and `v94.spec.mjs` 6/6.

## Conditions you must know about
1. **Android alarms are unverified on a device.** The scheduling maths is unit-tested and the bridge bundles, but the Capacitor plugin calls (`createChannel`, action buttons, exact-alarm settings) could not be run here. Build the APK in Android Studio and test one reminder first. `tasksh.apk` in the repo is still the old 5.37.0 build.
2. Repeating weekday alarms use the phone's local clock; one-off and monthly alarms are IST-exact.
3. `mediabunny` was not installed: `bundle.js` is built with a stub (captions video export disabled). Run `npm install && npm run build` before deploying (see AGENTS.md).
4. `native.test.mjs` needs `@capacitor/core` and was skipped.
5. App lock was skipped at your request. Quick add no longer sets "!high" priority (tasks use difficulty).
