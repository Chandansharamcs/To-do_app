```
    █████╗  ██████╗ ███████╗███╗   ██╗████████╗███████╗
   ██╔══██╗██╔════╝ ██╔════╝████╗  ██║╚══██╔══╝██╔════╝
   ███████║██║  ███╗█████╗  ██╔██╗ ██║   ██║   ███████╗
   ██╔══██║██║   ██║██╔══╝  ██║╚██╗██║   ██║   ╚════██║
   ██║  ██║╚██████╔╝███████╗██║ ╚████║   ██║   ███████║
   ╚═╝  ╚═╝ ╚═════╝ ╚══════╝╚═╝  ╚═══╝   ╚═╝   ╚══════╝

   ╭──────────────────────────────────────────────────────╮
   │  operating manual for AI agents & contributors       │
   │  read this before touching a single line             │
   ╰──────────────────────────────────────────────────────╯
```

> **Scope:** this file governs the whole repo. If you are an AI coding agent
> (Claude Code, Cursor, Copilot Workspace, Codex, Aider, opencode, …) working
> on `tasks.sh`, treat everything below as binding. Human contributors should
> read it too — it's just the project's conventions, written down.

---


## The dependency rule, as amended in v40

The rule was "no new runtime dependencies". It is now **one** runtime
dependency: `mediabunny`, MPL-2.0, zero transitive deps, for MP4
demuxing/muxing in the captions tool.

It was broken deliberately and the reasoning should survive: WebCodecs gives
you the hardware encoder but no container, hand-writing an MP4 muxer is
~1,500 lines of byte offsets whose failure mode is a file that plays on your
phone and fails on Instagram, and ffmpeg.wasm is ~30 MB against a 450 KB app.

If you are about to add a second one, the bar is the same: no transitive
deps, a permissive licence, and a hand-rolled alternative measured in
weeks rather than hours. **Import surgically** — `ALL_FORMATS` and
`Conversion` alone cost 560 KB of bundle, measured.

## Budgets worth knowing before you add something

- **The tab bar holds exactly seven tabs at 360px.** `.tabs` is
  `overflow-x: auto`, so an eighth doesn't look broken — it just scrolls the
  last one out of sight, which is how v39 shipped a brand-new TOOLS tab that
  was invisible until measured. `tools.spec.mjs` asserts zero overflow at
  360px. If you need an eighth, something has to merge or the labels have to
  shrink; don't just push it on the end.
- **Module-level `const` arrays that reference storage keys must sit below
  those keys in `app.jsx`.** `SENSITIVE_KEYS` is evaluated at load; placing
  the v38 cloud block above `STORAGE_KEY_AI_KEYS` crashed the whole app in
  the temporal dead zone.

- **The badge table in `RNG_BADGE_ROWS` is a test oracle, not decoration.**
  Every row carries the exact number of the 1,000,001 possible rolls that
  earn it. `rngdle.test.mjs` re-derives all 233 from the rules under
  `RNG_FULL=1` (~100s) and fingerprints a 3,000-roll sample on every run. If
  you change a badge rule and the fingerprint moves, you changed behaviour —
  decide whether you meant to before pinning the new number.

## Build condition (v92): mediabunny stub

The shipped `bundle.js` was built **without** the `mediabunny` package (it was not installed and there was no network), so `scripts/build.mjs` aliased it to `scripts/mediabunny-stub.mjs` and captions video export throws "video export unavailable". Before deploying: `npm install && npm run build` (the build only warns when the stub is used). `native.test.mjs` needs `@capacitor/core`; skip with `SKIP_TESTS=native.test.mjs`. Worker option: set `ALLOWED_ORIGINS` (comma list) to restrict CORS.

## Layout (v92)

