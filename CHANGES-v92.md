# v92 (5.38.0) — what changed

## New features
- **Shop** (tools → shop ◉): spend quest coins on streak freezes (150◉ ×1, 400◉ ×3, max 5 held), six full theme sets (synthwave, inkwell, arcade, glacier, forge, mono) and five button styles (pill, outline, bevel, glow, tab). Two-step confirm to buy; live preview; unowned themes fall back to default.
- **Streak freezes**: if you miss a day and had a streak of 3+, one freeze is spent automatically the next morning to keep the streak.
- **Reminders** (tools → reminders ⏰): any text, any time, one-off / daily / chosen weekdays / monthly, snooze, enable switch, quick add ("gym every mon wed 6pm"). Delivered three ways: in-app alert, web push via the worker (`POST /reminders`, cron every minute), Android native alarms (`scheduleReminders` in the bridge).
- **Weekly review** (tools → weekly review ▦): 7-day bars and totals from existing marks.
- **Natural-language quick add**: "call mum tomorrow 6pm" sets a due date/time and shows a due chip.

## Code structure
- `app.jsx` (was ~25k lines) is now a small entry; code lives in `src/*.jsx` modules (core, themes, daily, tools, todoApp, shell, …), CSS in `src/styles/`, pure testable logic in `src/lib/*.mjs`.
- `scripts/build.mjs`, `scripts/run-tests.mjs`, `scripts/read-source.mjs` (tests read the split source in original order).

## Safety / hardening
- Data schema versioning + migrations with a safety copy; crash screen can save a data copy and undo the last upgrade.
- AI keys are no longer in cloud backups unless you tick the opt-in box.
- CSP meta tag; Android `allowBackup=false`, duplicate permission removed.
- Worker: CORS allow-list (`ALLOWED_ORIGINS`), body-size caps, per-IP rate limit.

## Design
- Button variants, surface finishes (scanlines/grain/pixel), focus-visible rings, reduced-motion support.

## Tests
- 33 node test files / 897 checks pass (`SKIP_TESTS=native.test.mjs npm test`), plus new `v92.spec.mjs` Playwright suite (11 checks pass).

## Conditions you must know about
1. **mediabunny was not installed**, so `bundle.js` was built with a stub: captions *video export is disabled* in the shipped bundle. Run `npm install && npm run build` before deploying to restore it (real bundle is ~1.15MB).
2. `native.test.mjs` needs `@capacitor/core` and was skipped.
3. The Android bridge code (`scheduleReminders`) was syntax-checked only; the APK was **not** rebuilt (`tasksh.apk` is still 5.37.0). Monthly native alarms clamp to day ≤28.
4. App lock (PIN/biometric) was skipped as requested.
5. Worker device-key auth was not added (CORS/size/rate-limit only).
6. `version.json` bundle fields updated to this bundle; APK fields unchanged.