`app.jsx` = entry only. `src/*.jsx` = modules (eval order pinned by the bare imports in app.jsx; do not reorder). `src/lib/*.mjs` = pure logic with node tests (reminders, shop, streak, schema, nlparse, review). `src/styles/*.css` = styles. Theme decisions: only through `src/lib/themeEngine.mjs` (add a theme -> `themeengine.test.mjs` checks contrast). New pure logic (v94): `reminderJobs` (Android alarm jobs), `brief`, `budget`, `focus`, `goals`, `coinlog`, `importers`, `shareCard` — all in `src/lib/` with node tests. Alarm (v96): anything calls `fireAlarm()` (src/alarm.jsx); `AlarmTakeover` rings via `startRing` (sound.jsx) until answered; config `tasksh.alarm.v1`, pure logic in `src/lib/alarm.mjs`. Reminder engine falls back to the small card when takeover is off. Skins (v95): data and rules in `src/lib/skins.mjs`, drawn by `src/styles/skins.css` from `<html data-card/nav/head/scene/boot>`; scenes and boot screens in `src/skins.jsx`. Shop theme ids must never equal a level-theme id (skins.test.mjs checks). Chart colours come from `--chart-*`/`--heat-*`, never hard-coded; chart maths in `src/lib/chartmath.mjs`. Tests that slice source use `scripts/read-source.mjs`.

## 0 · Sixty-second orientation

```
  what      terminal-styled PWA: tasks · routines · habit vault · XP quests
  stack     React 18 + plain JSX · esbuild → one IIFE bundle · no TS, no router
  state     localStorage only. 10 keys. no database, no auth, no accounts
  backend   none, except an optional Cloudflare Worker for push (worker/)
  deploy    GitHub Pages, static, off main
  timezone  everything is IST (UTC+5:30), hardcoded, no DST
  size      app.jsx is ~5,300 lines in ONE file. this is intentional.
```

**Read order for a cold start:** this file → `DESIGN.md` → `HANDOFF.md`.
That's usually enough context to work without re-reading `app.jsx` end to end.

---

## 1 · The rules

**`R1` · Never hand-edit `bundle.js`.**
It is build output. Edit `app.jsx`, then rebuild. The *only* historical
exception was a `sed` URL swap applied to both files at once — and that
approach caused a real bug when the two drifted. Don't repeat it.

**`R2` · Bump the service worker cache tag on every user-facing change.**
`const CACHE = "tasksh-vN"` in `sw.js`. This number is also the project's
version — the changelog, the archive filenames and the handoff all key off it.
Forgetting the bump means returning users silently keep the old app forever.

**`R3` · Never reintroduce a runtime CDN for React.**
An earlier version loaded React + Babel from a CDN and broke in production
with `ReactDOM is not defined` whenever the request failed. Everything is
bundled locally now. New dependencies get bundled too — no `<script src="cdn…">`.

**`R4` · Phones are the baseline. Desktop is additive.**
Base CSS = phone. Desktop lives behind `min-width: 900px` / `1240px`. Any
change that alters the ≤640px rendering is a regression unless explicitly
requested. Verify at 390×844 before claiming a layout change is done.

**`R5` · Respect the two layout buckets.**
List content → `.task-list:not(.vault-scroll)` (caps at 840px, centers).
Card content → `.vault-scroll` (multi-column grid). Never add a new one-off
`max-width`. See [DESIGN.md §5](DESIGN.md#5--layout--breakpoints).

**`R6` · `.task-list` must stay a direct flex child of `.panel`.**
Wrapping it deeper breaks scrolling app-wide, silently. This has shipped as a
bug twice. If someone reports "can't scroll," check the flex chain first.

**`R7` · Colors come from `colorForId()`, never picked by hand.**
A given entity must render the same color in every surface it appears in.

**`R8` · All times are IST. All date keys are `YYYY-MM-DD` IST strings.**
Use the existing helpers (`getISTParts`, `getISTDateString`, `timeToMinutes`,
`minutesToLabel`). Never `new Date()` arithmetic in local time — the app is
used from India but may be tested from anywhere, and history keys must match
across app and worker.

**`R9` · XP is derived, never stored.**
`computeTotalXP` / `computeAreaXP` recompute from habit histories and reward
claims on every render. There is deliberately no `currentXP` field. Do not
add one "for performance" — it's the thing that can't desync.

**`R10` · The AI model is untrusted input. Always.**
Anything it returns goes through `sanitiseActions()` in the worker before it
reaches the client, and through the diff preview before it reaches
`localStorage`. Never add a path that applies model output directly, and never
loosen the id checks — they're what stop it mutating records that don't exist.
When adding a new action type: add it to the system prompt, add a validator
branch, add a `describeAIAction` case, and add an `applyAIActions` case. All
four, or it silently no-ops.

**`R11` · Core colours come from CSS variables, never hex literals.**
Anything in the `<style>` block uses `var(--accent)`, `var(--panel)`,
`var(--text)` and friends. A hardcoded hex will look correct on the default
theme and wrong on the other five. `CATEGORY_PALETTE` and `AREAS` are the
exception — those are data.

**`R12` · The AI key never leaves the device except to Google.**
It lives in `tasksh.aikey.v1`. Do not add it to the export payload, do not
sync it to KV, do not log it. If you add a new "backup everything" feature,
explicitly exclude it — backups get shared between devices and people.

**`R13` · Edits must preserve history.**
`applyAIActions` spreads over the existing object (`{...r, ...changes}`) rather
than rebuilding it. Streak `history`, `claimed` and `icon` fields must survive
any edit. There's a regression test for this; keep it passing.

**`R14` · No new libraries. No CSS framework.**
Editing happens inline, in place, on the row or card itself. The app has zero
runtime dependencies beyond React. Keep it that way unless there's a real
reason and the user agrees.

---

## 2 · Known traps

These have each cost real debugging time. Check them *before* going deep.

### Two screens, one rule, one of them wrong (v51)

`claimReward` existed twice: QuestView checked the balance and spent the
coins, TodayView did neither, so the same reward cost 100 coins on one tab
and nothing on the other. The same shape produced the v45 double-pay risk on
quests. **If two screens can perform the same economic action, the action
lives in one function passed down from the root** -- not copied. A test that
performs it from both places and compares the cost is cheap, and would have
caught both.

### Three currencies, and the screens disagree about which is which (v51)

XP is habits-only and drives levels and the pet. Coins come from quests,
pomodoro, achievements and level-ups, and buy rewards. EP is rngdle's and is
sealed off from both. The Today tab filtered rewards by coins while
displaying XP beside them, which is how "completing a quest does nothing"
gets reported about an economy that is working correctly. When you touch a
balance, check what every screen showing a total actually reads from.

### A mutation that does not apply is not a passing test (v47)

Mutation testing is only evidence if the mutation landed. Two "green"
mutations in v47 turned out to be: one where the assertion threshold was too
loose to notice the bug, and one where the search string had the wrong
indentation so the file was never changed. **Check that the edit actually
happened** — diff it, or make the mutation fail loudly if the string is
absent — before concluding a test is weak, and before concluding it is
strong.

### Anything that makes a continuous sound must stop on visibilitychange (v47)

The ambient bed is an audio graph that runs forever by design. Left running
behind a locked screen it is battery drain that no user will ever attribute
to this app. `useAmbient` stops it on `visibilitychange` and on unmount, and
the mute button takes it down too. Any future looping audio owes the same
three things.

### The worker has a 1,000-write-a-day KV budget (v46)

Cloudflare's free KV tier allows 1,000 `put()`s a day **across the whole
worker**, and the quota is per account, not per route. Anything that writes
on a timer, on every boot, or on every state change will eventually spend it
and take `/sync`, `/backup` and `/timer` down together with a
`500 KV put() limit exceeded`. Before adding a KV write, work out its
worst-case daily count. The schedule sync shipped without that arithmetic in
v30 and cost one write per app open for sixteen versions.

### An async test in a sync harness always passes (v46)

Several suites here use `const test = (name, fn) => { try { fn(); passed++ } ... }`.
Hand that an `async` function and it increments the counter immediately,
the assertions run later, and the rejection disappears as an unhandled
promise. Six tests in `notify.test.mjs` reported green against code that had
not executed. If you add an async test, check the harness awaits it — and if
you are writing a new harness, collect the promises and await them before
printing the total.

### Tests must not depend on the live worker (v46)

`gate.spec.mjs`, `regress.spec.mjs` and `cloud.spec.mjs` all assert "no
console errors". The app calls the real notify worker on boot, so the day
that worker 500s, those suites go red for reasons unrelated to the change in
front of you — and the one test whose job is noticing console errors becomes
the one you learn to ignore. All of them stub
`**/tasksh-notify.techcraftor.workers.dev/**` now. Keep it that way.

### Radar tap targets must be wedges, not circles on the dots (v45)

A dot's radius is proportional to its value, so on a new save all ten tag
axes collapse into a ~26px huddle at the centre. Round hit areas drawn on
the dots overlap there, and tapping *Mind* opened *Creative* — reproducibly.
Tap targets are angular wedges from the centre past the labels: a wedge owns
a direction rather than a point. **Any future "tap the data point" feature on
a value-scaled chart has the same problem.** `regress.spec.mjs` taps every
axis and asserts the popup that opens is the one tapped.

### A floor applied to one scorer is not a floor (v44 → v45 → v53)

v44 floored `computeAreaXP` (the 4 broad areas) and shipped "no negative
stats". The radar **defaults to tag mode**, which is scored by
`computeSubXPIn`, and that had no floor — so the exact axis in the user's
screenshot was still negative after the fix. When two functions compute the
same kind of thing, a rule applied to one of them is a rule applied to
neither. Both are floored now, both are tested.

**v53 postscript, the inverse mistake.** When a second source started feeding
the same axis (daily tasks alongside quests), the obvious shape was
`computeTagXP(...) + computeDailyTagXP(...)` — floor on each, then add. That
is wrong in the other direction: a tag at −40 from slipped quests plus a
+100 daily task would read **100 instead of 60**, silently forgiving the
penalty. `tagAxisRaw` adds first and `tagAxisXP` floors once, and a mutation
test puts the floor back on the halves to prove the test notices. **A floor
belongs on the number you display, not on each term that builds it.**

### A chart rule must never leak into the level (v52 → v53)

Full credit — an item wearing two tags gives its whole value to *both* axes —
is a **presentation** rule. The level reads a different function that counts
each item exactly once. If the two were ever merged, adding a second tag to a
quest would literally double your XP, levelling would be fiction, and nobody
would spot it from the UI because both numbers would move "plausibly".
There is a mutation for this (`computeDailyTotalXP` × tag count) and it must
stay killed. The same split applies to any future per-tag multiplier.

### Three currencies, and which screen may touch which (v41 → v53)

XP = progression (level, pet). Coins ◉ = the spendable balance. EP = rngdle's
own, sealed off. Every economy bug in this project has been a screen that
thought it was holding a different one of those three: Today pricing rewards
in XP (v41), Today claiming a reward for free (v51), the quest board showing
no balance at all (v51). v53 adds the first legitimate bridge — a daily task
pays coins *and* credits XP — and it is deliberately one function,
`completeQuest`, because two buttons wired to two copies of a rule is how a
quest gets paid for twice.

### `addInitScript` re-runs on every navigation (v45)

`tools.spec.mjs`'s `phone(seed)` seeds localStorage with `addInitScript`.
That fires on **reload** too, so a test that writes localStorage mid-run and
then reloads silently gets its change overwritten by the original seed. Use
two contexts instead of a reload.

### ✓ The build script layout mismatch (fixed in v29)

`package.json` used to say `esbuild src/app.jsx …` while the repo is **flat**
— `app.jsx` lives at the root, there is no `src/`. A clean clone could not
build. The scripts now point at `app.jsx`.

Kept here because the *lesson* outlives the bug: it survived twelve releases
because nobody ran `npm run build` — everyone invoked esbuild by hand with the
right path. **A command nobody runs is a command that is broken.** If you
touch build config, run it the way a stranger would.

Never reconcile a path mismatch by duplicating the file into `src/`; that is
how the two copies drifted apart once already.

### ✓ 410 is not a transport error (fixed in v30)

GitHub Models retired on 2026-07-30 and answered everything with `410 Gone`.
`withKeyPool` rotates on 429 and 401/403 and returns on anything else, so a
single retired provider **halted the whole pool** — seven working keys never
tried. `callOpenAICompatible`'s model fallback missed it too: `modelGone` only
matched 404.

Both now match 404 **and** 410. The general rule: a status that means
*permanently gone* must be handled as a dead endpoint, never as a transport
error. When adding a provider, ask what it returns after it dies.

### ✓ Don't clamp a value you are about to visualise (fixed in v30)

The life-areas radar ran every axis through `Math.max(0, …)`, so a net **−280**
area rendered identically to one never touched. Clamping is right for a wallet
(never show a negative balance) and wrong for a diagnostic (the deficit *is*
the finding). Negative axes now plot inside a dashed zero ring.

Related: never let a chart self-normalise to its own maximum unless you mean
"relative shape only". The radar's biggest axis always touched the rim, so
logging more of your strongest habit visually shrank everything else — growth
read as regression.

### ⚠ First-run celebrations need a first-run guard — all of them

v29 fixed the LEVEL UP overlay congratulating a brand-new user. v30 fixed the
**pet evolution** overlay doing exactly the same thing, missed because only the
level path was audited. Both come from the same shape: a "last seen" field
defaults to a value below what the starter data or a restored backup implies,
so the first render looks like a transition.

Both were found the same way — a full-screen backdrop intercepting automated
clicks. **If you add any "you reached X" moment, record the starting value
silently on first run**, and check it against a *restored backup*, not just the
seed profile. The seed often doesn't trigger it; a real user's import does.

Note also: you cannot detect first-run by re-reading `localStorage` inside an
effect, because the persist effect has already written by then. Capture it in a
ref at init.

### ⚠ Don't "fix" the timeline by making it fit the screen

Compressing 24h into a phone's width is what made it unreadable in the first
place (13/14 blocks at 3-20px, one label total). It scrolls horizontally by
design, with a floor of 82px/hour. If it looks too wide, that's correct.

### ⚠ `overflow: hidden` on `.timeline-track`

Anything positioned with a negative offset inside it is invisible. The hour
labels were clipped this way on every device, for weeks, silently. They now
live in a separate `.timeline-hours` row. Don't move them back.

### ⚠ Don't read a flag assigned inside a setState updater

This shipped as a real bug and was invisible for versions:

```js
let willBeDone = false;
setX(prev => prev.map(o => { willBeDone = !o.done; ... }));
if (willBeDone) ...   // ← may still be false; updater may not have run
```

Derive it from current state *before* dispatching. Fixed in six places in
v23; don't reintroduce the pattern.

### ⚠ Never animate opacity on many small elements

34 star spans each animating `opacity` cost ~24fps on a large panel — one
repaint per element per frame. Animate the *container* once and vary the
children statically. Same for any particle field.

Also: `scale:` is a separate property from `transform:`. A layer promoted with
`will-change: transform` rasterises at its scaled size, so `scale: 3` throws
away the downscale saving. Write `transform: scale(3)`.

And never animate a `::after` on a full-surface layer — pseudo-elements can't
be promoted, so it repaints the parent every frame.

### ⚠ Never render the ambient stack twice

v25 briefly rendered it both fixed-behind and scoped-inside the panel. The
panel covers most of a laptop viewport, so the outer copy cost ~17fps to
composite pixels nobody could see. One stack, inside the panel.

Large animated gradient surfaces are fill-rate bound: paint them at 1/3 scale
and `scale: 3` them up. Avoid `mix-blend-mode` and per-element
`contain: strict` on full-surface layers.

### ⚠ The pet must never be silent

`petGreeting`/`petReaction` are local by design. If you add pet dialogue,
add it locally first and only reach for the AI for genuinely open-ended
input. A companion that stops talking when the wifi drops isn't a companion.

### ⚠ Never hardcode a Gemini model ID

Google retires model IDs on a rolling schedule — `gemini-2.0-flash` died in
June 2026, `gemini-2.5-flash-lite` shortly after, `gemini-2.5-flash` is slated
for October. A hardcoded ID *will* 404, it's only a question of when. The
worker resolves the model from `ListModels` at runtime and caches it for a
day. If you need to change preference order, edit `MODEL_PREFERENCES` — don't
reintroduce a constant.

To see what a key can actually call: `GET /ai-models?key=YOUR_KEY`.

### ⚠ Gemini "thinking" is on by default and costs seconds

2.5+ models reason internally before answering. For structured extraction
that's wasted latency. `thinkingConfigFor()` disables it, but the parameter is
generation-specific — 2.5 uses `thinkingBudget: 0`, 3.x uses
`thinkingLevel: "minimal"`, and sending both returns a 400. If you add a model
family to `MODEL_PREFERENCES`, check which knob it takes.

### ⚠ Verify keys with ListModels, never a real prompt

`ListModels` is free metadata. A test generation costs a request from a
~250-1000/day allowance, which a few typo retries can meaningfully dent.

### ⚠ Stale service worker during testing

Cache-first means your change may simply not be running. To force a phone to
take a new build: **export data first**, then remove from home screen →
Chrome → Site settings → Clear data → revisit → reinstall → re-import.
Clearing site data wipes all ten `localStorage` keys.

### ⚠ Push "not working" is usually not the worker

Debug in this order, and get evidence at each step rather than guessing:

```
  1. is the live bundle even correct?
     curl -s <pages-url>/bundle.js | grep -o "tasksh-notify[^\"]*"

  2. did a subscription ever arrive?
     cd worker && npx wrangler kv key list --binding=TASKSH_KV
     (empty [] means the phone never successfully subscribed)

  3. what does the worker actually see each minute?
     npx wrangler tail          # look for "SENT push for ..."

  4. if you see SENT with no error, the worker's job is DONE.
     the problem is now Android: battery optimization, Doze, or
     Samsung's "sleeping apps" list. Not a code problem.
```

**A generic Chrome banner saying "tap to copy the URL for this app"** is not a
random notification — it is Chrome's mandatory anti-abuse fallback shown when
a push fires but `showNotification()` fails to complete. It means the push
arrived and your handler broke. Check icon URL resolution first.

### ⚠ Testing a routine notification has a sequencing trap

The worker fires only during the exact minute a routine starts. Subscribe
*first*, then set a routine 2–3 minutes out. Subscribing after the minute has
passed produces a silent, confusing non-result.

---

## 3 · Code conventions

### File organisation inside `app.jsx`

The single file is ordered, and new code should slot into the right section
rather than being appended to the end:

```
   1 ──── id + IST date/time helpers, streak math
 140 ──── sound (WebAudio tones, toggle persistence)
 220 ──── generic viz: AnimatedNumber, RadarChart, RadialProgress,
          DonutChart, CalendarHeatmap
 485 ──── routines: packTimelineLanes, DayTimeline, useISTClock,
          useRoutineStatus, WeekDots, RoutineRow, WeekChart, RoutinesView
1127 ──── vault: MonthGrid, VaultHabitCard, ProjectTaskRow, ProjectCard,
          VaultProjectsSection, VaultView
1649 ──── quest: AREAS, CATEGORY_PALETTE, colorForId, LEVEL_TITLES,
          XP math, LifeAreaCard, Good/BadHabitCard, RewardCard, QuestView
2264 ──── tasks: useNow, timeAgo, Checkbox, TaskRow
2347 ──── storage keys, VAPID, push subscribe/sync plumbing
2477 ──── TodayView
2636 ──── TodoApp (root) + the entire <style> block
```

### Naming

```
  components        PascalCase          RoutineRow, DayTimeline
  hooks             useCamelCase        useISTClock, useRoutineStatus
  helpers           camelCase           minutesToLabel, colorForId
  constants         SCREAMING_SNAKE     CATEGORY_PALETTE, STORAGE_KEY_TASKS
  storage keys      tasksh.<thing>.v1   tasksh.routines.v1
  css classes       kebab-case, BEM-ish routine-row, timeline-hours,
                                        vault-habit-card
```

### State & persistence

- All persisted state is loaded with `loadStored(key, fallback)` and written
  back in a `useEffect`. Follow that pattern for anything new.
- A new persisted field means a new `tasksh.*.v1` key **or** an additive
  field on an existing object. Always tolerate its absence — users have
  existing data and there are no migrations.
- Optional chaining on history arrays (`h.history?.length || 0`) is not
  defensive noise; older records genuinely lack fields.

### Comments

Explain **why**, especially where something looks wrong but isn't. The
existing codebase does this well — e.g. the note explaining why the XP curve
change can't retroactively demote anyone. Match that standard.

---

## 4 · Workflow

### The release ritual

**Use `./release.sh <version>`.** It performs every step below plus the
verification each one needs. Manual releases have failed silently more than
once; the script's job is to refuse rather than to be convenient. Run it with
`--dry-run` first if unsure, `--worker` to also deploy Cloudflare.

The steps it automates:

```
  ┌─────────────────────────────────────────────────────────┐
  │  1.  edit app.jsx  (never bundle.js)                    │
  │  2.  npm run build                                      │
  │  3.  bump  CACHE = "tasksh-vN"  in sw.js                │
  │  4.  add a CHANGELOG.md entry — what broke, why,        │
  │      how it was verified                                │
  │  5.  update HANDOFF.md if architecture/features changed │
  │  6.  git add -A                                         │
  │      git commit -m "Release vNN: <summary>"             │
  │      git push origin main                               │
  │  7.  worker changed?  cd worker && npx wrangler deploy  │
  │      (separate target — Pages deploys do NOT touch it)  │
  └─────────────────────────────────────────────────────────┘
```

### Maintainer's archive convention

The project owner keeps a permanent versioned archive at
`~/Downloads/claude/files` (`app-v14.jsx`, `sw-v15.js`, …) which is **never
overwritten**. The repo always uses stable names (`app.jsx`, `sw.js`).
Versioned filenames must never be committed.

If you are producing files for the owner to download, name them with the
version suffix. If you are committing directly, use the stable names.

### Commit messages

```
  Release v15: <what shipped>
  Fix <specific thing>, bump cache to v15
  Add <feature> to <surface>
```

Present tense, specific. Reference the version when the cache tag moved.

---

## 5 · Verification expectations

There is **no checked-in test suite**. `npm test` points at `tests/run.js`,
which does not exist. Historically, verification was ad-hoc Playwright
scripts (headless Chromium) that were never committed.

Until that changes, you are expected to verify by **evidence, not assertion**:

| Change type | Minimum verification |
|---|---|
| Layout | Screenshot at 390×844 **and** 1366×800. Confirm phone is unchanged |
| Timeline | Programmatic overlap check on a dense (20+ routine) dataset |
| Scrolling | Measure the scroll region's height and that `scrollTop` actually moves |
| Streaks / XP | Assert against hand-computed values across date boundaries |
| Offline | Block all network, confirm the app still boots |
| Worker | `wrangler tail` output showing the actual code path taken |

If you genuinely cannot verify something — no device, no visual rendering, no
account — **say so explicitly and say what you substituted.** Silently
claiming something is tested when it isn't is the worst possible outcome here;
this project has already burned days on a bug that "looked fine."

---

## 6 · Working with the owner

Practical notes, learned the hard way:

- **Give exact, copy-pasteable commands**, and explain what each one does.
  Don't assume familiarity with `sed`, `mv`, or git internals.
- **Verify before committing.** Several sessions were lost to a `sed` that
  silently matched nothing. Always `grep` after a substitution and check
  `git status` shows the file as modified before committing.
- **Quote paths with special characters** — the archive path has contained
  folders like `v14(noti)`; unquoted parentheses break bash.
- **Warn about data loss before it happens.** Anything involving "clear site
  data" must be preceded by "export your data first."
- **Ask for evidence rather than proposing five theories.** When something
  doesn't work, request the one output that discriminates between causes.
- **Flag scope jumps honestly.** Home-screen widgets, for example, are
  impossible for a PWA on any platform and require Capacitor + Kotlin. Say
  that plainly instead of half-attempting it.

---

## 7 · Open work

### Outstanding bugs / debt

```
  [!] worker/src/index.js sends push at DEFAULT priority.
      Android Doze batches these — notifications arrive late.
      Fix: sendNotification(sub, payload, { urgency: "high", TTL: 300 })
      Worker-side only: no rebuild, no cache bump, no reinstall.

  [x] package.json build script pointed at src/app.jsx; repo is flat.
      Fixed in v29 -- `npm run build` now works from a clean clone.

  [ ] HANDOFF.md drifts behind reality if not updated per release.

  [x] package.json referenced a tests/run.js that never existed.
      `npm test` now runs the three unit suites (70 tests, no browser);
      `npm run test:browser` drives the real UI via playwright.

  [?] Unconfirmed iOS Safari scroll bug in Routines. Axis-lock fix is in
      (RoutineRow, search axisRef) but was never reproducible — only
      Chromium available for testing. Tune the 6px threshold first.
```

### Wanted features, roughly by value/effort

```
  high value, low effort
    · undo-on-delete toast (4s) — swipe-delete is permanent today
    · keyboard shortcuts: Ctrl+K to focus add-input, 1-5 for tabs
    · XP/streak sparkline over 4 weeks (data already exists)

  medium
    · "skip" vs "missed" for routines — a deliberate skip shouldn't
      break a streak the way a miss does
    · link tasks back to vault projects ("from: Project X" tag)
    · alternatives affecting completion tracking (needs a data-model
      decision: per-day chosenAlternative field)
    · worker: weekday-only routines, snooze, skip-if-already-done

  larger
    · weekly review screen
    · theme extraction to CSS custom properties (pure refactor)
    · native widgets via Capacitor + Kotlin — separate project entirely
```

---

## 8 · Security

- The **VAPID public key** is in `app.jsx` and `wrangler.toml`. This is fine —
  it's public by design.
- The **VAPID private key** must only ever exist as a Cloudflare secret
  (`npx wrangler secret put VAPID_PRIVATE_KEY`). Never in a file, never in git.
- The worker allows all origins via CORS. Acceptable for a single-user
  personal app; revisit if it ever becomes multi-user.
- There is no auth. `deviceId` is a random local identifier, not a credential.
  Anyone who knows a `deviceId` could push to that device. Fine for personal
  use, not fine if this is ever shared.


<div align="center">

```
╭─────────────────────────────────────────────────────────────╮
│  AGENTS.md · when in doubt: verify, then claim              │
╰─────────────────────────────────────────────────────────────╯
```

</div>
