```
 ██████╗██╗  ██╗ █████╗ ███╗   ██╗ ██████╗ ███████╗██╗      ██████╗  ██████╗
██╔════╝██║  ██║██╔══██╗████╗  ██║██╔════╝ ██╔════╝██║     ██╔═══██╗██╔════╝
██║     ███████║███████║██╔██╗ ██║██║  ███╗█████╗  ██║     ██║   ██║██║  ███╗
██║     ██╔══██║██╔══██║██║╚██╗██║██║   ██║██╔══╝  ██║     ██║   ██║██║   ██║
╚██████╗██║  ██║██║  ██║██║ ╚████║╚██████╔╝███████╗███████╗╚██████╔╝╚██████╔╝
 ╚═════╝╚═╝  ╚═╝╚═╝  ╚═╝╚═╝  ╚═══╝ ╚═════╝ ╚══════╝╚══════╝ ╚═════╝  ╚═════╝

   ╭──────────────────────────────────────────────────────────╮
   │  version history · tasks.sh                              │
   │  versions track the sw.js cache tag: tasksh-vN           │
   ╰──────────────────────────────────────────────────────────╯
```

Entries follow one rule: **what broke, why it broke, how the fix was
verified.** A one-line "fixed the timeline" entry is not enough — six months
later the *why* is the only part that still matters.

---

```
┌─ VERSION INDEX ─────────────────────────────────────────────────┐
```

| Ver | Date | Headline |
|---|---|---|
| **`v97`** | 2026-10-20 | **5.43.0** | pixel terminal widgets, shop designs and selectable content — see CHANGES-v97.md |
| **`v96`** | 2026-12-17 | **5.42.0** | full-screen gradient alarm with constant ring, redesigned widget — see CHANGES-v96.md |
| **`v95`** | 2026-12-12 | **5.41.0** | fresh default look, skins shop (cards, nav, headers, scenes, boot), cosy themes and sets — see CHANGES-v95.md |
| **`v94`** | 2026-12-12 | **5.40.0** | native reminder alarms, today brief, budgets, focus, goals, share card, import — see CHANGES-v94.md |
| **`v93`** | 2026-12-11 | one theme engine with contrast checks, theme-derived charts, new bar/trend charts — see CHANGES-v93.md |
| **`v92`** | 2026-12-11 | shop, reminders, weekly review, split codebase — see CHANGES-v92.md |
| **`v87`** | 2026-10-20 | notifications that cannot lie: the right icon, the right routine, and a shade that empties |
| **`v86`** | 2026-10-20 | an update log in settings, because "did that update land" should not be a guess |
| **`v85`** | 2026-10-20 | a glass dock, a widget that reads the clock, and the bell that rang for a routine he never had |
| **`v84`** | 2026-10-20 | the cloud keeps the seven days, storage says its ceiling, and the widget is one frosted pane |
| **`v83`** | 2026-11-24 | the bell stops saying "browser", and app limits get a real picker with icons |
| **`v82`** | 2026-11-24 | app limits moved to tools, and it stops saying "browser" to an app user |
| **`v81`** | 2026-11-24 | liquid blue glass, a scrollable quest list in the widget, and app limits that actually close things |
| **`v80`** | 2026-11-24 | the widget the first real phone found: countdown, 12-hour, a tick that works, and a face |
| **`v79`** | 2026-10-20 | updates without reinstalling: the app itself is 1.1 MB and replaces itself |
| **`v78`** | 2026-10-20 | a real home-screen widget, and an update that is a tap rather than a login |
| **`v77`** | 2026-11-15 | four bugs the first real build found, and share-in that actually works |
| **`v76`** | 2026-11-10 | a real Android app: the 03:00 check now fires by itself |
| **`v75`** | 2026-11-10 | sight can read the whole paragraph back when you finish |
| **`v74`** | 2026-11-10 | sight: paste copy, write it one sight at a time — English, हिन्दी, ਪੰਜਾਬੀ |
| **`v73`** | 2026-11-03 | The night charges you, routines get seasons, and a swipe finally means "done" |
| **`v72`** | 2026-10-25 | The old nav back and polished; interaction sounds as one instrument |
| **`v71`** | 2026-10-25 | A cyan-to-red nav leak, a switch flash, settings, and a cozy bed |
| **`v70`** | 2026-10-25 | A luck draw that wins had no name, and took the screen with it |
| **`v69`** | 2026-10-24 | A crash shows its message instead of a black screen |
| **`v68`** | 2026-10-21 | rngdle: auto-roll unlocked, faster pace, a shop that shows the next rung |
| **`v67`** | 2026-10-21 | Ambient beds rebuilt as layers instead of one filtered hiss |
| **`v66`** | 2026-10-21 | Sound actually plays on the first tap; a new palette; a nav bar that moves |
| **`v65`** | 2026-10-21 | The level-up notification actually goes away |
| **`v64`** | 2026-10-21 | Undo, ctrl+k, notes found, sparkline, and level-up as a notification |
| **`v63`** | 2026-10-21 | Quests sort themselves; the day turns over at 03:00 |
| **`v62`** | 2026-10-20 | Nine decorative gradients flattened to flat terminal colour |
| **`v61`** | 2026-10-20 | Every tool card now reports what it actually holds |
| **`v60`** | 2026-10-20 | Tasks says what is left to claim, inventory says when it was last done, vault says what is using the space |
| **`v59`** | 2026-10-20 | Quest cards show their last seven days; the radar names both ends |
| **`v58`** | 2026-10-20 | Today gets a day rack, a week strip and an honest edge fade |
| **`v57`** | 2026-10-20 | Roll slots: every roll drawn on more panels, all shown, best kept — plus 19 more badges and a calm mode that finally reaches the game |
| **`v56`** | 2026-10-20 | 58 original badges with exactly-computed counts, and luck you can buy |
| **`v55`** | 2026-10-20 | Routines are cards with a week strip, not one long timeline |
| **`v54`** | 2026-10-20 | The companion had been blind to every quest since v35; money gets categories and rules |
| **`v53`** | 2026-10-19 | Daily tasks carry tags too, so the radar can finally see the push-ups |
| **`v52`** | 2026-10-19 | One editable tag list, quests can wear several, points reset |
| **`v51`** | 2026-10-19 | The coin balance was invisible on both screens that move it, and Today gave rewards away free |
| **`v50`** | 2026-10-19 | The three rngdle screens the reveal pass did not touch |
| **`v49`** | 2026-10-18 | RNGdle's real reveal choreography, and rarity you can see |
| **`v48`** | 2026-10-18 | Named spending that accumulates, and a year view |
| **`v47`** | 2026-10-18 | Sound: ambient beds, a richer palette, and a 10s ring you can silence |
| **`v46`** | 2026-10-18 | Expense tracker, and the KV quota bug that was breaking cloud backup |
| **`v45`** | 2026-10-18 | RNGdle Infinite, swipe to complete or fail, quests on Today, tap-a-dot stats, per-quest calendar |
| **`v44`** | 2026-09-29 | Bottom icon navigation, slim vault, no negative stats, one reroll a day |
| **`v43`** | 2026-09-29 | Position ramp removed, colour means state, rounder cards |
| **`v42`** | 2026-09-29 | Delete cross visible on touch, now-line labelled, bloom behind cards |
| **`v41`** | 2026-09-28 | Themes change everything, coins buy rewards, caption editor, dead-model rescue |
| **`v40`** | 2026-09-28 | AI captions tool, ambient background removed, red→cyan card wash |
| **`v39`** | 2026-09-27 | TOOLS tab + pomodoro, inventory editing, tab bar fits seven |
| **`v38`** | 2026-09-27 | Encrypted cloud backup, self-updating app, widget feed removed |
| **`v37`** | 2026-09-27 | Notification badge icon + routine name as the title |
| **`v36`** | 2026-09-27 | Routine gradient, quest reorder, harder levels, daily quests |
| **`v35`** | 2026-08-17 | Good/bad habits merged, separate reward + penalty |
| **`v34`** | 2026-08-16 | Backup sweeps every key, opt-in export with API keys |
| **`v33`** | 2026-08-16 | VAPID contact fix + cache bump |
| **`v32`** | 2026-08-16 | Widget feed endpoint, /sync ungated |
| **`v31`** | 2026-08-16 | `AQ.` Gemini keys, notes in vault, double-tap to complete |
| **`v30`** | 2026-08-02 | GitHub Models removed, 410 pool halt, radar truth, test suite in-repo |
| **`v29`** | 2026-08-02 | Cerebras / NVIDIA / GitHub / Mistral, first-run fix |
| **`v28`** | 2026-08-02 | Groq / OpenRouter support, multi-provider pool |
| **`v27`** | 2026-08-02 | XP/reward split fix, multi-key failover |
| **`v26`** | 2026-08-02 | Links, editable tags, quest filters, AI 400 fix |
| **`v25`** | 2026-08-01 | Merged pet+ai into one companion, big perf fix |
| **`v24`** | 2026-08-01 | Achievements, coins, level rewards, ambience fix |
| **`v23`** | 2026-08-01 | Pet: 7 forms, stats, evolution, hybrid voice |
| **`v22`** | 2026-07-31 | Theme engine, ambience, calm mode, XP rebalance |
| **`v21`** | 2026-07-31 | Ambient bg, 10-axis radar, timeline rebuild |
| **`v20`** | 2026-07-31 | AI latency: disable thinking, trim prompt |
| **`v19`** | 2026-07-31 | Fix AI 404 — dynamic model resolution |
| **`v18`** | 2026-07-31 | In-app AI key entry |
| **`v17`** | 2026-07-31 | AI assistant tab, Doze priority fix |
| **`v16`** | 2026-07-31 | New terminal-window icon set, docs overhaul |
| **`v15`** | 2026-07-29 | Notification icon URL resolution fix |
| **`v14`** | 2026-07-27 | Real push notifications — Cloudflare Worker, VAPID, cron |
| **`v13`** | 2026-07-24 | Timeline lane-packing, optional routines, checkbox removal |
| **`v12`** | 2026-07-23 | Desktop/laptop responsive layout |
| **`v11`** | 2026-07-23 | Routines scroll fix, timeline redesign, 12h time, XP curve |
| **`v10`** | 2026-07-22 | App-wide scroll regression fix |
| **`v9`** | 2026-07-22 | Tab bar invisible on mobile (`100dvh`) |
| **`v8`** | 2026-07-22 | Visual overhaul — SVG charts, sound engine, animated counters |
| **`v7`** | 2026-07-21 | Streak freeze, Today tab |
| **`v6`** | 2026-07-20 | Id collision fix, export/import |

```
└─────────────────────────────────────────────────────────────────┘
```

---

```
┌─ v77 ───────────────────────────────────────────────────────────┐
│  2026-11-15 · the APK builds, and the alarm can be turned off     │
└─────────────────────────────────────────────────────────────────┘
```

### The first CI run never reached our code

`android-actions/setup-android@v3` installs the SDK package `tools` by default,
and Google has removed it:

```
Warning: Failed to find package 'tools'
Error: The process 'sdkmanager' failed with exit code 1
```

The job died at step 5 of 29. It now installs `platform-tools` only, and prints
the SDK it found.

### Three more, found by actually building it

Rather than trust the config, an Android SDK (platform 34, build-tools 34.0.0,
JDK 21) was installed here and the APK was built. That turned up two more that
CI would have hit immediately:

| bug | symptom | fix |
|---|---|---|
| `android/gradlew` committed `100644` | `./gradlew: Permission denied` | mode `100755` in the index |
| two XML comments contained `--` | `The string "--" is not permitted within comments`, then a bare `Error parsing AndroidManifest.xml` | comments rewritten |

`native.test.mjs` now checks every Android XML for well-formedness and for
hyphens inside comments, so that class of mistake cannot reach the runner.

### Then the ones that were real bugs in the feature itself

| bug | what it did | fix |
|---|---|---|
| **no `cancelNight`** | `app.jsx` calls `n.cancelNight()` when penalties are switched **off**; the bridge never defined it, so the guard fell through and the 03:01 alarm kept firing for a disabled rule | `cancelNight()` added and exported |
| **share-in was decoration** | the manifest declared `ACTION_SEND text/plain` since v76 but *nothing read the intent* — sharing a paragraph into the app did nothing | a real `SharePlugin.java` + `onNewIntent` in `MainActivity`, `registerPlugin` in the bridge, and `app.jsx` puts the text straight into `sight` and opens the tool |
| **versionCode frozen at 1** | a build with a lower code than the installed one is refused with `App not installed` and no explanation | `build.gradle` derives both version fields from `package.json`: 5.23.0 → **5023000** |

The share is **consumed** when read (the intent is cleared), so resuming the app
cannot replay the same paragraph into the editor.

### Verified by building and inspecting, not by assertion

| check | result |
|---|---|
| `assembleDebug` | `BUILD SUCCESSFUL`, `app-debug.apk` |
| `assembleRelease` | `BUILD SUCCESSFUL`, 3,528,736 B |
| badging | `versionCode='5023000' versionName='5.23.0'` |
| signature | `apksigner verify` → SHA-256 `5f9967f7…f85d92aa` (the released key) |
| contents | 13 `assets/public` entries incl. `bridge.js`; `SharePlugin` present in `classes.dex` |

### Tests

**791 unit** (25 suites), `native.test.mjs` 21, `v74.spec.mjs` 13 (including a
new "a paragraph handed in from the app shell lands in sight, split and ready"),
`v73` 13, regress 105, gate 11, cloud 8, tools 80 — 0 failed.

```
┌─ v76 ───────────────────────────────────────────────────────────┐
│  2026-11-10 · the same codebase, this time with an OS under it    │
└─────────────────────────────────────────────────────────────────┘
```

### Why this release exists

A PWA cannot wake itself. The v73 nightly penalty therefore settles "for the
day that ended, the first time the app is opened" — an honest workaround, and
the single biggest compromise in the app. Android can wake itself, so this
release puts the same `app.jsx` inside a Capacitor shell where it can.

**Nothing about the website changed.** The bridge lives in
`native/bridge.src.mjs`, is bundled separately into `app-web/bridge.js`, and is
only ever present inside the APK. `app.jsx` sees it through one function,
`nativeShell()`, which returns `null` on the web; every call site is guarded.

### What the app has that the PWA cannot

| | PWA | app |
|---|---|---|
| 03:00 night check | settles on next open | **exact alarm, `allowWhileIdle`**, silent, repeating |
| routine reminder | web push needs a server | local notification, offline |
| storage | best-effort, evictable | JSON snapshot in app Documents on every settle |
| resume | 30 s poll | `appStateChange` |
| share into `sight` | none | `ACTION_SEND text/plain` |
| offline from install | after first visit | assets inside the APK |

Turning penalties **off** cancels the alarm rather than leaving it armed, and
the alarm is re-scheduled whenever the config changes.

### What was built

- `native/bridge.src.mjs` — bridge: `scheduleNight`, `scheduleRoutine`,
  `snapshot` / `readSnapshot` / `restoreSnapshot`, `onResume`, `takeSharedText`
- `scripts/build-app.mjs` — stages `app-web/`: the site's own files plus
  `bridge.js`, and with the **service worker registration switched off** (in a
  WebView a cache keeps serving the old bundle after an update)
- `capacitor.config.json`, `android/` — appId `sh.tasks.app`, our icons in five
  densities, a flat notification glyph, `POST_NOTIFICATIONS` +
  `USE_EXACT_ALARM` + `RECEIVE_BOOT_COMPLETED` + `WAKE_LOCK` and no permission
  it does not need
- `.github/workflows/android.yml` — JDK 21, builds **debug always** and a
  **signed release when the keystore secret exists**, uploads both as artifacts
- `NATIVE.md` — one-time keystore setup, the install path, and the **migration
  order** (the app is a new origin, so it starts empty; restore from cloud
  *before* stopping the PWA)

### Deliberately not done

Play Store (a testing track and a privacy form for one user), TWA/Bubblewrap
(same effort, still cannot fire the alarm), iOS (needs a Mac and $99/yr — the
PWA remains the iOS answer).

### Verified

`native.test.mjs` (new, 16) proves the two channels stay separate: no Capacitor
import reaches `app.jsx`, every native call is guarded, turning penalties off
cancels the alarm, the bridge exposes exactly the surface the app calls, the
alarm uses `allowWhileIdle`, the snapshot only ever touches `tasksh.*`, the
manifest asks for the alarm permissions and **not** for contacts/location/SMS/
camera, share-in is declared, the staging script produces the right files and
leaks no tests or `sw.js`, the shell's `index.html` loads `bridge.js` and has no
worker, the website's `index.html` gained nothing, and no keystore is committed.

The APK itself was **not** built here — this sandbox has no Android SDK. The CI
job is the build; `NATIVE.md` records the exact commands for a local one.

Totals: **786 unit** (25 suites), 13 v73, 12 v74, 105 regress, 11 gate, 8 cloud,
80 tools — 0 failed.

```
┌─ v75 ───────────────────────────────────────────────────────────┐
│  2026-11-10 · sight, read back                                    │
└─────────────────────────────────────────────────────────────────┘
```

The finish screen now has **read it all through**: one tap joins the sights back
into the paragraph you pasted, in order, with the original spacing and
punctuation, right under the stats — so the last thing you do is proofread the
whole piece instead of trusting four tiles. Tap again to fold it away.

Still no storage: the read-back is the same chunks that were already in memory.
It resets on every new run, so a second pass never opens with the old text on
screen.

Verified: `v74.spec.mjs` compares the read-back to the exact string that was
pasted (`assert.equal(all, EN)`), and 12/12 pass. 770 unit, 105 regress, 11
gate, 8 cloud, 80 tools, 0 failed.

```
┌─ v74 ───────────────────────────────────────────────────────────┐
│  2026-11-10 · sight — a new tool for writing pasted copy          │
└─────────────────────────────────────────────────────────────────┘
```

### What it is

Paste a paragraph, choose how it is cut up, and the app shows **one sight at a
time** — the one you are writing in the middle, the previous one dimmed above
it, the next one dimmed below. It moves on by itself every *n* seconds, and a
tap skips ahead. Nothing is saved: paste, write, done.

Tools → **sight** (▦). No new dependency, no storage key, no network.

### The split

| mode | what a sight is |
|---|---|
| by sentence | one sentence, punctuation included |
| 3 words | three words, counting restarts at every sentence |
| 6 words | same, six |
| custom | any 1–50 words per sight |

The rules that keep a split honest, all of them tested:

- **danda.** `।` and `॥` end a sentence. Hindi and Punjabi have no capital
  letter to lean on, so without this a Hindi paragraph is one endless sight.
- **not a full stop:** decimals (`3.5`), abbreviations (`Dr.`, `etc.`, `fig.`)
  and initials (`A. P. J.`) do not split.
- **the newline is a hard break**, so pasted line-per-paragraph stays that way.
- **punctuation rides along.** Chunks are sliced out of the original string to
  the *next* word's start, so the comma or danda sitting between two words
  belongs to the sight that just ended instead of vanishing.
- **no punctuation at all?** A block with no sentence ender and no capitals is
  left whole; one with capitals is broken before a capital letter once the run
  is long enough to be a line. That is the "period or capital letter" rule he
  described, used only as a rescue, never as the primary split.
- **word segmentation** uses `Intl.Segmenter` when the platform has it —
  it knows Devanagari and Gurmukhi — and falls back to whitespace.
- The paste is capped at 20,000 characters and 2,000 sights, and the *direction*
  (`dir="auto"`) and `lang` follow the script, so Hindi renders as Hindi.

### The clocks

Before you start it says **"this paragraph will take 0:40 on the clock — 4 ×
10s"**: interval × sights, nothing invented. While you write it shows the
sights done, the time actually spent, and a thin bar filling toward the next
change (it turns amber near the end). After it shows what you really spent,
the average per sight, and how much you saved by skipping ahead. Pause stops
the clock as well as the advance — a paused timer that keeps counting is a lie.

### The finish

Flat terminal type, no gradient: `done.` stamps in, four stat tiles land, and a
rain of block glyphs falls the height of the screen. Deterministic per index so
a re-render cannot reshuffle the rain mid-fall, and every one of those
animations is switched off under `prefers-reduced-motion`.

### Verified

`sight.test.mjs` (new, 38) proves the splitter with no browser: English stops,
the danda, the double danda, decimals, abbreviations, initials, hard newlines,
Devanagari and Gurmukhi segmentation, the capital rescue (and that it never
fires on caseless scripts), the word count restarting per sentence, punctuation
kept, clamping, empty input, the 20k/2000 caps, and the estimate arithmetic.

`v74.spec.mjs` (new, 11) proves the machine in headless Chromium: the estimate
appears before the start and changes when the interval does, 3-words really
re-splits, Hindi splits on its danda and renders with `lang="hi"`, the three
lines are previous/current/next, it advances by itself, a tap skips ahead and ‹
goes back, pause stops the clock and resume restarts it, the last sight
celebrates with 22+ glyphs and the real numbers, **nothing about the paste
reaches localStorage**, and there is no horizontal overflow at 390px.

One test bug found on the way: `regress.spec.mjs` seeded "today" as the
calendar date, which is the day *before* the app's today between 00:00 and
03:00 IST (the v63 rollover). Both browser specs now use the app's own day, so
the suite no longer fails for three hours every night.

Totals: **770 unit**, 13 v73, 11 v74, **105 regress**, **11 gate**, **8 cloud**,
**80 tools** — 0 failed.

```
┌─ v73 ───────────────────────────────────────────────────────────┐
│  2026-11-03 · the night, presets, swipe-to-complete, tag splits   │
└─────────────────────────────────────────────────────────────────┘
```

### The night charges you

Two rules, and both hit **tag XP in the graph** — never coins, never the level:

| rule | fires when | costs |
|---|---|---|
| routines | fewer than **10** routines completed in the day | **−10 on every tag** |
| board | none of the day's **3 drawn daily quests** completed | **−50 on one random tag** |

A PWA cannot wake itself at 03:00, so "every night" is implemented as **"for
the day that ended, the first time the app is open after the 03:00 rollover"**:
`settleNight()` runs on mount, on a 30s interval, and on `visibilitychange`. A
tab left open across the rollover settles without a reload.

Four safety rules, each one a way this could have gone wrong:

- **first run seeds, never charges.** With no `lastDay` the app writes today and
  stops. Nobody is fined for days it was not watching.
- **one charge per (day, kind, tag).** The ledger de-duplicates, so a re-run, a
  reload or a second tab cannot double-charge.
- **seven days of catch-up, no more.** `PENALTY_CATCHUP_DAYS = 7` — being away
  is not the same as sloth, and a fortnight of debt would end the feature.
- **an unseen board is not charged.** The quest tab only remembers *today's*
  three picks, so the day's draw is copied into the penalty store while it is
  still live. A day whose board was never seen is skipped rather than invented
  — a fine for a quest that may never have been drawn would be a lie with a
  price on it.

Settings → **NIGHTLY-PENALTIES** shows the two rules in plain words, lets every
number be edited (0 turns a rule off), has a *run check now* button, and prints
the receipt: what was taken, from which tag, for which day, and why — `7/10
routines`, `0/1 daily tasks`.

Where it lands: `tagAxisRaw = computeTagXPRaw + computeDailyTagXP +
tagPenaltyTotal`, so the radar, the tap-a-dot popup and the tag editor all read
the same number, and the axis still floors at zero.

### Routine presets

Winter is a different set of times for the same life, so a preset is the whole
routine list under a name. Creating one asks the question outright — **copy my
N routines** or **start from scratch** — and a copy deliberately drops history:
a new season starting with last season's streak already counted would be a
loan, not a reset. `apply` asks before it replaces the list; `update` overwrites
a preset with what you have now. Stored under `tasksh.routinePresets.v1`.

### Swipe to complete

The routine gesture was **swipe LEFT to delete** — there was no "swipe to skip"
to remove, so retasking the row would have quietly kept a gesture that destroys
data. Now only the completing direction moves: drag right past 70px and the
day is marked, with a flat cyan reveal reading *swipe to complete* → *release
to complete* → *done today*. Left does nothing at all. The mark is
complete-only, matching the button: a swipe can never un-complete a day.

### Points per tag

A quest wearing two or more tags used to count **in full toward each** with a
note saying "use sparingly". It now has a real allocation: a slider per tag, a
running total, *split evenly* and *full to each* buttons. The split is stored
as `tagShare` (percents) and only saved when it totals 100; **unset means full
value to every tag**, which is exactly what every existing quest already did,
so nothing re-scores on upgrade. The editor says so in words ("unset — this
quest counts in full toward every tag") instead of showing a misleading 0%.

### Verified

`penalty.test.mjs` (new, 34) slices the engine out of the source and runs it
without a browser: threshold edges at 9/10/11, the random tag at both ends of
`rand()`, both fines on one bad day, a 0 threshold, a 0 fine, the "penalties
off" switch, no double-charge across a re-run, the 80-entry ledger cap, the
7-day catch-up window and month/year boundaries.

`v73.spec.mjs` (new, 13) proves the wiring in headless Chromium: three missed
nights charge on open and never for today, a reload charges nothing more, a
clean profile writes `lastDay` and an empty ledger, ten routines + one quest is
clean, "off" is silent, the panel's numbers persist, a preset survives a
reload (the first cut of `loadPresets` rejected its own stored shape — it now
accepts the object *and* the old array), applying a preset replaces the list
and keeps the template, a right swipe marks the day while a left swipe deletes
nothing, and a two-tag split saves only at 100%.

Totals: **732 unit**, **13 v73**, **105 regress**, **11 gate**, **8 cloud**,
**80 tools** — 0 failed.

```
┌─ v72 ───────────────────────────────────────────────────────────┐
│  2026-10-25 · the bar he liked, and one instrument                 │
└─────────────────────────────────────────────────────────────────┘
```

### The v71 nav is gone

He asked for the gradient leak and the screen wash, then asked for the bar he
had before. Both v71 effects are removed -- `.tab-glow` and `.tab-flash` no
longer exist in the file. The v66 mechanics are back: the magnification
ladder, one travelling puck, a tick crossing the bar, one diode per tab.

What was actually changed is the finish:

- the tick is a **48px soft light with gradient ends** instead of a hard 1px
  line, so it reads as a sweep rather than as a progress bar
- the puck is 2px, rounded, with a cyan bloom under it
- the diodes are quiet at rest and only the selected one breathes
- the selected label and glyph pick up a cyan text/drop shadow
- one shared easing curve across the ladder, the puck and the glow

Verified in a browser: 7 tabs in his order, `tab-glow` absent, `tab-flash`
absent, tick present with a `linear-gradient`, 7 diodes, puck 56×2px under the
selected tab.

### The ambient beds: left alone

v71 turned the bed on by default and added a "cozy" bed. He said to leave the
beds alone, so the **default is silence again** (`ambient: "off"`, nonsense
values fall back to `"off"`). The cozy bed stays as an option for anyone who
picks it. Nothing about the other four beds changed.

### Interaction sounds: rebuilt as one instrument

This is where the work went.

**One key.** Every cue now comes from A major pentatonic (A C# E F# A). The
palette had drifted into two keys -- the v66 cues were in C, so a screen that
fired a tap and a confirmation played two unrelated chords. A test now fails
on any note outside the key, stripping noise-filter frequencies first.

**The tap is a tap.** `click` is wired to 84 places, so it is the shortest and
quietest cue: a felt tap, 45ms, rising a whole tone, with the noise transient
cut from 12ms@5200Hz to 9ms@4200Hz. `success` became a real A-major triad with
a tail instead of two arbitrary tones. `error` became a soft descending minor
third instead of a buzzer.

**Ticking and unticking are different sounds.** Four toggles used to play the
generic tap on the way *off*, which made undoing something sound exactly like
doing it. Now: `check()` -- a low note plus its fifth, wood rather than glass
-- and `untick()` -- one quiet step down, no fifth. `toggle(on)` also takes a
direction now, so switching something on rises and switching it off falls.
Panels get `open()` and `close()`.

**A burst cannot machine-gun.** Two taps 4ms apart schedule two transients
that sum into a buzz, which is the single most common reason UI sounds feel
cheap. `cueOnce(kind, ms, fn)` gates each cue separately: 26ms for taps, 60ms
for ticks, 110ms for errors.

That gate had a real bug for one revision: it keyed on `ctx.currentTime`, and a
**suspended** context freezes that clock -- so the first cue after muting would
close the gate and never reopen it. A unit test caught it (five calls 30ms
apart produced one sound). It is on `performance.now()` now.

**Measured output**, not asserted: silent `0.000` → a tab tap peaks at
`0.018` → the test-tone triad at `0.051`, against a master lowpass at 7.2kHz
and volume 70.

**698 unit / 105 regress / 11 gate / 8 cloud / 80 tools, 0 failed.**

---

```
┌─ v71 ───────────────────────────────────────────────────────────┐
│  2026-10-25 · light in the nav, a bed that is warm                 │
└─────────────────────────────────────────────────────────────────┘
```

### The nav bar was a loading indicator, and he was right

The v66 bar had two things moving: a tick that crossed the bar every nine
seconds, and a row of stepping diodes. Both read as *working*, not as *alive*.
He said so, and named what he wanted instead.

- **The leak.** One wide layer under the bar, anchored to the bottom edge and
  three bars tall, radial-gradient: cyan at the core, red bleeding out past the
  ends. It slides to the selected tab over 460ms and breathes 5.5s. The
  selected label and glyph pick up the same two colours as a text/drop shadow.
  The puck is now a cyan→red bar rather than flat cyan.
- **The flash.** A whole-screen cyan→red wash, 420ms, on every tab switch. It
  is `position: fixed`, `pointer-events: none`, and **opacity is the only thing
  that animates** -- the one compositor failure this project has actually seen
  was a full-screen element scaled 26x, so both new effects are banned from
  `scale()` by a test.
- The tick and the diodes are gone.

Measured mid-switch: flash opacity `0.40` at 90ms and `0` by 700ms; leak
background `radial-gradient(52% 46% at 50% 100%, rgba(94,234,212 …)`.

### Gradients: the rule was never his

Since v62 a regress test has failed on any decorative gradient. That rule came
from a ChatGPT-made template, not from him. He has now asked for two gradients
by name, so the test allows exactly `.tab-glow`, `.tab-flash` and `.tab-puck`
and still fails on anything else -- every card, panel and sheet is still flat.

### vault → settings, and a new order

The label is "settings"; the **id stays `vault`**, because it lives in
localStorage keys, in the backup payload and in a hundred selectors, and
renaming it would be a data migration bought for a word. Order is his:
`today > tasks > routines > quest > tools > pip > settings`. The command
palette now reads the same list instead of keeping its own copy.

### The sound: on by default, and a bed built from pitch

Two separate problems.

**It was silent by default.** `ambient: "off"` was a deliberate v67 choice
("an app that makes noise on its own is one you uninstall"). He asked for
ambient, so the default is now `cozy` at level 30 — quiet, and one tap from
off. It still cannot start before the first gesture, so `unlockAudio` now
starts the bed the moment audio becomes possible, instead of waiting for the
sound panel to be opened.

**Every bed was hiss.** rain, room, tape and night are all filtered noise with
a tone under them. That is a room, not a mood. The new `cozy` bed is built from
**pitch**: a warm major seventh (A2, E3, C#4, E4, G#4) held under a whisper of
air, with a music box on A-major pentatonic plucking a note every 7.4s. Voices
are detuned by a few cents each so they beat slowly instead of sitting frozen;
the box's interval is cleared on every scene swap so nothing leaks.

**And the report itself.** "Sound doesn't work" is unactionable, so the SOUND
row now prints the state of the audio system: `RUNNING` / `SUSPENDED` /
`NOT STARTED` / `UNSUPPORTED`, which bed is playing, the volume, and a **test
tone** button that plays a warm A-major chime. Measured in a browser with a
gesture: row reads `RUNNING | bed: cozy | 70%`, and the tone brings a
suspended context up.

**695 unit / 105 regress / 11 gate / 8 cloud / 80 tools, 0 failed.**

---

```
┌─ v70 ───────────────────────────────────────────────────────────┐
│  2026-10-25 · the black screen, named                            │
└─────────────────────────────────────────────────────────────────┘
```

### He was right and v68's animation theory was wrong

The v69 crash panel came back with one line:

```
Cannot read properties of undefined (reading 'name')
```

That is the whole answer, and it cost one deploy to get. It was never an
animation, a compositor layer or the service worker.

### What was undefined

`rngiRunDraws` marks the winning pick by its **id**. Permanent luck is added
as a pick with the id `"luck"` -- it is not a skill, so there is no entry in
`RNGI_SKILL_BY_ID` for it. The roll screen then did:

```js
RNGI_SKILL_BY_ID[outcome.winner].name
```

so any press where a **luck draw produced the kept number** read `.name` off
`undefined`, inside render, and React unmounted the tree. Before v69 that was
a black screen; v69 turned it into a readable message. Measured: with one luck
item owned (`fourleaf-1`, 25%) **3,729 of 30,000 rolls** -- 12.4% -- keep a
luck draw. It is intermittent, it is per-press, and it needs luck owned, which
is exactly the shape of "sometimes, as soon as I click roll".

### The fix

Three ids come from state or an outcome and were each dereferenced blind:

| site | what it did |
|---|---|
| `RNGI_SKILL_BY_ID[outcome.winner].name` | **the crash** -- `winner` can be `"luck"` |
| `RNGI_PET_BY_ID[outcome.drop].name` | a stale companion id |
| `RNGI_PET_BY_ID[state.wearing].name` | a stale worn id |

They go through `rngiWinnerLabel(id)`, `rngiPetName(id)` and `rngiPetMult(id)`
now, which return a label, a label and `1`, and return `null` for anything
unrecognised. `"luck"` gets a real label: **"a luck draw"**.

Two details worth keeping:

- the helpers test `typeof s.name === "string"`, not truthiness. `"__proto__"`
  and `"constructor"` are truthy keys on any object literal, so a plain `?.`
  would still have returned `undefined`. A test found that, not a review.
- `petContextSummary` had the same shape -- `PET_FORMS[pet.stage].name` -- and
  is guarded, because a stage out of range would throw the identical message
  in a place that has nothing to do with the roll.

### Verified

A/B on the same save, same 25 presses, luck tier `fourleaf-5` owned:

| build | result |
|---|---|
| v69 (what is live now) | crash panel on press 4, message **`Cannot read properties of undefined (reading 'name')`** |
| v70 | 25 presses, **0 crashes**, 15 of them showed `· a luck draw` |

Plus an engine sweep: 4,000 rolls per luck tier, every winner and every drop
resolves to a label; and 30,000 rolls with no `winner` id outside the tables.

**691 unit / 105 regress / 11 gate / 8 cloud / 78 tools, 0 failed.**

---

```
┌─ v69 ───────────────────────────────────────────────────────────┐
│  2026-10-24 · the black screen gets a face                        │
└─────────────────────────────────────────────────────────────────┘
```

### There was no error boundary anywhere

`v68` guessed at the black screen and guessed wrong. The animation theory is
dead: `.screen-pulse` is an opacity breath, `burstOut`'s `scale(26)` lands on a
ten-pixel dot, and there is no blur or backdrop filter left in the file.

What the file did have was **zero** of `ErrorBoundary`, `getDerivedStateFromError`,
`componentDidCatch`. A throw during a render unmounts React, and what is left on
screen is the page background -- which on this theme is near-black. "Sometimes a
black screen appears when I click roll" is what that looks like from the
outside.

So the app now has one. `AppErrorBoundary` wraps `TodoApp`, catches render
throws, and draws a panel: the error message, a line saying the data is in local
storage and in the backups, a **reload** button, and **copy error**. The message
is also written to `tasksh.lasterror.v1` so it survives the reload and can be
reported afterwards.

Verified by forcing a render throw: the panel renders with the exact message,
`root` is not empty, and the stored error is present. Without the boundary the
same throw leaves an empty root.

**The first version of the panel was unstyled.** The app's entire stylesheet is
rendered from inside `TodoApp`'s subtree, so the crash that unmounts the tree
also unmounts the `<style>` block -- and the screenshot showed bare text jammed
against the left edge of a black page. A fallback screen that depends on the
thing that just failed is not a fallback. Every part of the panel now carries
inline styling: literal colours, the terminal mono stack, a wrapping `<pre>`,
and 44 px buttons. Measured on the rendered panel: border `rgb(240,87,107)`,
`JetBrains Mono`, button height 44 px.

### A black screen that leaves evidence

The boundary catches render throws, but it cannot catch an error thrown in an
event handler, a timer or a promise -- and it cannot catch the process dying at
all. So the failure itself now leaves a trail:

- `window` `error` and `unhandledrejection` are both recorded, with the file
  and line when the browser gives one.
- `lastErrors` keeps the newest five in `tasksh.lasterror.v1`, written through
  `try`/`catch` so a full or denied storage cannot itself become the crash.
- `markStage()` walks `roll:start` → `roll:scored` → `roll:state-set` → `idle`
  in `tasksh.stage.v1`, so a roll that stops half-way stops on a named step.
- Vault grows a **LAST-CRASH** row that shows the message, where it was thrown
  from and the last stage reached, with **copy** and **clear**.

The row hides itself when there is nothing to report and the stage is `idle`,
so a healthy phone never sees it. Verified both directions in a browser: a
normal roll wrote `roll:state-set` and then `idle` with no error recorded; a
forced render throw produced the panel, and after the reload the vault row
read back the message, `[render at …/bundle.js:26]`, `last stage: crash-panel`.

### The roll engine was fuzzed, and it is not the culprit

342,880 values scored through the band/EP path -- every seventh step across the
full 0-1,000,000 range, plus 200k random numbers and the exact edges. No throws.
The rules are sound; a bad number is not what he is hitting.

The fuzz did find a latent one, though. The daily pick and the slot repair both
indexed `list[Math.floor(Math.random() * list.length)]` and trusted the ceiling.
`Math.random()` cannot return 1 in a browser, but the shape is a render-throw
waiting for the day something else supplies the number. Both now go through
`pickRandom(list)`, which clamps the index and returns `undefined` for an empty
list instead of throwing. The three scramble pickers in the roll stage use it
too.

### The service worker theory, and what it cost

The first draft of this release also added an unconditional reload on
`controllerchange`. `cloud.spec.mjs` caught it immediately: the app already
routes updates through `decideUpdateAction`, which reloads only when the tab is
hidden and nothing is being typed, and otherwise raises the update bar. An
unconditional reload would have thrown away half-typed text on every deploy --
exactly the reload loop the `hadController` guard exists to prevent. It was
reverted, and `boundary.test.mjs` now pins the guarded behaviour so it cannot
be re-introduced.

The worker-mismatch path stays *suspected*, not confirmed: it is handled by the
existing update flow, and nothing in it was changed.

### Tests

New `boundary.test.mjs`, 12 assertions: boundary exists, the whole app is inside
it, the crash panel has every part it advertises, the last error is persisted,
`pickRandom` clamps both ends, no unclamped index arithmetic survives anywhere
outside it, the daily draw and slot repair both use it, the panel styles itself
without the app stylesheet, non-render failures are recorded through a guarded
ring, a roll marks every stage it reaches, the crash row is mounted in the vault
and hides itself when idle, and no worker event reloads the page unguarded.

`daily.test.mjs`'s slice was widened to include `pickRandom` -- the harness
extracts functions out of `app.jsx`, so a new dependency of `drawDaily` has to
be named in the slice too.

**688 unit / 105 regress / 11 gate / 8 cloud / 77 tools, 0 failed.**

---

```
┌─ v68 ───────────────────────────────────────────────────────────┐
│  2026-10-21 · the game loop, and a layer that asked too much      │
└─────────────────────────────────────────────────────────────────┘
```

### Auto-roll was a button that lied

It existed, but two things gated it: a 1.6M shop item **and** a toggle. With
the item unbought the button still rendered, still flipped to "on", and did
nothing whatsoever. That is worse than not having the feature.

Auto-roll is now free and the toggle is always live. Verified: a fresh save
with nothing owned rolls twice in twelve seconds on its own.

### The black flash

Not reproduced in a headless run, so the fix is aimed at the most likely
cause rather than a confirmed one -- and it is stated as such.

`.screen-pulse` -- the level-up breath -- **scaled a fullscreen fixed element
to 26x**. On a phone that is a compositor layer tens of thousands of pixels
wide; when allocation fails, the rect is painted black. It is now an opacity
breath with `contain: paint`: same effect, one screen-sized layer. There is a
test that fails if anything on the roll screen asks for a layer more than 4x
with a large area.

**If the black flash persists, it is something else and I need to know
whether it happens on a roll or on a level-up.**

### Pace

| | before | after |
|---|---|---|
| reveal | 3.0s | 2.2s |
| cooldown | 4.0s | 2.6s |
| gap between rolls | ~7.0s | ~4.8s |

A game of chance that gives you a decision every seven seconds is mostly
waiting.

### The near miss

Under the score: `1,222 EP short of UNCOMMON`. A number is a number until you
know what you missed by.

### Shop

- **The next rung**: what this shelf is saving for, with a live progress bar
  and the exact amount left, so the question is "how much more" rather than
  "how much"
- owned count per shelf
- auto-roll marked as included rather than a dead purchase

**Verified:** 676 unit, 105 regress, 11 gate, 8 cloud, 77 tools (+3), 0 failed.

---

```
┌─ v67 ───────────────────────────────────────────────────────────┐
│  2026-10-21 · the ambient scenes, which were one filter deep      │
└─────────────────────────────────────────────────────────────────┘
```

v66 fixed *whether* sound plays. It did not fix what the ambient beds
**were**, and they were thin: one looping noise buffer through one filter,
plus at most one sine. That is a hiss. An ear reads a single band of
unmoving noise as a recording of nothing.

Each scene is now a stack of layers with slow movement:

| scene | layers |
|---|---|
| rain | bright drop hiss + band-passed fall + low wash, swells out of step |
| server room | fan body + air, plus 50/100/150Hz mains hum |
| tape | rolled-off hiss + tape top, wow on the source detune, low flutter |
| night | deep drone, a 7-cent beat between two 55Hz tones, quiet air |

All gains are conservative (0.07-0.16 per layer into a 0.5 bus), so no scene
clips, and every layer fades in together over ~1s so a swap never clicks.

**A wiring mistake caught while writing it:** the first version of the tape
wow connected its LFO to a gain node instead of to the source's `detune`.
That injects a 0.27Hz signal straight into the audio path — a slow DC thump,
audible, and not tape.

**Verified:** 676 unit (+3), 105 regress, 11 gate, 0 failed. Measured in a
real browser: rain 3 noise layers, room 2, tape 2, night 2, off none.

**Still true:** these are synthesised, not recorded. Real ambience needs audio
files, which cost megabytes against a 1MB bundle and carry a licence question.
Send files or name a source and they can be layered on top.

---

```
┌─ v66 ───────────────────────────────────────────────────────────┐
│  2026-10-21 · audio that starts, and a bar that answers           │
└─────────────────────────────────────────────────────────────────┘
```

### "Sound only works after I open the vault"

The audio context was created lazily on the first *sound*. If that first
sound came from a timer or an effect -- a toast, a level-up -- the context was
created without a user gesture, came up **suspended**, and every note
scheduled afterwards landed on a clock that never advanced and was dropped.
Anything that eventually ran a gesture resumed it, which is why it looked
like the vault tab was somehow the key.

`resume()` was also called and never awaited, so even a resume could lose the
note that triggered it.

Now: one unlock on the **first pointer or key event anywhere**, and every
sound goes through a helper that waits for the context to actually be
running before scheduling.

### The palette was thin

Square and sawtooth tones between 165 and 720Hz, straight into the speakers,
is a test tone, not a UI. Rewritten:

- an octave up -- phone speakers reproduce 1-2kHz far better than 300Hz
- no square waves; sine and triangle only
- a gentle 7.2kHz lowpass on the master
- one short feedback delay (85ms, 0.19) so notes land in a room
- `space` per note, so a level-up sits in more air than a click

`sound.levelUp` also existed but **nothing had ever called it** -- the
celebration was silent. Wired to the level toast.

**On ambient beds:** these remain synthesised, not recorded. Sampled audio
would be megabytes against a 1MB budget, and no public-domain file ships
without a licence question. If you want real recordings, send the files or
pick a source and I will wire them as an optional layer.

### The nav bar

- **Magnification ladder**: every tab scales by distance from the selection
  (1, 0.955, 0.91, 0.865), so switching tabs is a wave travelling along the
  bar.
- **Travelling puck** instead of an underline appearing in place.
- **Activity diodes** above each icon, the active one blinking on a slow step
  timer.
- **A tick sweeping the bar** every 9 seconds -- the only thing on screen that
  moves when idle.
- All of it is transform/opacity only, and all of it stops under
  `prefers-reduced-motion`.

**A regression this caused, caught by an existing test:** scaling the whole
button shrank its hit area to 43.99px at 360px, under the 44px minimum. The
ladder now scales an inner wrapper, so the tap target stays full size.

**Verified:** 673 unit, 105 regress, 11 gate, 8 cloud, 74 tools -- 0 failed.
A new test drives a real AudioContext and asserts sound is produced on the
*first* gesture, and another pins the ladder and the puck.

**One near-miss worth recording:** rewriting the palette by slicing the old
object silently deleted six methods (`coin`, `levelUp`, `achievement`,
`reveal`, `land`, `cash`). The old count-based test would have passed with
three of them gone. There is now a test that derives the required names from
the call sites in both directions.

---

```
┌─ v65 ───────────────────────────────────────────────────────────┐
│  2026-10-21 · a timer that could never fire                       │
└─────────────────────────────────────────────────────────────────┘
```

v64's level-up notification never dismissed itself. It appeared, and then
stayed on screen until the page was reloaded -- and it has no dismiss button,
so there was no way out of it.

The cause was mine: the timer lived in a `useEffect` whose dependency list
included `onDone`. That callback is written inline in the parent
(`onDone={() => setLevelReward(null)}`), so it is a **new function identity on
every render** -- and the app re-renders several times a second because of the
clock. React tore the effect down and restarted the timeout each time, so the
five seconds never elapsed.

The effect now depends only on the level, and reaches the callback through a
ref, so a new function identity cannot restart the timer.

Caught by the user, not by the suite: v64's test asserted the toast *appears*
and that it does not intercept pointer events, but never that it leaves. There
is now a test that waits past the deadline and fails if it is still there --
plus an earlier assertion at 3s so the timer cannot be "fixed" by shortening
it to nothing.

**Verified:** 672 unit, 103 regress (+1), 11 gate, 0 failed. Measured on the
real page: present at 0.6s and 3.0s, gone at 6.2s, quest tab still reachable
afterwards.

---

```
┌─ v64 ───────────────────────────────────────────────────────────┐
│  2026-10-21 · the three items from ideas.md, plus one found bug   │
└─────────────────────────────────────────────────────────────────┘
```

### Notes existed, and nothing rendered them

`VaultNotesSection` was defined and **never used**. v44 moved habits,
projects and notes out of the vault, put habits back on the quest tab, and
left notes with no home — the data kept syncing and backing up, invisibly.
The vault's own footnote said they were "still in your backups", which was
true and useless. They are now a section on Today, under the reward shelf.

### Level-up is a notification

The full-screen backdrop and its continue button are gone. It stopped the app
to report something that had already happened, and the backdrop swallowed the
next tap — every browser test in this repo had to click at `{5,5}` to get rid
of it. Same facts, one line, top of the screen, gone in 5.2s.

It deliberately has **no dismiss button**: one would sit exactly where the
titlebar's theme and search buttons are.

### Undo

There was none anywhere — line 4835 said so in a comment. One slot, not a
stack: you act, you take it back, you move on. Covers quest marks, task
delete, and clear-done.

The stored value is a **function that puts the old array back**, not a
replayed inverse. Replayed inverses are how a slip ends up restoring XP it
never had.

### The order holds

v63 sorted the moment a mark landed, so the list re-ordered under the thumb
that had just swiped it — a fast second swipe hit a different quest. The row
now holds its place for 700ms.

First attempt at this was wrong: freezing the sort showed the raw storage
order, which is a different jump. It freezes the **rendered** order.

### ctrl+k

Type a quest, tab, tool or open task. The area chips only filter by tag, so
finding one row among 29 meant scrolling and reading. Search button in the
titlebar for phones.

### XP sparkline

Fourteen days of net XP. The radar shows which areas you feed and the donut
shows the total; neither showed direction.

### Verified
672 unit, 102 regress, 11 gate, 8 cloud, 74 tools — 0 failed. Six new browser
tests, one of which proves the level toast does not intercept pointer events.

---

```
┌─ v63 ───────────────────────────────────────────────────────────┐
│  2026-10-21 · quests sort themselves, and the day starts at 3am   │
└─────────────────────────────────────────────────────────────────┘
```

### Two buttons and a mode, removed

The ✓ and ✗ buttons are gone. The row already swipes; a second way to do
the same thing two centimetres apart was competing with the gesture. The
manual reorder mode is gone for the same reason — order is now a property,
not a chore.

What replaces them is a **receipt**, not a control: a filled ✓ or ✗ chip
appears once the row has been answered. It is `pointer-events: none`, so it
cannot be tapped and cannot swallow a swipe that starts on it — both pinned
by tests.

### The order is the answer

Pending first (A–Z), then done (A–Z), then slipped (A–Z). Answer a quest and
it drops below the unanswered ones; slip one and it goes to the very bottom,
where it is impossible to miss.

**The sort is a view.** It returns a copy; the stored array keeps its own
order and a test asserts it is never rewritten.

### The day turns over at 03:00, not at midnight

One constant, `DAY_ROLLOVER_MINUTES = 180`, subtracted from the clock inside
`getISTDateString`. Every consumer — streaks, the seven-day strips, the daily
board, expense dates, "yesterday" labels — inherits it, because they all ask
that one function what day it is.

This replaces a second rule: the quest board used to roll over at the first
routine's start time (05:30), so "the day" began whenever the routine list
said. Two rules disagreed for three hours a night. Now there is one.

A quest finished at 01:30 belongs to the day you were up for. Nothing is a
"full reset" — histories, XP and levels are untouched; only the boundary moved.

### A real bug found on the way

Driving the swipe with a mouse showed it dying after ~15px with a
`pointercancel`. The cause was text selection: dragging across the row started
a selection and Chromium cancelled the pointer stream. `.quest-habit-card` now
has `user-select: none`. This was never a test artifact — it was the desktop
gesture failing intermittently.

**Verified:** 672 unit (20 suites), 96 browser regress, 11 gate, 8 cloud, 0
failed. Order, receipts, no-buttons and no-reorder all asserted in a seeded
390x844 page. Screenshot: `v63-quest.png`.

---

```
┌─ v62 ───────────────────────────────────────────────────────────┐
│  2026-10-20 · no gradients, measured rather than claimed         │
└─────────────────────────────────────────────────────────────────┘
```

### 18 declarations, 9 of them surfaces

The house rule has always been flat colour -- no gradients, no blur, no glass.
Grepping for `gradient` found 18 hits, but flattening all 18 would have broken
things that are not decoration.

**Flattened (9):**

| Where | Was | Now |
|---|---|---|
| `cardWash` | 3-stop hsla ramp | **deleted** -- no call sites since v43 |
| hero card | `160deg #171B21 → panel` | `var(--panel)` |
| timeline fill | `accent → #79C0FF` | `var(--accent)` |
| progress fill | `accent → #7BF0DD` | `var(--accent)` |
| xp fill | `#8B9CF7 → #B4C0FA` | `#8B9CF7` |
| header rule | `track → transparent` | `var(--track)` |
| app root (desktop) | 2 ambient radial blooms | removed; scanlines kept |
| theme swatch | 3-colour blend | 3 flat bands |

**Kept (9), with reasons:** 2 `mask-image` lines (the scroll edge fade has to
ramp or it isn't a fade), 6 `repeating-linear-gradient` 1px textures (the
Conky grid and scanlines -- a texture, not a ramp), and 1 `radial-gradient` on
`.screen-pulse`, the 1.1s level-up bloom, which is a light falloff and never
at rest.

The theme swatch was the only one worth redesigning rather than flattening: a
blend promises a colour the app never shows. It is now three equal flat bands
in the order the theme uses them (`bg`, `panel`, `accent`), 51px each.

**Dead code found on the way:** `cardWash` had exactly one reference -- its own
definition. v43 replaced it with `cardStateVars` and left it behind, carrying
the app's only multi-stop gradient for 19 versions. `gradientColor`,
`gradientHue`, `THEME_RAMP` and `hslToHex` are now a dead chain off the same
roots; **not** removed, because that is a bigger change than a colour sweep.

**Verified:** 664 unit, 189 browser (11 gate + 96 regress + 8 cloud + 74
tools), 0 failed. Computed-style scan across all six tabs leaves **one**
gradient: the scroll mask on Today. Desktop 1280px `.app-root` carries only
the two scanline textures. Mutation check: re-adding one gradient to
`.section-header` turned the new test red.

**A trap worth recording:** the first full browser run passed while testing a
*stale* `bundle.js` (13:47) against edited source (13:57). Green tests proved
nothing. Check mtimes before trusting a browser suite.

---

```
┌─ v61 ───────────────────────────────────────────────────────────┐
│  2026-10-20 · the tools grid, the last unstyled tab              │
└─────────────────────────────────────────────────────────────────┘
```

### A menu of four cards that all described themselves

The tools grid listed rngdle, expenses, pomodoro and ai captions, and every
card said only what it *could* do. Nothing said what it currently held. Each
card now carries one true line read from the device:

- `3 / 312 badges · 12 rolls`
- `₹450 this month`
- `25m focus · idle`, or `focus · 18m left` while a block is running

Read-only: nothing in the status path writes. A tool with nothing true to
report gets **no line at all** rather than a decorative one — `ai captions` has
no stored state, so it has no status, and a test asserts it does not invent
one. Unreadable JSON also produces silence rather than something wrong.

**Verified:** 664 unit, 187 browser (185 + 2), 0 failed. No console errors, no
horizontal overflow at 390x844. Screenshot with rngdle and expenses seeded.

---

```
┌─ v60 ───────────────────────────────────────────────────────────┐
│  2026-10-20 · tasks and vault, closing the polish pass           │
└─────────────────────────────────────────────────────────────────┘
```

### The tasks board could not say what was left on it

Three cards are drawn each day and each pays coins. The tab showed the note
about when the next draw arrives, but never whether anything was still
unclaimed, or how much. It now states `1 of 3 claimed today · 110 ◉ still on
the board` — computed from the same picks and done-list the cards render from,
so the two cannot disagree.

### The inventory knew how many times, never when

An item read `2× = 100 pts`, which made one done twice in 2024 identical to one
done twice last week. Rows now end with `yesterday`, `23d ago`, `3mo ago`, or
`never done`. That is the number you need to prune a list on evidence rather
than a hunch.

Dates are compared as **IST calendar-day strings**, never as elapsed
milliseconds: a task finished at 23:00 and again at 06:30 is "yesterday" to a
person, and a millisecond division calls it zero days. Tested against month
boundaries, year boundaries, a leap year, and 36.5 hours across midnight.

### The vault had nothing to say about storage

Every `localStorage` write in this app is wrapped in `try/catch`, deliberately,
so when a write starts failing the app degrades **silently** — and the one
screen you would look at had nothing on it. The vault now reports total bytes
used, a bar against the ~5 MB a browser gives one site, and an expandable
ranked list of every `tasksh.*` key.

It is read-only: a test asserts that expanding it leaves the set of
`localStorage` keys byte-identical. Sizes are an estimate at two bytes per
character, which is what a quota counts, and the panel says so.

**Also:** an early version of the storage subtitle read "about 0% of the ~5 MB"
at 9.4 KB, which reads as a broken widget rather than a small number. It now
says "under 1%".

**Verified:** 664 unit (649 + 15 in `store.test.mjs`), 185 browser, 0 failed.
Two mutations on the date logic — elapsed-time instead of calendar days, and a
newest-entry search replaced with "assume the list is sorted" — both turned the
suite red. No console errors, no horizontal overflow at 390x844.

---

```
┌─ v59 ───────────────────────────────────────────────────────────┐
│  2026-10-20 · the quest tab, second of the polish pass           │
└─────────────────────────────────────────────────────────────────┘
```

### A quest showed a streak number, not which days it held

`🔥4` says how long the run is; it does not say that Tuesday is the hole.
Every quest card now carries the last seven days as **three** states, not two:
cyan done, **red slipped**, empty track for a day with nothing recorded. The
third state matters here and does not on the routines tab — a paired quest's
whole point is the difference between "did not do it" and "did the opposite",
so those two must never look the same. Today is ringed.

### The radar had a shape but no words

Reading a polygon precisely at 5-12 axes on a phone is guesswork. The two
extremes are now named under it — `strongest Work · 120`, `weakest Health · 0`
— and the line is suppressed entirely when every axis is equal. On a fresh
profile every axis is zero, and "strongest work, weakest body" would be a lie
dressed as insight.

### The habits header states today's standing

`2 OF 6 DONE TODAY · 1 SLIPPED`, beside the reorder control rather than
replacing it.

### One line that had started to orphan

A long tag label pushed `🔥1 ❄️` onto its own row, leaving a lone snowflake
under a habit name. The streak and its freeze are now one non-breaking token.

### The swipe tests were measuring page height, not the gesture

Adding a strip to every card made the quest tab taller, and the first test card
slipped below the 844px fold. `boundingBox()` happily returns coordinates below
the viewport, so the synthetic swipe landed on empty space — and the left-swipe
test then failed for a reason that had nothing to do with swiping. Two causes:

1. The swipe helper now scrolls the card into view and starts the drag from the
   card's **body centre** rather than its outermost 18px.
2. Starting at the extreme right edge put the pointer on the **achievement
   toast's dismiss button** — the one part of that toast that still accepts
   pointers (the body has been `pointer-events: none` since v52).

**Known limitation, measured and not fixed:** while a toast is up, its 26x26
dismiss button sits in the bottom-right, which is where a right-to-left swipe
begins if you start it at the card's edge. It lasts 4.2 seconds. A test now pins
the toast body at `pointer-events: none` and the button at `auto`, so that
blocking area cannot silently grow. Fixing the overlap properly means moving or
rethinking the toast, which was not asked for and is not worth doing blind.

**Verified:** 649 unit, 182 browser, 0 failed. No console errors, no horizontal
overflow at 390x844. Screenshots at 390x844 with the strip in all three states.

---

```
┌─ v58 ───────────────────────────────────────────────────────────┐
│  2026-10-20 · the landing tab, first of the polish pass          │
└─────────────────────────────────────────────────────────────────┘
```

### The landing tab could say what was happening, not how much was left

Today opened with `HAPPENING NOW`, the activity heatmap, open tasks and
affordable rewards. It could never answer the only question worth asking at
18:30: how much of today is actually done. A **day rack** now sits at the top:
one pip per routine scheduled today plus the three drawn quests, filled means
done, with `n of m done · k left` beside it.

Pips are discrete rather than a percentage bar because the count is small and
exact — `3 of 9` is more useful than `34%` — and one pip is narrower for
quests so the two kinds are told apart without a legend.

### The rack's first total moved, which made it not a counter

The first version counted only routines that were done or not yet finished.
Marking a routine that had already gone by then made the **total** grow, so one
tap read as `1/8` becoming `2/9`. Caught by the regression test asserting the
pip count matches the stated total. The denominator is now the whole day —
every routine scheduled today, every quest today — so completing something
moves the filled pips and never the total.

### The last card on a list stopped dead at the screen edge

A row cut off by the viewport ended in a hard line, which reads as a clipped
bug rather than "there is more below". The scroll container now fades its
bottom 26px — and only while there is something to scroll to. A
`useScrollFade` hook watches the container and removes the mask at the end of
the list, so the last card is never dimmed for no reason. Verified by computed
style: `linear-gradient(...)` at the top of a long list, `none` at the bottom.

### Also

- The spotlight card carries the same seven-day dot strip the routine cards
  got in v55, so the landing tab can show whether the routine in front of you
  is actually holding — `1/7` in cyan once there is something to show.
- `OPEN TASKS` states how many quests are left instead of leaving you to count.
- `last7Days()` extracted: v55 inlined the seven-day rule inside
  `RoutinesCard`, and Today needed the same thing. Two copies of a date rule
  is how two tabs end up disagreeing about what yesterday was.

**Verified:** 649 unit, 175 browser (171 + 3 new rack/fade tests + the existing
suite), no console errors, no horizontal overflow at 390x844 / 820x1180 /
1440x900. `npm test` 649 passed, 0 failed.

---

```
┌─ v57 ───────────────────────────────────────────────────────────┐
│  2026-10-20 · roll slots + 19 badges + calm mode                 │
└─────────────────────────────────────────────────────────────────┘
```

### Roll slots — more panels, one winner, and the payout stays honest

Asked for as "one roll can roll 2 numbers, you can buy more and more number
slots". This is best-of-N, not pay-all-N: **every panel draws its own ordinary
number and every panel is shown, but only the highest-EP panel is the roll and
only that one is paid.** Each individual draw therefore stays a flat
1-in-1,000,001, which is the only reason the badge counts and every EP figure
derived from them remain true.

Measured by sweeping all 1,000,001 numbers, expected EP per roll:

| panels | expected EP | x |
|---|---|---|
| 1 | 29,247 | 1.00 |
| 2 | 50,811 | 1.74 |
| 3 | 70,554 | 2.41 |
| 4 | 89,230 | 3.05 |
| 5 | 107,161 | 3.66 |
| 6 | 124,525 | 4.26 |

A pay-every-panel design would have been 6x, which is why it was not built: at
6x every other price in the shop, the rebirth ladder and the offline vault
become meaningless in a single purchase. Prices sit at roughly 59 rolls of the
income each rung buys, so payback is flat up the ladder instead of the last
rung being a wall.

### Slots nearly ate the skill budget

`RNGI_SKILL_MAX_DRAWS` (6) caps the draws one press may take, and the slots
draw from the same engine. Left alone, buying slots would have silently spent
an armed Double Vision's draws. `RNGI_MAX_SLOTS` is now its own cap, and a
test asserts 2 skill draws + 3 panels = 5 draws.

### Calm mode was a promise the app was not keeping

Measured before this release: `--calm` was set on the root at `app.jsx:1172`
and **read by nothing in the stylesheet**, and `--motion-scale` appeared in
exactly six places, all of them `.pet-anim`. The comment above `.calm-mode`
claimed it "slows everything". It slowed the pet. `.calm-mode` now disables
the roll, slot, chip and race animations too — and since all of that is
presentation, muting it cannot change a number, a badge, an EP or a band.

### Three badges the suite refused to let through

19 originals added, 58 -> 77, catalogue 293 -> **312**. Every count swept, EP
from the official formula. The suite rejected three:

- `THRICE` was tiered `common` at 13.8% — common means above 25%.
- `PRIME_SUM` at 24.94%, also under the common floor.
- `ZERO_FREE` fired on 59.8% of rolls, past the noise ceiling of 55%, and was
  replaced with `ZERO_PAIR` at 7.0%.

### Two bugs in this release's own first build, found on screenshots

1. Six panels wrapped 5 + 1 and left an orphan panel that read as a mistake.
   Fixed with an explicit grid — two side by side, three and up in a block of
   at most three columns.
2. When a hidden luck draw beat every panel nothing was marked kept and the
   line read "slot 0 of 6". It now reads "a hidden draw beat every slot".

### And one build failure worth recording

The calm-mode CSS comment contained backticks, which terminate the `<style>`
template literal — bug B6 exactly. The build failed loudly, as it should; the
comment was rewritten and a backtick count is now part of the release check.

**Verified:** 649 unit (629 + 20), 174 browser (171 + 3), no console errors, no
horizontal overflow at 390x844 / 430x932 / 820x1180 / 1440x900. Four mutations
— payout, draw independence, engine clamp, panel cap — all turned the suite
red; one of my own tests was found vacuous by that process and rewritten.

---

```
┌─ v30 ───────────────────────────────────────────────────────────┐
│  2026-08-02 · audit release                                     │
└─────────────────────────────────────────────────────────────────┘
```

### GitHub Models removed — it was retired three days before v29 shipped

GitHub retired Models entirely on **2026-07-30**. v29 shipped support for it on
2026-08-02. Every request now returns:

```
HTTP/2 410  {"code":"github_models_retirement_brownout"}
```

This is the cost of the gap flagged in v29's handoff: *no real API call had
ever been made to the four new providers.* All four were tested against a
stubbed `fetch`, which proved the routing and proved nothing about the
endpoints. A single unauthenticated curl would have caught it.

### The 410 halted the entire key pool

Worse than a dead provider. Measured against the live worker before the fix:

```
pool = [ghp_dead, gsk_fake, AIza_fake]  → 502, stopped at GitHub
pool = [gsk_fake, AIza_fake]            → 401, tried both keys
```

`withKeyPool` treats 429 and 401/403 as key problems and rotates. Anything else
hit `return res` — "a real error, not a key problem, don't burn the pool". 410
is none of those, so **one retired provider took down seven working ones.**
`callOpenAICompatible`'s model fallback missed it the same way: `modelGone`
only matched 404.

Both now treat 404 **and** 410 as "this endpoint is gone" and keep going. The
lesson is the general one: a status meaning *permanently gone* must never be
handled as a transport error.

### Life-areas radar told three lies

Found by running real exported data through the chart rather than reading it.

1. **Negative areas were invisible.** `Math.max(0, …)` clamped every axis, so a
   net **−280** area rendered identically to one never started. Values are no
   longer clamped; deficits plot *inside* a dashed zero ring, with a red label
   and a hollow dot. Sign is now readable from the shape, not just the colour.
2. **The scale self-normalised.** `maxValue` existed but was never passed, so
   the largest axis always touched the rim — logging more of your strongest
   habit visually *shrank* everything else. One computed ceiling now covers
   both modes.
3. **Untagged XP vanished silently.** Habits with no `sub` are counted by the
   4-area view and dropped by the tag view, so the same data totalled
   differently with no explanation. The gap is now stated under the chart.

Plus the reported layout bug: `.radar-card` was `display:flex` with no
`flex-direction`, so the control strip became a squeezed sidebar overlapping
the plot instead of a row above it.

### A second first-run overlay, same shape as v29's

v29 fixed the LEVEL UP overlay firing for a level the user never earned. The
**pet evolution** overlay had the identical bug and was missed because only the
level path was audited: a fresh pet records `stage: 0`, so restoring a backup
whose XP implies a later form looked like an evolution and threw a full-screen
backdrop that intercepted every click.

Found the same way as the v29 one — it blocked an automated click. Note the
seed profile does *not* trigger it; only a restored backup does, which is
exactly what a user does after clearing site data to pick up a new build.

The first attempted fix was wrong and the test proved it: re-reading
`localStorage` inside the effect always looked like a returning user, because
the persist effect had already written. First-run state is now captured in a
ref at init.

### Version badge

A quiet `v30` next to the title, read from the **live service worker cache** at
runtime — never a constant. A stale bundle carries a stale constant and would
lie at exactly the moment the truth is needed. Two separate diagnoses this
cycle were spent establishing which build a screenshot came from; a laptop
turned out to be running v26 while the site served v29.

### The test suite is now actually in the repo

`npm test` referenced five files that had **never been committed on any
branch** — `--diff-filter=A` across `--all` found nothing. A clean clone could
not run a single test.

Same shape as the build-path bug v29 fixed. That one was *a command nobody
runs*; this was *a command nobody could run*.

**84 tests**, all committed, all verified to fail when their fix is reverted:

| Suite | Count | Covers |
|---|---|---|
| `keydetect.test.mjs` | 21 | detection, masking, client↔worker agreement, XP/level maths |
| `worker/providers.test.mjs` | 16 | routing, `mistral:` tag, table integrity, reset clocks |
| `worker/callshape.test.mjs` | 17 | request shape, token caps, JSON retry, 410 fallback, pool |
| `gate.spec.mjs` | 11 | first run, both overlays, version badge, key gate |
| `regress.spec.mjs` | 19 | 6 tabs, CRUD, XP, radar geometry, export, offline, 4 viewports |

The unit suites read the source and eval a brace-matched slice (`lift()`)
rather than importing, because the worker uses Cloudflare globals and the app
is JSX. The v29 extractor terminated each match at the first `\n};`, which for
a one-line declaration swallowed the rest of the file; it now brace-matches and
skips strings and comments.

Every test above was checked by reverting its fix and confirming it goes red.
A test that has never failed has never been shown to test anything.

### Also

- **Three `setTimeout`s leaked.** The composer shake in Routines, Vault Habits
  and Projects each set state 420ms later with no `clearTimeout`, so switching
  tabs mid-animation set state on an unmounted component, and rapid submits
  stacked timers that cut each other short. Replaced with one `useFlash()` hook
  that clears on re-trigger and unmount.
- **Two delete animations leaked** the same way, and could fire `onDelete`
  against an id that no longer existed.
- **Tab bar is a real `role="tablist"`** with `aria-selected`, so a screen
  reader announces "tab 3 of 6, selected" instead of six unrelated buttons.

### Still not verified

**No real API call has been made to Cerebras, NVIDIA or Mistral.** GitHub was
the one that got caught because it failed *unauthenticated*. The others need a
real key to disprove. What was checked this cycle:

- NVIDIA — both model IDs confirmed present in its public `/v1/models` (102
  models, no auth required)
- Cerebras — endpoint reachable (`403 Not authenticated`); docs confirm
  `gpt-oss-120b` is the only production model
- Mistral — endpoint reachable (`401 Unauthorized`); the **fallback**
  `open-mistral-nemo` was listed for retirement 2026-07-31, though the primary
  `mistral-small-latest` is an alias and self-updates

Reachable is not working. A 401 from the right host proves DNS and a path, not
a successful completion.

---

## Changelog

**2026-10-20 — `tasksh-v91`**

He said "u did nothing" for the third time about the same notification bug, and
he was right. Two of the three faults were not in the code I was fixing.

- **The app was not running the code I shipped.** The v79 in-app updater
  downloads `bundle.js` into app storage and the WebView serves that file in
  preference to the copy inside the APK. Nothing compared the two, so a bundle
  downloaded once stayed in place forever: installing 5.36.0 replaced the
  *shell*, and the WebView went on loading the weeks-old bundle it already had.
  His header said 5.36.0 and the code executing was pre-v87 -- which is exactly
  what the screenshots showed: cards whose body was the word `routine`, the
  wording v87 deleted, wearing an icon v89 replaced. Every fix after that
  download landed in a file the phone never loaded. So: `BundlePlugin` can now
  read the version a downloaded file carries, and `dropStaleBundle()` runs
  FIRST at boot and deletes any downloaded bundle that is not strictly newer
  than the running app. It reloads once onto the shipped copy -- once, with a
  stored budget, because a reload from before React mounts can otherwise loop,
  and a stale bundle that will not delete needs to be reported, not chased.

- **The badge was blank inside the APK**, because it read the service-worker
  cache and a WebView has none. A blank badge is how a phone ran old code with
  nothing on screen disagreeing. It now states the running build.

- **The sweep ran once per version, behind the notification switch.** Alarms
  armed by a build before v87 were never touched, and a repeating alarm keeps
  the payload it was armed with. It now runs on every launch, unconditionally,
  before anything is scheduled -- being switched off must not mean "leave old
  alarms armed".

- **A routine listed twice at one minute is one routine.** `foldByTime()` now
  drops an identical name in the same slot as well as folding different names
  into `a · b`, because his duplicate was the same routine, not two.

Verified in a browser against a fake native bridge: stale bundle 5.31.0 →
`bundleClear` called, no reload loop, sweep dispatched; newer bundle 9.99.0 →
kept and loaded; no bundle → nothing to do. The full suite passes (widget 64,
native 45, notif 18 with his shade replayed).

**2026-10-20 — `tasksh-v90`**

Three faults, two screenshots.

- **The level-up panel covered the whole screen.** The toast is pinned with
  `top: 14px`, and a later "content must not run under the floating dock" rule
  also gave `.lvl-toast` a `bottom: 84px`. A fixed box with both edges set and
  `height: auto` does not pick one: it stretches to span them. That is the
  screenshot -- a full-height dark panel with `LEVEL UP` floating in the middle
  of it. The dock rule now only lifts the two toasts that actually live at the
  bottom (`.toast-stack`, `.ach-toast`), and the level-up toast states
  `height: auto; max-height: 74px` so a future stray edge cannot inflate it
  again. Measured after the fix: 58px tall at `top: 14px` on a 390x844 screen.

- **It runs cyan into red**, as asked: a 100deg gradient across the fill, a
  masked 1px ring in the same two colours (a `border-image` cannot be rounded),
  and the level number itself clipped to the gradient.

- **"Free period" arrived twice.** Every routine got its own alarm id, so two
  rows starting at 18:13 produced two alarms for the same minute -- the second
  card looks like a duplicate of the first because it is one moment being
  announced twice. Alarms are now folded by `foldByTime()` before anything is
  scheduled, and the id is derived from the TIME (`timeAlarmId`), not from the
  row, so a direct call cannot stack two either. Two rows that share a minute
  produce one card: `Free period · 2 routines`, or `a · b` when the names
  differ. Four of his rows now make three alarms.

- **"Rice / creative projects" arrived at all.** That is not a routine in his
  list: it is an alarm armed by an older build for a row that has since been
  renamed or deleted. It is waiting in the OS, it is in no list the app holds,
  so cancelling by id can never name it. `sweepAlarms()` asks the OS what it is
  holding and cancels everything that is not the night check or the test ping;
  it runs once per version on first launch, right beside the v87 tray clear.

- **The notification icon is his drawing** (v89): the window-with-three-dots
  and the big tick, traced from the PNG he sent rather than redrawn, because a
  hand-fit put the tick's vertex a third of a unit low and its long arm three
  degrees off.

Verified: `notif.test.mjs` now runs his shade for real against a fake plugin --
six rows with two sharing 18:13 plus a phantom pending alarm -- and asserts one
card per minute, the shared minute naming both rows, the phantom unscheduled,
the sweep killing it and sparing the night check. `widget.test.mjs` pins the
CSS fault so the `bottom` cannot come back. All 27 suites pass.

**2026-10-20 — `tasksh-v89`**

He sent the notification icon he wanted and one line: use this as apps
notification icon. The old icon was a redrawn square -- a frame, three dots and
a thick stroke tick, assembled by hand.

- **It is traced, not redrawn.** His file is 417x420 px, so 24 units at 17.4 px
  per unit. Hand-fitting the tick to that measurement produced a vertex a third
  of a unit low and a long arm three degrees off: close enough to look like the
  icon was rendered badly rather than to look like his drawing. The artwork was
  therefore traced (marching-squares at 32x, corners kept, curve-fit to 2206
  characters) and the whole trace is checked against his PNG at 90% IoU before
  it went in. Eight subpaths: outer boundary, the hole that makes the frame a
  frame, the title-bar panel, the inside of the tick, the dot band and the
  three dots.

- **One path with `evenOdd`, white, no stroke.** Android draws a `smallIcon` as
  an alpha mask -- the colour is thrown away and the opaque shape is tinted --
  so a single white fill is what it wants. A stroke would be an outline of an
  outline, and without `evenOdd` the frame and the title bar fill solid.

- **The shade is emptied once on this upgrade.** A notification keeps the icon
  it was born with, so every routine alarm already sitting in his tray would
  have kept showing the old icon and looked like the change had failed. That is
  the v87 lesson, and the once-per-version tray clear already handles it --
  clearing the tray, not cancelling alarms, is the only thing that can.

Verified: the vector was rasterised out of the shipped XML at 24, 48 and 72px
over the shade colour; the dots and the tick hold and the frame stays a frame.
`native.test.mjs` now pins the trace (one path, eight subpaths, every
coordinate inside 24 units, margins of at least 0.3) instead of the old
five-path drawing. `npm test` is clean.

**2026-10-20 — `tasksh-v88`**

Six changes he asked for in one release, each one its own step. Nothing here
was inferred: the dock shape, the white widget, and the year of squares were
all his calls.

- **The glass came off the nav bar.** 5.31.0 wrapped the floating dock in a
  blurred, rimmed, sheened pane. The dock shape stays — `margin: 0 10px`,
  radius 22, hovering over the content — but the fill is now `var(--panel)`
  with a plain `var(--track)` border, the active tab is a `var(--track)` pill,
  and there is no `backdrop-filter` anywhere on it. The `::before`/`::after`
  layers that made the rim and the sheen are set to `content: none`, so the
  old rule cannot leak back in through a theme.

- **The grey wash is gone from the cards.** 5.31.0 mixed every card surface 4%
  white so lists would read as raised. He called it a grey shade, and on the
  dark terminal it turned near-black panels muddy. Cards are `var(--panel)`,
  full stop; the test asserting no `color-mix()` in that block is what keeps
  the next tidy-up from reintroducing it.

- **The widget shows four things, on white.** It was a blue panel with a quest
  list under it. Now it is a translucent white pane (`#8CFFFFFF` to
  `#66FFFFFF`, 1dp white rim) with dark text: the state line, the routine
  name, the start time and length, the next routine, one progress bar, and a
  corner count of what is done. The progress bar is the elapsed share of the
  CURRENT routine, so it moves while you are inside one instead of sitting at
  zero all day. The "next" routine is resolved in `widgetModel()` as
  `afterLabel`/`afterTime12` rather than searched for in Java, because a second
  place deciding what comes next is how the widget and the app start
  disagreeing. `attachQuests` is deleted outright.

- **App limits are gone.** The card, the screen, `AppLimitsRow`, `limitsStatus`
  and all twenty `.limits-*` rules were removed. It was, in his words, utterly
  useless: it reported what other apps were set to on a phone whose limits he
  had already set there. Its slot in the tools grid is taken by the new tool.

- **Memory motivation.** A textarea for a note or a quote to your future self,
  up to 600 characters; saved entries keep `{ id, at, text }` in
  `localStorage "tasksh.memory.v1"` and are listed newest first, with the date
  and time they were written, deleted on the second tap like everything else in
  the app. Under the list is the year: **365 squares**, one per day, lit on the
  days a message exists. A day is decided by `memoryDay()`, which uses the same
  03:00 IST rollover as `getISTDateString()`, so a note written at 1am belongs
  to the night you were still awake for and the lit square never lands a day
  off. A full year rather than a month grid because the question is "am I
  keeping this up", and thirty days cannot answer it.

Verified: `npm test` clean across all suites, `widget` 59, `native` 45,
`sight` 38; the tool was driven in a real browser (two messages written, two
squares lit, count label `1 day`), the widget render was checked over a
wallpaper, and the app builds and packages.

**2026-10-20 — `tasksh-v87`**

His shade showed two routines he does not have, wearing the colourful launcher
icon, at 6:15pm. Four separate faults, all in the notification path.

- **The routine alarms had no `smallIcon` at all.** `scheduleNight` set it;
  `scheduleAll` and `scheduleRoutine` never did. Without it Android falls back
  to the app's launcher icon -- the black square with the colourful tick in his
  screenshot. There is now ONE function that builds a routine alarm, and it
  sets the tick.

- **A notification keeps the icon it was born with.** So even after the tick
  shipped, every card delivered by an older build still wore the old icon.
  Cancelling pending alarms cannot touch delivered ones. `clearRoutineAlarms`
  now empties the shade as well as the queue, and the app clears the whole tray
  once per version on first launch.

- **Nothing re-ran the sweep.** `nativeShell()` is null on the first render --
  the bridge is injected after the WebView loads -- so the effect returned
  early, and because it only depended on the routine list, it never tried
  again. On a phone where the list did not change, a deleted routine could ring
  for days. Scheduling is now a RECONCILIATION: it waits for the bridge, runs
  on boot, on resume, and after edits, and is idempotent.

- **The body said "routine".** It now says the time and the length --
  `9:30 PM · 10 min` -- because that is the thing you want to know when it fires.

New suite `notif.test.mjs` runs the real bridge against a fake plugin and
asserts the state the phone is left holding: the dead routine's alarm is gone,
its delivered card is gone, the night check survives, exactly one alarm per
live routine exists, each carries the tick, and no body is the word "routine".
Eight checks, and they test behaviour rather than source text.

Tests: **27 suites / 903 unit** (`widget` 55 -> 61, `notif` 8 new), browser
**230**.

---

**2026-10-20 — `tasksh-v86`**

He could not tell whether an update had gone through, which is a fair thing to
be unsure about in an app that updates itself in the background.

- **Settings now lists every shipped version**, newest first, with the date,
  a one-line title and the full list of what changed -- tappable to expand.

- **It also says what this phone knows.** The running version is marked
  "you are here". Anything this device has genuinely run gets a "first ran
  4h ago" stamp, written once, on first launch of that version, and never
  overwritten -- so it is a fact about the phone, not about the release.

- **"Not installed" is only said when it is true.** Versions older than the
  running build read "ran before logging", because they did run; there simply
  was no log yet to write the time down. A naive version of this card printed
  "not on this phone" against builds he had been using for days, which is
  worse than showing nothing.

- The card also shows the build the service worker cache actually reports, so
  a bundle that failed to replace itself cannot hide behind its own constant.

Tests: **26 suites / 897 unit** (`widget` 52 -> 55). The log has a test that
fails if its entries ever stop being newest-first, and one that fails if
"ran before logging" is replaced by a false negative.

---

**2026-10-20 — `tasksh-v85`**

Three complaints, and two of them were real defects rather than looks.

- **The widget was hours behind because nothing ever recomputed the clock.**
  The app pushed ONE chosen routine with absolute start and end times. The
  widget's alarm redrew every minute but re-read that frozen snapshot, so
  "2h 10m left" only moved when the app was opened again -- the five-hour lag.
  Now the whole day is pushed as a schedule, and the phone derives the state
  itself on every redraw: a window that has passed stops being "now", the next
  unchecked routine becomes it, and a model pushed today stays usable all day
  instead of being thrown away 36 hours later mid-afternoon.

- **The bell rang for "Anime / wind down", a routine he does not have.** That
  is seed data, and it was scheduled because turning notifications on
  scheduled whatever the list held at that moment -- then never reconciled
  again. Two bugs underneath: deleting a routine never cancelled its alarm,
  and the off switch called `n.cancelRoutine`, which the bridge has never
  exposed, so "off" left everything armed. Now `resyncRoutines` sweeps what
  the OS actually holds and schedules only what the list holds, on every edit,
  and the off switch talks to the sweep.

- **The bell icon is drawn for the size it is shown at.** It is masked to about
  18dp, so a 2dp frame and three small dots became mush. Rebuilt centred, with
  a 1.5dp frame and a stroked tick, and rendered at 18dp to check it reads
  before shipping.

- **The navigation is a floating glass dock.** It was a flush, square, opaque
  footer -- the most web-page thing on the screen. It now floats 10px clear of
  the edges with a 22px radius, a translucent pane, a 1px rim, a top sheen and
  a shadow so it sits above the content. The selected tab is a raised glass
  pill; the old underline puck and the sweeping tick are retired. Blur is
  layered rather than relied on, because WebView support for `backdrop-filter`
  is inconsistent and a dock that only looks like glass on some phones is
  worse than one that never claims to.

- **App-wide polish:** one card radius (12px), one gutter (16px), section
  headers that close their group with a rule, a press state on every tappable
  row, and equal-height tool tiles so the grid cannot leave a ragged hole.

Tests: **26 suites / 891 unit** (`widget` 51 -> 52, `native` 42), browser
**230**. The widget lag and the phantom alarm each have a test that fails if
the old behaviour returns.

---

**2026-10-20 — `tasksh-v84`**

Three things from one message: the cloud did not carry the seven-day dots,
the widget looked bad, and the bell icon was wrong.

- **The backup carried the dots. The restore did not wait for itself.** Every
  key was already in the snapshot -- routines, quests and habits each keep a
  `history` array of day marks. `applyRestore` wrote them all and then waited
  **700 ms** before reloading, and in those 700 ms the screens that were still
  mounted ran their save effects against the state they loaded on, and wrote
  the empty version back over the restore. That is the blank he saw. It now
  writes, reads **every key back and compares its length** (`verifyRestore`),
  and reloads with `location.replace()` **at once** -- nothing is left alive to
  disagree. If a key does not stick it says which one instead of reloading.

- **Storage states its ceiling, and its contents.** A `STORAGE` meter lists the
  eight largest `tasksh.*` keys by real byte size (`new Blob([v]).size`, not a
  character count) against the **5,000,000-byte per-site `localStorage`
  limit** -- the browser's limit, not the cloud's; the encrypted cloud blob is
  a separate budget. A `LAST-RESTORE` card then reports how many keys came back
  and how many day marks they carry, so "it came back blank" is a number, not
  an impression.

- **The widget is one pane of frosted glass, and nothing scrolls.** The quest
  list was a `ListView` filled by a `RemoteViewsService` -- a **second refresh
  path**, running at the launcher's pace while the provider rewrote the
  headline. Two writers, one screen: that is the glitching. The list, the
  service, its manifest entry, its row layout and the fill-in intent template
  are all deleted; the count of what is left is corner text (`done/total · Nq`).
  The pane is translucent `#B8F2F5F7` white with a rim, frost faked in layers
  because `RemoteViews` has **no blur**. Two tap targets, both meaningful: the
  tick completes, everything else opens the app, and the tick is hidden only
  when there is no model to complete against.

- **The bell icon is a tick with three dots in a square frame.** A 24x24
  vector: a square outline drawn as a frame with its middle cut out, three dots
  across the top left, one tick. Android draws a small notification icon as a
  **mask** -- alpha only, colour ignored -- so it is solid white on nothing.

Tests: **26 suites / 885 unit** (`widget` 46 -> 51, `native` 36 -> 42). Two
old tests failed honestly, because they asserted the scrollable list and the
700 ms reload that this version deletes; they were replaced, not loosened.

---

**2026-11-24 — `tasksh-v83`**

His screenshot showed app limits working — usage access ✓, draw over apps ✓,
YouTube 0/90 min, watching — and above it, a message about browsers. Two
different bugs wearing one screenshot.

- **The bell was asking the browser to do the app's job.** In the Android shell
  there is no `PushManager`, so `subscribeToPush` threw *"Push notifications
  aren't supported in this browser"* — technically true inside a WebView, and
  useless, because the app can schedule notifications itself. The native path
  now runs first: ask the OS for permission, schedule every routine with
  `LocalNotifications`, then **read back what the OS actually holds** and report
  that count. A number that came from the phone is worth more than a promise.

- **App limits got the picker it deserved.** A text box asking you to type a
  package name was the worst part of the feature. Now: **add an app** opens a
  scrollable list of every installed app **with its real icon**, searchable,
  with apps that already have a limit marked. Icons come from the OS
  (`getApplicationIcon`), are drawn to a small PNG and cross the bridge as data
  URIs — one call, one list, no custom URI scheme.

- **Any number of minutes, not five presets.** 15/30/45/60/90 are still one tap;
  `custom` opens a field that takes 1 to 1440.

- **Adding a limit turns the watcher on**, and the panel says *watching* when it
  is, because a saved rule with a stopped service is the worst kind of silence.

Tests: **26 suites / 878 unit** (`widget` 41 → 46, `native` 39 → 41), browser
**230**. One of the new tests failed on its first run because my own comment
contained the phrase it was forbidding — the test was right.

---

**2026-11-24 — `tasksh-v82`**

Two things from using v81 on the phone.

- **App limits moved from the vault into TOOLS**, as a card in the grid with its
  own screen and a back button, matching every other tool. The vault row is
  gone rather than duplicated: two copies of a settings panel is two places to
  keep in sync.

- **It stopped telling an app user that it only works in a browser.** The panel
  decided that from `nativeShell()` alone, and a bridge that was one microtask
  late — or absent — was indistinguishable from Safari. Now it retries six
  times before concluding anything, and when it does give up it says which of
  the two it is: *"you are in the app, but its bridge is not answering"* versus
  *"a browser cannot see other apps"*. There is a **copy diagnostic** button
  that prints the bridge's own health, because "it doesn't work" is not
  something I can debug.

- **The bridge now leaves a trace when it fails to install**, and reports which
  plugins it carries. Silence was the actual bug: `window.taskshNative` simply
  never appearing looks exactly like the website.

- **Adding a limit turns the watcher on.** Choosing an app and a number of
  minutes used to save a rule with the service still stopped, which reads as
  "nothing happens".

Tests: **26 suites / 873 unit** (`widget` 38 → 41: the card is in tools, the
panel retries, the bridge reports its own failure), browser **230**.

---

**2026-11-24 — `tasksh-v81`**

Three things he asked for, and one of them needed a correction before it could
be built honestly.

- **The widget's quest list scrolls, and ticking a row ticks the quest.** A
  `ListView` in a widget cannot be filled by the widget: the launcher asks a
  `RemoteViewsService` for rows whenever it likes. So `WidgetQuestService`
  builds them from the same pushed model, each row carrying a fill-in intent,
  and `CompleteReceiver` routes the tap back as `kind: "quest"` so a quest
  completion can never be mistaken for a routine with the same id. The app
  drains both kinds through one add-only queue.

- **Liquid blue glass, and an honest note about the animation he asked for.**
  `RemoteViews` has no animator and `ViewFlipper` fails to inflate inside a
  widget — both were tried and rejected by the test that pins the view set.
  What ships is the launcher's own update transition plus a genuine glass
  treatment: a diagonal blue-black sheen, a blue-white rim, an offset second
  rim for the light on the top edge, and a radial blue glow bleeding from the
  top left. Four cheap shapes, no blur, and it reads as depth.

- **App limits: "use YouTube 40 minutes and it closes until tomorrow."** This
  needed saying plainly first — Android does not let an ordinary app
  force-stop another one. What is possible, and now built: `UsageStats` says
  what is in front and for how long; a foreground service polls every 15
  seconds; when a limit is passed it raises a full-screen wall
  (`BlockWallActivity`) and sends the phone home. The wall is dismissible only
  by leaving, never by tapping through it. Limits reset at the same **03:00**
  the rest of the app uses, not at midnight.

- **Permissions are named, not assumed.** Usage Access and "draw over other
  apps" have no in-app dialog, so the settings panel shows exactly which are
  missing and opens the right settings page for each, including the Android 13
  "allow restricted settings" path for sideloaded apps.

- **The widget is 4x3 now**, not 4x2: the quest list needs room to be a list.

Tests: **26 suites / 867 unit** (`widget` 34 → 38 with the board-to-rows and
quest-routing rules, `native` 35 → 39 with the RemoteViewsService, the
"No force-stop" assertion and the permission declarations), browser **230**.
The two guards that caught the most this round were the XML comment scanner and
the RemoteViews view allow-list — both flagged my own new code, not old code.

Honest limits: the blocker has never run against a real Usage Access grant, and
sideloaded apps need "allow restricted settings" before those toggles work.

---

**2026-11-24 — `tasksh-v80`**

A screenshot from his home screen, and three real bugs in it.

- **The countdown was being swallowed by "done today".** `widgetHeadline`
  tested "already ticked" *before* the state, so a routine you were standing
  inside printed `done today` and no time at all — the widget's entire purpose,
  gone. The state is now decided first, and "done" became an adjective rather
  than a replacement: `done · 35m left to go` instead of `done today`, and
  `now · 25m left` for the routine you are in.

- **`18:40` was hardcoded 24-hour.** The widget now prints **12-hour, always**
  — `6:40 PM`. The model carries a pre-formatted `time12`, AND the Java side
  formats it independently, so neither path can regress to 24-hour without
  `widget.test.mjs` failing on `00:00 → 12:00 AM`, `12:00 → 12:00 PM`,
  `18:40 → 6:40 PM`.

- **Clicking did nothing, because there was nothing to click.** The tick was
  `View.GONE` whenever the routine was already ticked, and the panel itself had
  no click handler at all. Now the tick is always visible and always tappable,
  and the whole panel opens the app. Neither does anything destructive on a
  repeat press: the queue is add-only and the app de-duplicates by day.

- **It also stops offering work you have finished.** The "next" routine was
  simply the next one on the clock, so a ticked routine kept being offered.
  It is now the next one *still to do*.

- **Redesigned for the cell it actually occupies — 4x2.** The countdown is the
  biggest thing on the widget, then the routine, then clock and length, then a
  thin day-progress bar, with a round tick button bottom-right. `widget_info`
  now asks the launcher for exactly 4 cells wide and 2 tall
  (`targetCellWidth=4`, `targetCellHeight=2`, `250dp x 110dp`) and ships a
  `previewLayout` so the picker shows the real thing.

- **The look, as far as a widget is allowed to have one.** A night-blue plate
  with a soft vertical fall, a teal hairline, an inner highlight along the top
  edge, 22dp corners, and a hand-drawn tick instead of a platform drawable that
  changes shape on every OEM skin. There is still no blur available to a widget.

Tests: **26 suites / 855 unit** (`widget` 29 → 34, `native` 32 → 35), browser
**230** unchanged. This is the first version whose fixes came from a real
device rather than a spec.

---

**2026-10-20 — `tasksh-v79`**

Two things he asked for: somewhere permanent to download from, and a way to
stop reinstalling for every change.

- **The app can now update itself, and the number is 1.1 MB instead of 3.5.**
  The APK is a shell; the app is `bundle.js`. The shell now keeps a copy of
  `bundle.js` in its own private storage and serves *that* in place of the one
  inside the APK when it exists, through `WebViewAssetLoader` — same origin,
  same files, same storage, only the app code differs. So a release that only
  touches app code is: tap `update app` → 1.1 MB downloads → tap `reopen now`.
  No install dialog, no file manager, no uninstall.

- **Four guards, because a bad bundle is an app that will not start.** The
  download is discarded unless it is HTTP 200, at least 200 KB, exactly the
  size the feed promised, plain JavaScript at the head, and matching the
  SHA-256 in the feed. It is written to `bundle.js.part` and renamed into place
  only after the last byte, so a dropped connection leaves nothing behind. The
  shipped copy is never deleted — `bundleClear()` goes back to it, and deleting
  the file is enough to fall back.

- **The APK still exists for real shell changes, and now lives on Releases.**
  `github.com/Chandansharamcs/To-do_app/releases` gets a tagged release per
  version with `tasksh-5.25.0.apk` attached and the changelog section as notes.
  That link never expires, needs no login, and is the one to bookmark. The pill
  says which of the two it is: `v5.25.0 available → update app` (bundle) versus
  `v5.25.0 needs a reinstall → get apk` (shell).

- **Ordering is deliberate.** The feed is written after the APK that shipped
  it, because a feed that advertises a bundle no installed shell can use is
  worse than a feed that is a release late.

Tests: **26 suites / 837 unit** (`widget` 23 → 29 with the update-decision
rules, `native` 30 → 32 with the bundle-guard and release-publish checks),
browser **230** unchanged and green. The download path itself has been tested
against the Java guards and the real feed format; it has not yet been run on a
phone.

Honest limit: an over-the-air bundle cannot add native code. Anything that
touches the widget, an alarm, a plugin or the manifest still needs the APK.

---

**2026-10-20 — `tasksh-v78`**

A widget on the home screen, and a way for a sideloaded app to say it is old.

- **The widget shows the routine you are in, or the next one, with a countdown
  that keeps counting.** A widget runs in the launcher's process: it cannot
  read `localStorage`, cannot execute a line of `app.jsx`, and is drawn with
  `RemoteViews`, which is a dozen views and no scripting. So the app pushes a
  small versioned model — `{v, day, state, next:{id,label,time,startMs,endMs,
  doneToday,alt}, done, total, updatedAt}` — into native storage whenever the
  routine list changes, and the widget renders that. Countdown arithmetic is
  done from the absolute `startMs`/`endMs` rather than a baked number, so it
  stays correct with the app closed.

- **The ✓ completes the routine without opening the app.** That was the point
  of the button, and it is the part with real consequences: the widget cannot
  write `localStorage`, so the tap queues `{id, day}` in native storage,
  redraws itself immediately, and the app *applies* the queue on its next open
  or resume through the normal completion path — which is what keeps streaks,
  XP and the 03:00 rollover honest. The drain is add-only, so a double tap and
  a replayed intent are both harmless.

- **One minute, not thirty.** `updatePeriodMillis` has a 30-minute floor,
  which is useless for something counting down. The provider arms its own
  `AlarmManager.setRepeating(RTC, next whole minute, 60s)` when the first
  widget is placed and cancels it in `onDisabled` — a deleted widget must not
  keep waking the phone.

- **A stale model is refused, not drawn.** Nothing is worse than a home screen
  confidently showing yesterday's workout, so a model older than 36 h, of an
  unknown version, or missing a `day` renders as "open tasks.sh to sync"
  instead. `WidgetStore.saveModel` drops a non-v1 payload rather than
  overwriting a good model with a broken one.

- **"Kinda glassmorphism", honestly.** Asked for terminal-with-glass; there is
  no backdrop blur available to a widget, so it is the readable part of that
  look: `#CC0B0D10` translucent plate, 1dp `#4D5EEAD4` teal hairline, 18dp
  corners. The blur the phone's launcher would have to do behind us is not
  ours to do.

- **Updates stopped requiring a GitHub login.** Artefacts expire and need an
  account, which made "install the new one" a chore. The release APK is now
  committed to the site at a fixed path (`tasksh.apk`) next to a
  `version.json`, the app compares that `versionCode` against its own build,
  and a pill offers the download. Cost, stated plainly: ~3.5 MB of repo history
  per release.

- **Two copies of one string, and a test that holds them together.** The
  headline wording exists once in JS (tested) and once in Java (drawn); they
  had already drifted — `"3/3 today"` versus `"all done"` — before either
  reached a phone. Both now print the same five strings, and
  `widget.test.mjs` pins them.

Tests: **26 suites, 823 unit** (`widget.test.mjs` is new with 23; `native`
21 → 30 with 9 structural checks on the manifest, the RemoteViews-only view
set, the alarm arm/disarm, the queue cap and the publish step), plus
`boundary` 17 → 18 and the browser suite unchanged. Built APK:
3,535,398 bytes, `5024000`/`5.24.0`, same certificate `5f9967f7…`.

Honest limit: no emulator here, so the minute tick and the ✓ have been
compiled and structurally tested but not yet seen running on a phone.

---

**2026-10-20 — `tasksh-v56`**

RNGdle: a bigger catalogue and a luck stat, both built so the odds stay true.

- **58 new badges — 235 → 293.** The official catalogue is still exactly 233
  and has not grown, so "more badges" had to mean original ones. They are
  held to the upstream contract rather than invented: **every `count` was
  produced by sweeping all 1,000,001 numbers and counting real matches**, and
  `infinite.test.mjs` re-runs that whole sweep and re-derives all 58 on every
  test run. EP uses the official formula, `floor(100 × 1,000,001 / count)`,
  so a tasks.sh badge and a real one of the same rarity pay the same.
  Spread: 12 mythic, 6 anomaly, 16 epic, 13 rare, 10 uncommon, 1 common.
  Rarest is Perfect Number (4 of a million: 6, 28, 496, 8128).

  New ground the official set does not cover: primes, twin primes, emirps,
  Mersenne, triangular, Catalan, Lucas, Smith, happy, Armstrong, automorphic,
  trimorphic, self-dividing, semiprime; digit-sum targets; shape rules
  (repdigit, binary-look, staircases, mirrored halves, single peak, single
  dip, undulating); and written-form rules (contains π, contains 1337,
  contains a year, reads as a valid 24-hour time).

- **The upstream 233 are frozen and proven so.** `rngScore` is what makes two
  people agree about a number, so the test now asserts that `rngiScore` is
  larger *only* by the extras, that every upstream badge still pays, and that
  none has been revalued. A mutation adding +1 EP to the upstream table is
  killed.

- **Luck, as five rungs you buy: Fourleaf I–V, 25% → 175%.** It buys EXTRA
  DRAWS, never a thumb on the scale: at 60% luck, 60% of rolls are drawn
  twice and the better is kept. That choice is load-bearing — every
  individual draw stays a flat 1-in-1,000,001, which is the only reason the
  293 counts, and every EP figure derived from them, remain true. Biasing the
  number itself would have made the entire catalogue a lie, which is why the
  option was put to the owner before building.

  Luck rides along as one more best-of pick, so it **composes** with an armed
  Double Vision instead of replacing it. "Highest rung owned wins", so owning
  the whole ladder reads 175%, not 250%. Measured: 100% luck lifts mean
  banked EP by well over 20% across 4,000 seeded rolls.

- **Economy impact, stated rather than hidden.** Mean EP per roll goes
  21,545 → **27,345 (1.27×)** for a catalogue 26% larger. Proportionate, so
  no price was touched.

Tests: **629 unit** (+16 in `infinite.test.mjs`) and **171 browser**. Eight
mutations — an off-by-one count, EP divorced from odds, additive luck, luck
firing at 0%, luck replacing a skill, the extras not paying, a badge joining
an upstream family, the upstream table revalued — all killed. Three existing
tests went red when the catalogue grew and were rewritten to derive from
`RNGI_BADGE_TOTAL` instead of hardcoding 235, so the next badge added does
not break them.

---

**2026-10-20 — `tasksh-v55`**

- **Each routine is its own card.** They were one connected timeline, a node
  per routine with a line running between them. That reads as a single
  object you scroll through rather than nineteen things you own, and it left
  nowhere to hang per-routine detail. Same vocabulary as the quest board now:
  panel, border, and a left stripe carrying the status colour — cyan for the
  one you are in, amber for next, grey for the rest.

- **A seven-day strip on every card.** A streak says "12" and tells you
  nothing about the shape of the week; seven dots tell you instantly whether
  you are steady or whether you did six days and stopped. Oldest left, today
  right, today's square outlined, count beside it.

- **A progress bar, but only on the routine you are actually inside.** A row
  of part-filled bars on all nineteen cards is decoration; one bar on the
  live card is information.

- **Two bugs caught by measuring instead of looking.** The status stripe
  rendered at 1px, not 3px: `.edge` sets the `border` shorthand further down
  the sheet and flattened it, which only showed up in a computed-style probe
  (`"1px rgb(35,39,46)"`) — on the screenshot it merely looked slightly off.
  And a CSS comment written with backticks around a property name silently
  terminated the `<style>` template literal, so the build failed with
  `Expected "}" but found "border"` while a **stale bundle** kept serving the
  old CSS. The screenshot taken in between was of code that no longer
  existed. There is now a check that counts backticks inside the style block.

Tests: 613 unit, **171 browser** (+7, pinning discrete cards, the 3px stripe
by computed style, the strip tracking the data in either direction, and one
progress bar per current routine). The first version of the toggle test
asserted a tap always lights a dot and went red against a routine that was
already done — a toggle has two directions, and the test now says so.

---

**2026-10-20 — `tasksh-v54`**

The assistant could not see most of the app, and money had no memory.

- **THE BUG: the companion has been blind to every quest since v35.** The
  worker's `buildSnapshot` read `data.goodHabits` and `data.badHabits`. v35
  merged those two lists into one `habits` array **eighteen versions ago**,
  and the client has sent `habits` ever since — so both arrays arrived empty.
  Measured by feeding the real payload through the old function:

  ```
  client sends : routines, vaultHabits, habits(29), rewards, totalXP
  worker reads : goodHabits → 0 items
                 badHabits  → 0 items
  ```

  Nothing ever failed. "What am I neglecting?" was answered with zero
  knowledge of 29 quests, and every `delete_good_habit` the model proposed
  was silently dropped because the id set it was checked against was also
  empty. Nothing added after v29 — expenses, daily tasks, tags, notes — was
  sent at all. `worker/actions.test.mjs` is the permanent guard.

- **The companion can now change almost anything.** Fourteen new action
  shapes: quests (tag-aware add/edit/delete), daily tasks, tags, expenses,
  expense categories, recurring rules and notes. Still behind the same
  reviewable diff — the user chose "show me first" when asked, so nothing is
  applied without a tap. The model is still treated as untrusted input:
  every action is re-validated against the snapshot server-side, and an id
  or a tag key it invented is dropped rather than trusted.

- **Expense categories are editable.** `cats` has been persisted since v46
  with no UI to change it, so the seven starters were effectively hardcoded
  and "education", "cricket" and "recharge" all landed in `other`. Add,
  rename, recolour, delete. **Deleting a category MOVES its spending to
  another one rather than deleting it** — money that vanishes from a total
  because a label was removed is the worst outcome a tracker has.

- **Recurring money rules.** "every 1st day of month u will add 4000 rupees
  as education", in his words. There is no server to run a cron on and a PWA
  is not running when closed, so a rule fires on the next OPEN and
  **back-dates the entry to the day it was owed** — the fee left on the 1st
  whether or not the app was looking. Two failure modes are designed out and
  mutation-tested: a rule can never fire twice for one period however many
  times the app re-opens, and a rule created today never back-fills the
  eleven months before it existed. Monthly rules clamp, so "the 31st" in
  February is the 28th rather than being skipped — the alternative pays a
  monthly bill eleven times a year.

- **Caught before shipping: a unit bug worth £40 of every £4,000.** Amounts
  are stored in minor units (paise) — `parseAmount` multiplies by 100 so
  repeated addition cannot drift. `recurLabel` interpolated `rule.amount`
  raw, and the AI's `amount` is a plain rupee figure, so "add 4000" would
  have stored ₹40. Spotted on a screenshot where a ₹4000 rule sat above a
  ₹40 month total. One conversion in one place (`aiAmountToMinor`), the
  worker prompt now states the unit, and both are pinned by tests.

- **Expenses moved to a shared store.** They lived in `useState` inside
  `ExpensesTool`, which was fine while the tool was the only thing touching
  them. Three things need them now — the tool, the recurring runner that
  fires on app open, and the companion — and a twelve-line store beats
  prop-drilling through `ToolsView` for all three.

Tests: **613 unit** (+73: 39 in `recurring.test.mjs`, 34 in
`worker/actions.test.mjs`) and **164 browser**. Twelve mutations applied to
the recurring engine — re-firing after `lastRun`, back-filling before
creation, stamping the oldest date instead of the newest, skipping short
months, firing while paused, unbounded catch-up, deleting a category's
spending — and all twelve were killed.

> **Deploy note:** the snapshot fix and every new action live in
> `worker/src/index.js`. GitHub Pages and Cloudflare are separate targets —
> the app will not gain a single new power until the worker is deployed:
> `cd worker && npx wrangler deploy`.

---

**2026-10-19 — `tasksh-v53`**

The chart could not see most of the work.

- **Daily tasks now carry tags, and finishing one credits its points to
  them.** Until now a daily task paid coins and nothing else, while the radar
  reads XP — so the two never met. Nine of the owner's twenty daily tasks are
  physical (20 laps on roof, 100 push ups, 40 punches in wall, 3 min hang,
  20 squats, 20 punches 20 pushups, two workouts, karate) and his Body axis
  still read **two quests**. He was doing the work every day; the chart had
  no way to hear about it. Measured after the fix, from a clean reset: a
  board of *Be happy / 20 laps on roof / Bath at evening* moved
  `Self 0→10, Body 0→50, Health 0→100`.

- **Points equal coins. One number, by construction.** `DIFFICULTIES` now
  reads its values out of `DIFF_VALUE = { easy: 10, mid: 50, hard: 100 }`, so
  the amount you are paid and the amount your tag is credited cannot drift
  apart in a later edit. "100 push ups" is `hard`, so it is 100 ◉ **and** 100
  into Body — which is exactly how the owner described it.

- **Two tags get full credit; the level still counts once.** Same rule quests
  got in v52, and the same reason: splitting the value between tags would
  make a 2-tag task worth half per axis and quietly reward under-tagging. The
  level reads `computeDailyTotalXP`, which counts each task exactly once —
  if full credit leaked into the level, adding a second tag would literally
  double your XP. Pinned by a mutation test, not just a unit test.

- **The zero floor moved to the SUM.** New `tagAxisRaw/tagAxisXP` add quests
  and daily tasks *before* flooring at zero. Flooring each half separately
  would mean a tag sitting at −40 from slipped quests reads 100 after a
  100-point daily task instead of 60 — quietly forgiving the penalty, which
  is the same shape as the v51 "claiming a reward from Today was free" bug.

- **A daily task may be untagged, and the app says so instead of guessing.**
  `dailyTags` has no fallback to the first tag — unlike `habitTags`, where
  inventing one is recovery because a habit always had an area. Filing
  "Bring milk" under Work would be making data up. An untagged task still
  pays coins and still counts toward your level; the Tasks card reads
  `untagged` and the radar card names how many there are.

- **Completions are recorded per task, dated with the QUEST day.** Each
  inventory item gained a `history` array, stamped with `questDayString`
  rather than the calendar date — the board rolls at the first routine
  (05:30), so something finished at 01:00 belongs to the day you were awake
  for, and dating it tomorrow would let the same task be completed twice.
  `logDailyDone` is idempotent per day on its own, because React does not
  promise how often an updater runs.

- **Upgrading guesses rather than blanking.** `migrateInventory` adds `tags`
  and `history` to every item, using a keyword table for the tags, because a
  radar that goes empty after an update reads as "the update ate my
  progress". The guess is capped at two tags, never overwrites tags you
  chose, and says nothing when it is unsure — a wrong tag is worse than no
  tag, because a wrong one looks decided. There is a `suggest` button in the
  editor that runs the same function on demand.

- **History starts empty, deliberately.** The app never recorded which daily
  tasks were completed on which day — only today's board did, and only for
  today — so there is nothing to backfill. Inventing one would put points on
  the chart that were never earned.

- **Deleting a tag repairs daily tasks too.** The tag editor's usage counts
  now include them, and dropping a tag strips it from the inventory. Unlike
  quests they are allowed to end up with nothing rather than being reassigned
  somewhere they do not belong.

- **Levelling is roughly three times faster, on purpose.** A full board is
  160 points a day against a measured habit pace of 58.5/day, so level 10
  arrives in ~14 days instead of ~53. The owner was shown those figures and
  chose it. Side effect worth knowing: from a hard reset, clearing one full
  board is exactly 160 points, which is exactly level 2 — the level-up screen
  fires on day one.

Tests: **540 unit** (+61: 55 new in `dailytags.test.mjs`, 6 in
`keydetect.test.mjs`) and **164 browser** (+14 in `regress.spec.mjs`). Ten
mutations were applied to the new code — split-instead-of-full-credit,
level double-counting, floor-per-half, non-idempotent logging, a fallback
tag, a backfilled history, overwritten tags, an uncapped guesser, slipped
daily tasks, and dropping daily points from the level — and all ten were
killed. Each mutation was verified to have actually applied first; a
mutation that does not apply is not a passing test.

---

**2026-10-19 — `tasksh-v52`**

The category system was two taxonomies stacked on each other. Now it is one.

- **Areas and sub-tags collapsed into ONE editable tag list.** v26 gave you 4
  fixed areas plus 10 editable sub-tags beneath them, and every quest needed
  one of each. That meant two schemes to keep straight, a tag called "Deep
  Work" sitting next to a quest called "Deep Work", and four categories that
  could not be changed without a release. There is now a single list, it is
  editable, and the defaults are the owner's five: **Work, Body, Health,
  Self, Discipline**. Net deletion — the sub machinery removed more code than
  editable tags added.

- **A quest can wear more than one tag, and OPTION ① is how they score:**
  full credit to each. A workout tagged Body + Discipline gives its whole
  value to both. **The axes therefore sum to more than your total XP, on
  purpose**, and the chart says so underneath itself. Your level still counts
  each quest exactly once, so progression is untouched.

  The rejected alternative — splitting the XP across a quest's tags — is
  seductive because the axes would then reconcile. It is also corrupting: a
  2-tag quest would be worth half per axis, so the chart would quietly reward
  under-tagging and the data would rot. A test asserts adding a second tag
  never reduces the first one's value.

- **Quests have descriptions.** A line under the name saying what it actually
  means, so "Manage" can be "kept the app honest" rather than a word.

- **Tags are addable, renameable, recolourable and deletable**, capped at 12
  because the radar stops being readable past that (measured: 10 axes are
  comfortable at 360px and 13-character labels still fit). Deleting a tag
  repairs every quest wearing it rather than orphaning them off the chart.

- **Fixed: the achievement toast was swallowing swipes.** It was one large
  tap target pinned over the bottom of the screen, and for its 4.2 seconds
  every tap and swipe aimed at the list underneath went to the toast instead
  — so a quest you tried to swipe simply did not respond. Found while
  debugging a "failing" swipe test that turned out to be reporting a real
  bug. The body is inert now; a small × takes the input, and it still
  self-dismisses. A test asserts nothing at the centre of a quest card
  resolves to the toast.

- **Migration is automatic.** `fitness` becomes `body`; old sub-tags that
  belonged elsewhere are moved rather than lost (screen time and admin both
  become `discipline`); anything unplaceable lands on the first tag rather
  than disappearing from the chart. A v51 backup restores without losing its
  shape.

- **Tests: 479 unit + 150 browser** (was 460 + 149). A new `tags.test.mjs`,
  and the v44/v45 negative-stat tests in `keydetect` and `quest` were ported
  rather than deleted — the bug they guard is older than the model they were
  written against. Four mutations on the new code: splitting XP instead of
  full credit, removing the floor, dropping the sub-tag remap, and letting an
  untaggable quest fall off the chart. All four went red.

**2026-10-19 — `tasksh-v51`**

Reported as "the points of daily task does not add to my current points".
Completing a quest was paying correctly the whole time — the problem was that
no screen he was looking at showed the number it paid into.

Three currencies live here and they have been refactored twice:
**XP** (habits only, drives level and pet), **coins ◉** (daily quests,
pomodoro, achievements, level-ups; spent on rewards) and **EP** (rngdle's
own, sealed off). Every bug below was one screen disagreeing with another
about which of the three it was holding.

- **Fixed: the Today tab showed XP where the spendable balance belongs.**
  Beside "REWARDS YOU CAN AFFORD" it printed `computeTotalXP(habits)` — a
  figure a daily quest *never* moves. So the sequence was: complete a quest,
  coins go up correctly, and the number on screen sits still. The section
  filtered by coins and displayed XP, which is the worst of both. Shows
  `◉ coins` now.

- **Fixed: rewards claimed from Today were free.** Measured before the fix:
  the same 100-coin reward cost `520 → 520` from Today and `500 → 400` from
  Quest. `TodayView.claimReward` neither checked the balance nor called
  `spend()`; `QuestView.claimReward` did both. Two implementations of one
  rule, and only one of them knew the rule. Today now takes the money and
  refuses when you cannot afford it.

- **Fixed: the quest board showed no balance at all.** The one screen where
  coins are *earned* had no running total, so completing a quest moved a
  number that was only visible one tab away. There is a live counter in the
  header, and a test asserts it changes when a quest is ticked.

- **Reward costs are labelled ◉, not XP.** They have cost coins since v41;
  the Today tab never got the memo.

- **Checked and left alone**, because they were already right: daily quests
  pay 10/50/100 by difficulty, pomodoro pays, level-ups pay, achievements
  pay, coins cannot go negative, an unaffordable reward is not offered, and
  no amount of rngdle rolling can touch the coin balance.

- **Tests: 460 unit + 149 browser** (was 460 + 142). Seven new economy tests
  in `regress.spec.mjs`, including one that claims the same reward from both
  screens and asserts the two prices match — the shape of bug that started
  this. Three mutations: Today free again, Today showing XP again, the board
  balance removed again. All three went red.

**2026-10-19 — `tasksh-v50`**

v49 fixed the reveal and left everything around it alone. These are the
screens you actually sit on between rolls.

- **The idle box is the machine, idling.** Opening the tool used to show a
  small infinity glyph and two lines of prose in a large empty rectangle —
  dead, and the first thing you see. It is now the same seven slots churning,
  waiting to be stopped. One interval, which pauses when the tab is hidden
  and does not start at all under `prefers-reduced-motion`.

- **The collection reads as a collection.** Locked cells keep their **tier
  colour** at low opacity instead of going flat grey. Rendered grey the grid
  looked broken rather than unfilled, and you could not see that the empty
  rows are the rare ones — which is the only interesting thing a collection
  screen has to say. Owned cells get an inset glow in their tier, and six
  per-tier progress bars sit under the filters so "2 of 36 epic" is a shape
  rather than a number you have to go looking for.

- **The shop says what you can afford.** Items within reach take an accent
  left border and an accent name, and each shelf's blurb carries a count.
  Previously every card looked identical and you had to read nine prices
  against a number at the top of the screen.

- **Tests: 460 unit + 142 browser**, unchanged and still green — this was a
  presentation pass, and none of it changed a rule. Worth stating plainly
  rather than claiming credit for coverage I did not add.

**2026-10-18 — `tasksh-v49`**

The rngdle reveal was a fade. Now it is the original's actual choreography.

- **Ported `roll-timeline.js` from RNGdle Infinite properly.** v45 shipped a
  linear digit wipe because I had not read their timing code. The real thing
  is a staged sequence, and the staging is most of why the game feels good:

  1. digits land **one at a time and accelerating** — the gap between them
     grows as the square of how far through you are, so the last two feel
     dragged out of the machine. Unlanded slots scramble; a slot that just
     landed plays a 320ms overshoot.
  2. the number collapses with a pulse
  3. badges **cascade in groups**, not all at once
  4. the EP total rises
  5. the rarity band **slams in** — and not a frame before. The verdict reads
     `— — —` until its moment, because knowing you rolled a Mythic while the
     digits are still spinning spoils the only suspense the game has.

  The whole sequence is then scaled to whatever reveal length you have
  bought, so the 0.6s end of the upgrade ladder still plays every beat in the
  same order and at the same proportions. Tested: a 600ms reveal and a 3000ms
  reveal put the rarity beat at the same fraction of the way through.

- **Rarity is visible in the number itself.** Uncommon through Mythic each
  get their own phosphor treatment — glow intensity, then a slow breathe at
  Anomaly, then a periodic tear at Mythic — and the stage border takes the
  band colour. Done in the terminal palette rather than importing their
  pastel gradients, which are the one part of the original that would not
  survive contact with a Conky theme.

- **Fixed while looking at it: the floating `+EP` crossed the verdict.**
  Centred and rising, it drifted straight over `MYTHIC · top 0.002%` and the
  scored-EP line and made both unreadable for a second and a half. It rises
  up the right edge now. Found by screenshotting a forced Mythic roll rather
  than by a test — worth saying, because no assertion I would have thought to
  write would have caught two legible things overlapping.

- **Seven fixed digit slots.** Short numbers are blank-padded instead of
  centred, so 777 and 1,000,000 occupy the same place and the box stops
  jumping between rolls.

- **The reveal does not run a render loop.** React is woken at the ~23 moments
  something actually changes, not at 40Hz for the length of the reveal;
  digit scrambling runs on its own interval inside the digit row. A test
  fails if the cue count ever creeps past 60.

- **Tests: 460 unit + 142 browser** (was 447 + 142). Five mutations — even
  digit gaps, the rarity beat moved before the summary, slots following the
  number, the duration guard removed, and unsorted duplicate cues. All five
  went red.

**2026-10-18 — `tasksh-v48`**

Two things the expense tracker was missing: names that add up, and a view
longer than a month.

- **Entries have names, and the names remember themselves.** The note field
  became the entry's name. Type "sweets" once and from then on it suggests
  itself — and tapping the suggestion fills the **name, the category and the
  price you usually pay**, so a repeat purchase is one tap rather than three
  fields.

  Deliberately *not* a managed item list you set up first. Every step between
  you and logging a purchase is where the habit dies; a typo making a second
  name is a smaller problem than the spend not being recorded at all. Names
  are matched case- and space-insensitively, so `sweets`, `Sweets ` and
  `SWEETS` are one item, and the spelling shown is whichever you used last.

  The storage shape is unchanged — still `note` on each entry — so there is
  no migration and an old backup restores into this untouched.

- **"What you bought".** Spend per named item, biggest first, on both the
  month and the year, with a proportional wash behind each row. Unnamed
  entries are grouped as "(unnamed bills)" rather than quietly dropped — a
  table that does not add up to the total is worse than no table.

- **A year view.** Twelve bars, Jan–Dec, empty months included; tap one to
  open that month. Plus the year total, per-category donut, the item table,
  biggest month, months with spending, and what the year is on track for.

- **An all-time line** underneath it: every month you have ever logged, on
  one line. Contiguous by construction — a line that skips empty months
  draws a slope from January to April and calls it a trend.

- **The same arithmetic trap, caught in the new place.** The yearly average
  divides by months **elapsed**, not by 12. Dividing a year's spending by 12
  in February is the same mistake the daily average would have made on the
  3rd of the month, and it is wrong in the same flattering direction. Tested
  both ways; reverting it turns two tests red.

- **Tests: 447 unit + 142 browser** (was 427 + 133). Six mutations against
  the new code — the case-insensitive name key, the elapsed-month divisor,
  prefix-beats-substring ranking, holes in the all-time series, and the
  newest-entry-wins rule for a suggestion's category and price. Five went
  red; the sixth turned out not to have applied at all (wrong indentation in
  my search string, the second time that has happened), and the correctly
  indented version of it did go red. The rule in AGENTS.md about verifying a
  mutation landed earned its place twice in two versions.

**2026-10-18 — `tasksh-v47`**

The last item on the list. Everything synthesised — no audio files, nothing
for the service worker to precache, nothing to 404.

- **#9 Sound.** Three buses under one master: `ui`, `ambient`, `alarm`. They
  are separate so the bed can sit well under the taps without making the taps
  quiet too, and so the ring can be cut without chasing every oscillator it
  scheduled.

  - **A richer palette.** Was six sounds, now fourteen. Half of them are
    filtered noise rather than oscillators, because a tone cannot do a tick
    or a paper-shuffle whoosh. The two swipe gestures got voices that match
    their direction: complete is a major third up, fail is a minor second
    down — short enough not to feel like a telling-off. `markToday` learned a
    quiet mode so a swipe plays its own sound instead of two at once.
  - **Ambient beds, off by default.** Rain, server room, tape and night,
    built from one shared pink-noise buffer plus a slow filter sweep so the
    bed breathes instead of sitting still. Off is the default and the first
    option: a task app that starts humming unprompted is one you uninstall.
    The bed stops when the app is backgrounded and when you mute — an audio
    graph left running behind a locked screen is battery drain nobody will
    ever attribute to the right cause.
  - **A ten-second pomodoro ring you can stop.** A rising three-note figure
    that repeats with a widening interval and a climbing level, capped below
    clipping. Length is a setting: silent, 3s, 10s, 20s. **Every caller gets
    a stop function and the timer shows a `■ silence` button while it rings**
    — a ten-second alarm you cannot silence is a punishment, not a feature.
  - **Where the settings live.** In the vault, not behind the titlebar
    speaker. That button's one job is muting in a hurry, and putting a sheet
    behind it costs a tap at exactly the moment you cannot afford one.

- **Four bugs the tests caught before the build did.**
  - A 3-second ring was only 2.18s of sound with a 1.02s hole in the middle;
    the cycle was 1.6s and nothing stretched the last note. Now the final
    note is held out to the full length, so "10 seconds" means ten seconds.
  - `sound.land(NaN)` indexed the frequency table with `NaN`, got
    `undefined`, and scheduled a silent oscillator. Guarded.
  - The alarm gain climbed past the clipping ceiling on long rings.
  - And one test that was too loose to notice the first of those: asserting
    the ring filled 85% of its length let a 9.64s "10 second" alarm pass.
    Tightened to 50ms, which is what made the mutation go red.

- **Tests: 427 unit + 133 browser** (was 397 + 127). The audio engine is
  driven by a fake `AudioContext` that records every node it is asked to
  build, so "muted means silent" and "switching scenes does not leave the old
  bed running" are assertions rather than hopes. Six mutations, all red —
  including two that were green on the first attempt and are worth naming:
  one because the test threshold was too loose, and one because my mutation
  string had the wrong indentation and never applied. A mutation that does
  not apply is not a passing test, it is no test at all.

**2026-10-18 — `tasksh-v46`**

The expense tracker, plus a production bug the test suite found by accident
while I was building it.

- **Fixed: the worker had run out of KV writes, and backup was down with it.**
  `POST /sync` was returning
  `500 {"error":"KV put() limit exceeded for the day."}` against the live
  worker. Cloudflare's free KV tier allows **1,000 writes a day across the
  whole worker**, and the quota is per account, not per route — so the
  schedule sync spending the budget takes **cloud backup and the pomodoro
  timer down too**.

  The cause was app-side and had been there since v30. An effect keyed on
  `routines` POSTed the schedule unconditionally: once on every app open, and
  again on every change to the array — which includes **ticking a routine
  complete**, because that rewrites `history`, even though `history` is not
  in the payload. Same bytes, over and over, one KV write each.

  Now deduped against the last payload the worker actually ACKed, so an
  unchanged schedule costs nothing. Marked sent only on a 2xx, so a failed
  push still retries. Turning notifications on still forces a push, because a
  freshly subscribed endpoint has no schedule stored against it yet. The
  worker is untouched; this needs no redeploy, and the quota resets daily.

- **Fixed: six tests were passing without running.** `notify.test.mjs`'s
  harness called `fn()` and incremented the pass counter without awaiting it,
  so the async tests I had just written for the fix above reported green
  while their assertions were still pending and their rejections vanished as
  unhandled promises. The harness awaits now. Worth stating plainly: I wrote
  six tests, watched them pass, and they had not executed.

- **Fixed: four test files depended on a live third-party service.**
  `gate.spec.mjs`, `regress.spec.mjs` and `cloud.spec.mjs` let the app reach
  the real notify worker on boot, so the day it started returning 500 the
  "no console errors on boot" test went red for a reason that had nothing to
  do with the app. A test that fails because somebody else's server is having
  a bad afternoon trains you to ignore it. All three stub the worker now.

- **#2 Expense tracker.** The simple tier you picked: spending, categories,
  charts. No income, no balance, no budgets, no bank link.

  Three things the research kept naming as the difference between a tracker
  people keep and one they abandon in a week, so those are what got built:

  - **Entry is amount-first and one-handed.** Its own keypad rather than the
    phone keyboard — a numeric keyboard still costs a layout shift and half
    the screen, and this one carries `+` and `−` that behave, so splitting a
    bill in your head (`120+45+30`) is one entry instead of three. Parsed by
    hand, never with `eval`: the box takes user text.
  - **A daily view with an average.** A bar per day, every day of the month
    including the empty ones — a gap has to mean "spent nothing", and it
    cannot if missing days are simply absent. Tap a bar for that day's items.
  - **Categories you can read back.** Donut plus a ranked list with shares,
    and the usual numbers: per day, per *spending* day, biggest single,
    days with spending, and what the month is on track for.

  Two more worth having: **repeat** logs a recent entry again in one tap
  (chai, the commute, the same thing every day), and **CSV export** with a
  UTF-8 BOM so a ₹ does not arrive in Excel as mojibake.

  Two decisions pinned by tests because being slightly wrong about money is
  worse than being obviously broken:
  - **Amounts are whole minor units (paise), never floats.** `0.1 + 0.2` is
    `0.30000000000000004`, and a tracker adding up a hundred entries a month
    will eventually show it. A test adds 7p a hundred times and demands
    exactly ₹7.00.
  - **The per-day average divides by days ELAPSED, not days in the month.**
    Dividing October's spending by 31 on the 3rd is wrong by a factor of ten
    and wrong in the flattering direction, which is worse. The month-on-month
    comparison does the same thing: the 10th of October is compared against
    the first ten days of September, not all of it.

- **Tests: 397 unit + 127 browser** (was 354 + 114). Seven mutations against
  the new code — float amounts, the average dividing by the whole month, the
  comparison using the whole previous month, unescaped CSV, skipped empty
  days, the sync dedupe removed, and a failed sync marked as sent. All seven
  went red.

**2026-10-18 — `tasksh-v45`**

Five of the ten items, plus the half of #10 that v44 left owed. The headline
is a game; the quietest line is a bug v44 claimed to have fixed and had not.

- **Fixed: "no negative stats" did not actually fix the stat you reported.**
  v44 floored `computeAreaXP`, which scores the **four broad areas**, and
  called the item done. The radar defaults to **tag** mode, tags are scored
  by `computeSubXPIn`, and that function had no floor — so Screen Time, the
  axis in the screenshot, was still plotted below zero after the fix
  shipped. Both scorers are floored now and a test asserts every axis in
  both modes is `>= 0`. Reverting the floor turns two tests red.
  The honest figure is not lost: the uncapped number is kept by
  `computeSubXPRawIn` and the axis popup says *"held at zero · true balance
  −80"*, because "0" and "0 after an 80-point deficit" are not the same fact.

- **Fixed (found while testing #8): every radar dot collapsed onto the
  centre.** A dot sits at a radius proportional to its value, so on a new
  save all ten tags huddle inside a 26px circle and their round tap targets
  overlap. Tapping *Mind* reliably opened *Creative*. Tap targets are now
  **angular wedges**, one per axis, from the centre past the labels: a wedge
  owns a direction rather than a point, so it is unambiguous and
  finger-sized whatever the value. A browser test now taps every axis in
  turn and asserts the popup that opens is the one that was tapped.

- **#3 Swipe to complete or fail.** Swipe a quest card **right to complete,
  left to fail** — the direction you asked for after taking the counter. The
  axis is locked within the first six pixels of movement, so a gesture that
  starts vertical is handed straight back to the browser as a scroll. Under
  the trigger distance the row springs back and records nothing. **The ✓/✗
  buttons stay**: a gesture nobody told you about is not a feature, it is a
  secret. Today's quest rows swipe too.

- **#5 Today's quests appear in Today's open tasks.** The Tasks tab became
  the quest board in v35 and Today kept listing the old free-form task list,
  which nothing writes to any more — so the one thing you are meant to do
  today was the one thing the Today tab did not show. Completing a quest now
  has one implementation shared by both screens, because two buttons wired to
  two copies of it is how a quest gets paid for twice.

- **#8 Tap a dot for its exact points.** A popup under the chart with the
  figure, the gains and losses that produced it, how many marks each way, and
  the per-quest breakdown sorted best-first. Not a modal — it opens beneath
  the dot it describes, so the thing you tapped is still on screen next to
  the number it produced.

- **#10 (second half) Per-quest calendar.** A real month grid on every quest
  card: completed days in accent, skipped in red, today outlined, future
  dimmed. Months step backwards and refuse to step past today. Underneath:
  done and skipped this month, the live streak and the longest run ever. The
  Vault's card chrome was reused here — the feature went away in v44, the
  shape it left behind did not.

- **#1 RNGdle — rebuilt as RNGdle Infinite.** The first build was the daily
  game: one roll a day, scored, done. You asked for
  [RNGdle Infinite](https://jaime-gaming.github.io/RNGdle-Infinite/) instead,
  so the shell was replaced and the scoring engine kept.

  *What survived unchanged:* the badge engine. All **233 rules** were written
  from the published descriptions and verified by sweeping **all 1,000,001
  numbers** — every badge reproduces its published count **exactly**, and the
  worked example the game documents (1,000,000 earns 39 badges, is paid for
  22, totals 131,081,274 EP) comes out to the digit. Infinite's own catalogue
  turned out to be byte-identical: same 233 ids, same EP values. Its two
  extra badges (Pendulum, Last Second) bring the collection to **235**.

  *What the port changes, and why:*
  - **The clock runs 15× faster.** The original is an idle game: 45-second
    reveal, 60-second cooldown. Inside a task app that is not a reasonable
    thing to ask of a phone. Base is **3s + 4s**, and the upgrade ladder
    ends at 0.6s + 0.12s.
  - **Prices are untouched.** Their economy is balanced and audited;
    rescaling it would be guessing. Measured consequence, stated plainly:
    the whole 195,300,000 EP catalogue is about **9,000 rolls** — roughly
    18 hours here against 260 at the original pace.
  - **Reset EP gates are 4×, and only those.** At a 15× clock the original
    250,000 EP first rung works out at 12 rolls — 84 seconds — so you would
    be offered a rebirth before buying anything. ×4 puts the first rung near
    six minutes. The **badge** gates are deliberately not scaled: they are
    clock-independent, and they are what keeps the end of the ladder long
    (Rollback wants 177 of 235 badges, which measures at ~63,000 rolls).
  - **EP is its own wallet.** It never touches ◉ coins, so no amount of
    rolling can buy a real-world reward.
  - **Dropped:** 20 of the 26 cosmetic auras (six kept and rewritten as
    terminal effects — scanline, blueprint grid, tear, churn, slab, hex
    spill), device-link sync, the PWA shell, the goals page and the
    changelog. tasks.sh already has its own versions, or they make no sense
    inside one tool.

  *The invariant the tests exist to protect:* **multipliers touch the wallet,
  never the number.** A companion, a rebirth or a skill may change what lands
  in your balance; none may change the number drawn, its badges, its scored
  EP, its band or its rank. Break it and two players rolling 142,857 stop
  agreeing about it, and every rank figure in the game becomes a lie.

- **Fixed while porting: the skill rack could never grow.** `rngiRackSize`
  read `skill-bay-1` and `skill-bay-2` out of `owned`, but neither was ever
  added as a buyable product — so the second and third slots were
  unreachable at any price. Both are on the skills shelf now, the second
  gated behind the first.

- **Tests: 354 unit + 114 browser** (was 247 + 85). The new badge suite runs
  a 3,000-roll fingerprint by default and the full 1,000,001-number sweep
  under `RNG_FULL=1`. Twelve mutations were run against the new code — a
  multiplier reaching the score, the draw cap removed, a floor skill not
  stopping early, a reset gate accepting either condition instead of both, a
  rebirth wiping the collection, the offline cap removed, a locked upgrade
  bought, the tag floor removed, the calendar's Monday offset, the
  longest-run walk, the month counter and the month-step wraparound. All
  twelve went red.

**2026-09-29 — `tasksh-v44`**

First slice of the ten-item list. Structure first, because moving the
navigation and removing a tab touch every screen and that churn should
happen once.

- **Navigation moved to the bottom and became icons.** Inline SVG, not a
  font or image set — one less thing for the service worker to precache,
  and an icon that 404s is a navigation bar with a hole in it. Measured at
  360px: seven targets, **51×46px each**, zero overflow, so the bar no
  longer scrolls. Labels survive as a caption under each glyph and as
  `aria-label`, because an icon-only bar is a memory test.

- **Fixed: the achievement toast was sitting on the new navigation.** It
  moved to the bottom in v41, when nothing lived down there. Now clears the
  bar by its full height plus the safe-area inset.

- **Vault slimmed to backup and build.** Habits, projects and notes are
  gone from that screen. **The data is not deleted** — `tasksh.notes.v1`,
  `tasksh.projects.v1` and `tasksh.vaulthabits.v1` are untouched and still
  ride in every export and cloud snapshot, so putting the sections back is
  a revert rather than a recovery. Four note-UI tests retired with the
  screen; a new test asserts the storage keys survived it.

- **Fixed: stats could go negative.** Screen Time sat below zero because a
  bad habit only ever subtracts, and the radar plotted it inside-out.
  `computeAreaXP` now floors at zero, while `computeAreaXPRaw` keeps the
  true figure for anything that wants to show real damage — clamping the
  chart should not hide the number. Total XP is unaffected.

- **Fixed: the daily board could be rerolled forever.** You could spin until
  you liked the draw, which made it meaningless. One reroll per board day,
  recorded against the day so a reload cannot reset it.

- Two mutations run, one red, **one green that found a real gap** — nothing
  covered the reroll limit at all. Test added, now red. **247 unit + 85
  browser.**

**Still to come:** swipe to complete/fail, daily task in Today's open list,
tap-a-dot-for-points (v45 with the RNGdle tool), then the expense tracker,
then the sound pass.

**2026-09-29 — `tasksh-v43`**

- **Removed: the red→cyan position ramp, entirely.** It went through three
  forms in two days — a tint across the card face, a bloom behind the card,
  a gradient border — and none earned their keep. A card's position in a
  list is not information worth a colour, and every version competed with
  the one colour that *is* information. `gradientColor` no longer touches a
  card or a timeline block.

- **Colour now means exactly one thing: state.** Cyan when done, red when
  slipped, the theme's plain border otherwise. Timeline blocks follow the
  same three states (done / running now / upcoming) instead of running a
  spectrum across the day.

- **Rounder, softer.** Card radius roughly tripled (terminal 3px → 10px,
  sakura 18px, neon stays near-square because that theme is a CRT), and
  cards gained a contact shadow.
  - `DESIGN.md`'s "flat surfaces, no card shadows" rule was **lifted at the
    owner's explicit request** and the document now says so at the top. The
    rest of it still stands: no glassmorphism, no CSS framework, one runtime
    dependency.

- Two mutations, two reds. **237 unit + 87 browser.**

**2026-09-29 — `tasksh-v42`**

- **Fixed: captions on a sung clip came back as "OUTRO MUSIC".** Whisper
  narrates non-speech rather than staying quiet, and it is documented as
  weaker on sung vocals than on speech. Three changes:
  - the request now states `language`, pins `temperature: 0`, and carries a
    lyrics-biased `prompt` (Groq allows 224 tokens);
  - if the result is mostly music tags or covers under 12% of the clip, it
    **escalates from `whisper-large-v3-turbo` to `whisper-large-v3`** — 10.3%
    word error rate against turbo's 12%, and free on the same key;
  - stage directions are filtered out before anything is drawn. `[Music]`,
    `(OUTRO MUSIC)`, `♪♪♪` never become captions. A **bare** "music" is kept,
    because at word granularity that is a lyric — a test caught me dropping
    it. If nothing survives, it says the vocals may be too far under the mix
    instead of burning in a shrug.

- **Fixed: the pomodoro forced you through rounds.** A long break was four
  skips away and every skip moved the round counter. Focus / short / long
  are now three buttons, and the round pips are tappable.

- **Changed: the card gradient is a border now.** Third attempt — a face
  tint was muddy, a bloom was softer but still coloured the background, and
  a one-pixel gradient border keeps the card face flat, which is what a
  terminal look wants. In QUEST the hue is the **state**: cyan when done,
  red when slipped, the position ramp otherwise. Built from two stacked
  backgrounds rather than `border-image`, which cannot follow a radius.

- **Fixed: the delete ✕ was invisible on a phone.** `.del-btn` was
  `opacity: 0`, revealed by `.task-row:hover` — and a touchscreen never
  hovers, so on mobile it was transparent at all times. That is also why
  inventory delete was reported missing in v40 when it had shipped in v36.
  Now visible by default in dark red (`#9B3341`), 25×25 tap target, with the
  fade-in reserved for `(hover: hover) and (pointer: fine)`.

- **The timeline "now" line: measured, then made checkable.** Pinning the
  browser clock to three times showed the position was already accurate to
  the minute (05:30 → 05:30, 14:20 → 14:20, 23:10 → 23:10), so this was not
  the arithmetic. Two things made it impossible to confirm from a
  screenshot, and both are fixed: the line was anchored by its left edge
  while hour labels are centred on theirs, and it carried no reading of its
  own. It now centres like the labels and shows its own time in a chip —
  inside the track, because `.timeline-track` is `overflow: hidden` and the
  first attempt sliced the chip in half. If it ever disagrees with the
  titlebar again, the screenshot settles it.

- **Changed: the routine gradient moved behind the card.** Painting it
  across the card face put colour under every label, which is what looked
  muddy. Now a blurred bloom leaks from the left edge and lower-right corner
  of each row while the card face stays flat panel colour — measured label
  contrast **14.9:1**. The hue still runs the theme ramp down the list
  (red → cyan on Terminal). First attempt at 0.40 alpha plus a face tint
  drowned the text; shipped at 0.22 with no face tint.

- Three mutations, three reds, and the full suite re-run: **226 unit + 86
  browser**.

- Shipped as v42 rather than v41 because v41 was already deployed. Reusing a
  cache tag means the service worker never replaces itself and the phone
  never sees the change — the failure v38 was written to end.

**2026-09-28 — `tasksh-v41`** *(continued)*

- **Themes now change type, shape and gradient, not just colour.** Each of
  the nine carries `type` (mono + UI font), `shape` (card/button/chip radius,
  border weight, glow budget) and its own two-stop `ramp` for the card wash.
  172 hardcoded `'JetBrains Mono'` literals became `var(--font-mono)`.
  Neon is square-cornered with a mono UI and a magenta bloom; Sakura is 14px
  rounded and pink; Bone is serif. Three new themes, and the ladder is now
  one every five levels (1, 5, 10 … 40) instead of every ten — milestones
  and pet forms stay on tens.

- **Fixed: coins were a currency nothing accepted.** Daily quests and
  pomodoro blocks minted them; the reward centre charged **XP**. So claiming
  a reward dragged the same number that drives levels, the pet and theme
  unlocks — two currencies, one sink, plumbed to the wrong one. Rewards now
  cost coins, `computeSpendableXP` is deleted, and the XP-source donut lost
  its "Spent" slice because XP is no longer spent.
  - Existing rewards keep their numbers, so a reward that cost 150 XP now
    costs 150 coins. Worth re-pricing once the balance is visible.

- **Fixed: every non-Gemini model ID in the app was dead.** Groq retired
  both Llamas on 2026-08-16; checking the public catalogues found the
  OpenRouter and NVIDIA IDs gone too. Replaced with current ones, and —
  because this is the third model shutdown in three months — every
  OpenAI-compatible provider now does what Gemini has done since v19: when
  the hardcoded IDs all fail, ask the provider what it serves and use that,
  skipping anything that can't hold a conversation.

- **Fixed: Gemini auth and error reporting.** The key moved from `?key=` to
  the `x-goog-api-key` header (keeps a secret out of URLs and logs), 3.x
  models moved ahead of the retired 2.x ones, and failures now report
  Google's actual reason instead of "Couldn't reach Google" — including
  naming the `AQ.` key bug and pointing at a provider that works.

- **Polish.** One keyboard-only focus ring, a 60ms press response, cards
  that lift their border instead of a shadow, section-header hairlines
  (excluded from headers that already carry a control), and a wordmark that
  types itself once on boot with a blinking cursor. All motion respects
  `prefers-reduced-motion`.

- **Audit before release:** every tab in all nine themes at 360px — no
  console errors, no page errors, no loose overflow. The 45 elements past
  the right edge on the routines tab are all inside `timeline-scroll` and
  the tab bar, which is what a horizontal scroller is.

- **Tests: 226 unit + 84 browser.**

**2026-09-28 — `tasksh-v41`**

- **Added: a real caption style editor with a live 5-second preview.** The
  preview runs with or without a clip — a sample loop with a deliberate
  pause in it, so line breaking is visible while you tune — and it renders
  through **the same `drawCaptions` the exporter uses**. A preview drawn by
  different code than the export is worse than no preview.
  - Editable: font (4 stacks), size, weight, letter spacing, words per line,
    uppercase, vertical position, alignment, text/spoken/chip/outline
    colours (8 swatches plus a native picker) and outline width.
  - **Four highlight behaviours**, because "karaoke" is a motion decision as
    much as a colour one: none, colour, pop (one word at a time, scaling in
    over 120ms) and chip (spoken word on a filled rounded rect, drawn by
    hand because `roundRect()` is still missing on enough Android webviews).
  - Every value is clamped by `CAPTION_LIMITS` and weights snap to hundreds;
    a 0.2 font size is one word per screen and a baseline past 0.92 sits
    under Instagram's UI.
  - Words-per-line **re-chunks live** rather than being baked at transcribe
    time — it was stored before, which meant the setting silently did
    nothing until you re-transcribed.

- **Fixed: the titlebar was squashed.** Measured at 360px: the 12-hour clock
  was wrapping onto two lines, which made the whole bar **55px** tall and
  left the right-hand controls 197px wide. Now 24-hour, `nowrap`, tabular
  figures; icons 24→22px with a 6px gap; the three decorative mac dots hide
  below 400px. **Bar is 47px, clock is one 13px line, controls 173px.**

- **Changed: the tab bar scrolls again, on purpose.** v39 fitted seven tabs
  into 360px by halving the padding, which fixed overflow and made the row
  look crushed. Padding is back to 13px and the bar scrolls, with a fade
  mask on the right edge so it reads as scrollable rather than clipped, and
  `changeTab()` pulls the active tab fully into view. The v39 "zero
  overflow" test was replaced by one asserting the opposite contract.

- **Fixed: the achievement toast was eating taps on the whole top bar.** It
  is `position: fixed; top: 16px` and clickable, so for its entire lifetime
  it covered the titlebar and the tab bar. This is exactly what
  gate.spec's pointer-events test is for — it missed it because it
  hit-tested the *last* tab, which has been legitimately off screen since
  the bar started scrolling, so it was measuring empty space. Now it
  hit-tests the **active** tab, immediately went red, and the toast moved to
  the bottom where the app's other toasts already live.

- **Tests: 214 unit + 84 browser.** Four more mutations on the style
  sanitiser, four reds.

**2026-09-28 — `tasksh-v40`**

- **Removed: the ambient background, entirely.** Not the toggle — the thing.
  `AmbientBackground`, the four `.amb-*` layers, the drifting blobs, the
  dust, the stars, the film grain, the `--blob1..3` and `--grain-opacity`
  variables, the per-theme `ambient` block in all six themes, and the
  settings switch. **16.7 KB of source.** A browser test now asserts zero
  `.amb-layer` nodes and `background-image: none` on `.app-root`, so it
  cannot creep back.
  - One thing to know: `--time-warm` had exactly two consumers, both ambient
    layers. The time-of-day *phase* still exists (the companion reads it) but
    it no longer paints anything.

- **Added: a red → cyan wash behind ordered cards.** Same hue ramp v36
  introduced for routine borders (352° → 171° the warm way round), now a
  fill behind routines and habits, positioned by list order.
  - Alpha peaks at **0.16** and fades out by 80% of the card width, so long
    labels always end on flat panel colour. Measured: the amber middle of the
    ramp at 0.16 over `#14171C` leaves roughly **9.8:1** against `--text`.
    At 0.30 it drops under 7:1 and starts reading as a highlight.
  - Lightness is 0.60 here versus 0.64 on the border — a large area of a
    colour reads brighter than a 3px line of it.
  - A completed routine or habit drops the wash along with its border, so
    "done" still reads without reading the text.

- **Added: AI CAPTIONS, the second tool.** Pick a clip under 60s, get
  word-timed captions burned in. Three styles: clean, karaoke, word-pop.
  - **Groq `whisper-large-v3-turbo`, called straight from the phone.**
    Verified before building: `api.groq.com` answers CORS preflight with
    `access-control-allow-origin: *`, so no worker proxy sits in the path.
    Free tier is 28,800 audio-seconds/day — about 480 clips of this length.
  - **Only the audio leaves the device, ~1.9 MB of it.** A 60s phone clip is
    60–150 MB and Groq's free tier caps uploads at 25 MB, so the audio is
    stripped to 16 kHz mono and packed into a hand-written 44-byte WAV
    header. Whisper resamples to 16 kHz internally anyway.
  - **Burn-in is local, on the phone's own encoder.** WebCodecs supplies
    hardware H.264 but deliberately no container; `mediabunny` supplies the
    MP4 muxer. The original audio track is **copied through without
    re-encoding**, which also sidesteps the patchiest codec on Android — the
    AAC *encoder*.
  - Caption quality is the chunker, not the model: max 3 words and 22
    characters a line, a break on any pause over 350 ms, a break after
    sentence punctuation, a 250 ms minimum on screen clipped so two lines
    can never overlap, and a bottom safe area at 82% of frame height so
    Instagram's UI doesn't cover them.
  - **"check phone" encodes a real one-second clip and re-parses it** rather
    than trusting `isConfigSupported()`, which can say yes on hardware that
    then fails at finalize. On the test machine: `real encode yes · 60ms`.

- **The one new dependency, and why.** `mediabunny` (MPL-2.0, zero transitive
  deps) breaks the no-dependencies rule in `AGENTS.md` deliberately. The
  alternative was ~1,500 lines of hand-written MP4 box offsets where a
  mistake yields a file that plays locally and fails on Instagram.
  ffmpeg.wasm was rejected at ~30 MB — 65× this entire app.
  - **Measured and then fixed:** importing `ALL_FORMATS` + `Conversion` took
    the bundle from 446 KB to **1.0 MB**. Importing only `MP4`, `QTFF` and
    the pieces actually used, and hand-writing the WAV encoder instead of
    using the generic conversion pipeline, brought it to **782 KB**. If that
    still feels heavy, the next step is a separate lazily-loaded bundle.

- **Tests: 207 unit + 81 browser.** New: `captions.test.mjs` (23) and five
  browser tests including a genuine end-to-end — encode a clip, burn three
  caption lines in, re-parse the output MP4 and check its dimensions and
  duration survived. Eight mutations checked, eight reds.

**2026-09-27 — `tasksh-v39`**

- **Added: a TOOLS tab, and the first tool — a pomodoro.** Work → short
  break ×N → long break, every length editable, all four clamped
  (`POMO_LIMITS`) so a mistyped `250` can't mint four hours of coins.
  - **It rings with the screen off.** Android suspends JS timers and the
    audio context the moment the app is backgrounded, so an in-app beep is
    the nice case, not the reliable one. Starting a block posts its end time
    to the worker (`POST /timer`), and the cron that already runs every
    minute for routines fires a real push. Resolution is therefore one
    minute — stated in the UI rather than hidden, because a focus timer that
    lies about when it rang is worse than one that admits it rounds. Pausing
    withdraws the pending push.
  - **Time is absolute, never counted down.** The session stores `endsAt`,
    not a remaining number, so sleeping the phone can't desynchronise it.
  - **A finished focus block pays coins** — one a minute, capped at 60, so a
    long block can't out-earn a hard daily quest. Breaks pay nothing.
  - A screen wake lock is held while a block runs, which is what makes the
    in-app ring land on the right second instead of whenever you look again.

- **Fixed: an abandoned block paid out.** Catch-up ("what happened while the
  app was closed") started life as a mount effect, and React ran the
  per-tick completion effect in the same pass with the *pre*-catch-up
  session still in scope. So a block that ended five hours ago took the
  stale path AND the normal path: it rang and paid. Now `resolveBootPomodoro`
  resolves everything *before* the first render commits, and it is pure, so
  the six cases are unit-tested. Anything more than two hours overdue is
  treated as abandoned — the phone was in a pocket, not on a desk.

- **Added: inventory items can be edited.** Tap the label to rename or
  change difficulty in place. Delete already existed (`✕` → `sure?`) but was
  invisible enough to be reported missing, so every row now says
  `tap to edit`. Changing the difficulty of an item that's in today's draw
  now refills that slot from the rest of that difficulty, instead of leaving
  it sitting in the old slot paying the old slot's coins.

- **Fixed: the seventh tab hid two tabs.** Adding TOOLS pushed both it and
  the pet tab off screen — measured at 100px of overflow on a 390px viewport
  and 130px at 360px. Since `.tabs` scrolls, there was no visual clue: a
  brand-new feature was simply invisible. Tab padding went 14px → 7px and
  tracking 0.04em → 0.02em, which brings overflow to **0px at 360px**, and
  `changeTab` now scrolls the active tab into view for the cases that still
  overflow (a long pet name). A test asserts zero overflow at 360px, so an
  eighth tab fails before it ships.

- **Fixed: v38's cloud backup said "too soon" when it meant "already
  saved".** The first automatic push fires ~2s after you turn it on, so
  tapping *back up now* immediately hit the worker's 5-minute flood guard
  and painted a red 429. It now reads `already saved 2m ago · next in 3m`,
  and turning it on says `first backup running in the background…` instead
  of doing it silently.

- **Tests: 184 unit + 76 browser.** New: `pomodoro.test.mjs` (26),
  `worker/timer.test.mjs` (16), `tools.spec.mjs` (15). Eleven mutations
  checked, eleven reds — including one that only the browser test caught
  (neutering the boot resolver lets an abandoned block pay out again).

**2026-09-27 — `tasksh-v38`**

- **Fixed: the app could not update itself, so updating meant destroying the
  data.** `index.html` registered the service worker and did nothing else —
  no `reg.update()`, no `updatefound` handler, and the one `controllerchange`
  listener in `app.jsx` only refreshed the version badge. A new worker would
  install and activate (`sw.js` calls `skipWaiting`), but the *page* carried
  on executing the `bundle.js` already in memory. An installed PWA resumed
  from the launcher is often not a fresh navigation, so it could sit on old
  code indefinitely. The visible symptom was "I deployed and nothing
  changed", and the folk remedy for that is **clear site data** — which also
  wipes `localStorage`, i.e. every task, habit, routine and XP point. Data
  was being destroyed to fix a cache.
  - The app now checks for a new worker on mount, on every return to the
    foreground, and every 30 minutes.
  - When a new build takes over: **reload immediately if the app is hidden
    and nothing is being typed, otherwise show a tap-to-reload bar.**
    `decideUpdateAction(hidden, typing)` is a pure function with three tests,
    because "reload the page out from under someone mid-sentence" is the
    failure mode that makes people distrust auto-updates.
  - New **VAULT → APP-UPDATE** row: `check now`, and `reload app code`, which
    unregisters the worker and deletes every cache **without touching
    `localStorage`**. That is the "clear site data" people reach for, minus
    the part that loses the data. It arms before it fires.
  - `index.html` now stashes the registration on `window.__swReg`.
    `getRegistration()` races the load listener on a cold start and resolves
    `undefined`, which made an update check a silent no-op exactly when it
    mattered.

- **Added: encrypted cloud backup (VAULT → CLOUD-BACKUP).** A snapshot is
  pushed to the worker on app open, at most once an hour, and restored
  anywhere with a 31-character recovery code.
  - **The server cannot read it.** AES-GCM-256 via WebCrypto (no new
    dependency), key derived with PBKDF2-SHA256 at 200k rounds from a code
    that never leaves the device. The worker stores an opaque string under
    `bk:{id}` and has no way to decrypt it.
  - **Why encrypted at all, for a single-user app:** the only thing guarding
    the URL is a 10-character id, and ids leak — `deviceId` was printed in
    the app itself for the old widget feed. Anything printed once is public
    forever, so the id is treated as public and the payload is treated as
    the secret.
  - The recovery code uses **Crockford base32** (no `i`, `l`, `o`, `u`) and
    parsing normalises the classic misreads `i/l → 1` and `o → 0`, because
    this code gets read off one screen and typed into another phone.
  - **The snapshot never contains its own decryption key**, and never the
    `deviceId` — a restored phone must not clone the push subscription. The
    cloud config also joined `SENSITIVE_KEYS`, so a plaintext *file* export
    can't hand over the key to the encrypted *cloud* copy.
  - Server-side: 10-char id regex, 2MB cap, a 5-minute flood guard, and
    rotation of the previous snapshot to `bk:{id}:prev` so a bad push cannot
    eat the only good one.
  - **Verified end to end** (`cloud.spec.mjs`): turn it on in a real browser,
    push, throw the whole profile away, restore from the code on a blank
    one — habits, notes and the API key all come back, and the uploaded blob
    is asserted to contain none of `tasksh`, `habits`, `drink water` or the
    key itself.

- **Removed: the KWGT widget feed** (`GET /next`, the VAULT → WIDGET-FEED
  row, `KWGT-WIDGET.md`). The endpoint still worked — it was returning live
  data the day it was deleted — but the widget itself had stopped working on
  the phone and wasn't wanted. Dead surface area with a public device id in
  it is worse than no feature.

- **Fixed: `release.sh` could only ever add files.**
  - `worker/*.test.mjs` is now globbed instead of listed by name. Listing is
    how `worker/next.test.mjs` sat in three release zips without ever
    reaching the repo.
  - `*.svg` is globbed too. v37 shipped `notification-badge.svg` in the zip
    and it never landed — the only file needed to redraw the badge existed
    nowhere but a downloads folder.
  - A payload can now list retired paths in `remove.txt`.
  - The script updates itself, by **rename rather than overwrite**: bash
    reads a running script by byte offset, so truncating it mid-run makes
    execution resume in the middle of a different line.

- **Tests: 141 unit + 59 browser.** New: `cloud.test.mjs` (30),
  `worker/backup.test.mjs` (15), `cloud.spec.mjs` (6). Every one was
  verified by reverting its fix and confirming it goes red — ten mutations,
  ten reds, including one that only the recovery-code parser caught
  (restoring `i`/`l`/`o` to the alphabet breaks round-tripping).

**2026-08-16 … 2026-09-27 — `v31` through `v37`, in brief**

These shipped without prose entries; recorded here so the gap isn't silent.

- **`v31`** — Gemini's new `AQ.` key format (the old `AIza` keys retire in
  September 2026); notes moved into the vault; double-tap a timeline block to
  complete it.
- **`v32`** — `GET /next` widget feed; `/sync` no longer gated on
  `notifyEnabled`, which had left the feed frozen for anyone with
  notifications off; `duration` added to the sync payload.
- **`v33`** — `VAPID_CONTACT` was still `mailto:youremail@example.com`, and
  the key rotation before it hadn't bumped the cache tag, so phones kept
  serving a bundle with the old public key and every push 403'd.
- **`v34`** — the export named eight `localStorage` keys by hand and silently
  dropped the other fifteen; it now sweeps every `tasksh.*` key. Opt-in
  "export with API keys" added.
- **`v35`** — good and bad habits merged into one list with ✓/✗ marks,
  separate reward and penalty values, opposite-pairing.
- **`v36`** — routine colour gradient by hue (RGB interpolation went grey at
  the midpoint); quest reorder as a *mode*, because inline arrows pushed
  delete off the edge at 360px; delete confirmation; a harder level curve
  with a correction loop after finding that standing exactly on a level
  boundary read one level low; daily quests drawn per difficulty, paying
  coins only.
- **`v37`** — the notification badge was `icon-192.png`, which is 100%
  opaque; Android discards a badge's colours and fills its *alpha* channel,
  so the silhouette was the entire square and the status bar showed a white
  block. Replaced with an 8.6%-opaque `>_` glyph. Notification title became
  the routine name instead of "tasks.sh".

**2026-08-02 — `tasksh-v29`**

- **Added: four more free providers.** The pool now routes **Cerebras**
  (`csk-…`), **NVIDIA NIM** (`nvapi-…`), **GitHub Models** (`ghp_…`,
  `github_pat_…`) and **Mistral**, on top of v28's Gemini/Groq/OpenRouter.
  All four speak OpenAI `chat/completions`, so no new request shape was
  needed — each is one row in `PROVIDERS` (worker) and `KEY_PROVIDERS`
  (client).
  - **Cerebras is the one that matters:** 1M tokens/day free, no card. That
    is far more headroom than everything else here combined.
  - **Mistral keys have no prefix** — they're bare 32-char alphanumerics,
    indistinguishable from noise. Rather than guess (and mis-route someone's
    key to OpenAI, which fails looking exactly like a bad key), they're
    accepted only as `mistral:YOUR_KEY`. The gate says so when it doesn't
    recognise what you pasted.
  - **Per-provider token caps.** Cerebras' free tier caps context at ~8K and
    GitHub Models at 4K output; asking for v28's 1200 tokens 400s outright.
    Each provider can now declare `maxTokens`, and the provider's cap always
    wins over the caller's preference.
  - **Per-provider model fallback.** If a model 404s or has been
    decommissioned, the next model for that provider is tried. A 401/429 does
    *not* trigger this — that's a key problem, so it bails immediately and
    lets the pool rotate keys instead of burning the model list.
  - **NVIDIA opts out of JSON mode.** NIM accepts `response_format` on paper
    but rejects it per-model. Any provider can set `jsonMode: false`; the
    prompt still demands JSON and the parser already tolerated prose.
    Separately, a JSON-mode 400 now retries the *same* model bare rather than
    dropping to a weaker one.
  - **Quota cooldown is no longer Google-shaped.** v28 parked every
    rate-limited key until midnight *US Pacific* — correct for Gemini, wrong
    for everyone else, who reset at midnight UTC. A Groq key was being held
    offline for up to 8 hours after its quota had already come back.
    `resets: "utc" | "pacific"` per provider fixes it.
  - The gate lists each provider's actual free allowance, and names the
    provider live as you type so a mis-pasted key is obvious before you
    submit. GitHub tokens get the `models`-scope warning at paste time —
    without that scope a PAT 401s with no explanation.
  - New warning when **every** key in the pool is the same provider: one
    outage takes the assistant down. (The 2+ Gemini warning is separate and
    stronger — those keys share one quota and add literally nothing.)
  - Adding a **second** key now keeps the gate open. Building a pool meant
    reopening the screen once per key.

- **Fixed: a brand-new user was congratulated for a level they never earned.**
  The starter data ships with 100 XP of logged history, which is exactly
  level 2, and the level-up check treated "no `seenLevel` recorded" as
  "started at level 1" — so first launch opened with a full-screen **LEVEL
  UP** celebration, over the tab bar, before the user had done anything.
  Importing a backup did the same. Found while writing browser tests for the
  key gate: the reward overlay was intercepting the clicks.
  - First run (and any save with no `seenLevel`) now records where you
    actually are and stays quiet. Only levels crossed *while using the app*
    are a moment.
  - Verified both directions: a fresh profile shows no overlay, and a genuine
    crossing still fires once and never again after dismissal.

- **Verified:** 98 tests. 28 provider-routing (prefix order, explicit
  `mistral:` tag, client/worker table agreement, reset clocks), 20 request
  shape against a stubbed fetch (token caps, JSON retry, model fallback,
  401/429 bail-out), 22 client detection and key masking, 28 browser tests
  driving the real gate (all 7 providers detected live, first key closes /
  second key keeps open, pool warnings, key removal, first-run and genuine
  level-up). No uncaught page errors.
- Bumped service worker cache to `tasksh-v29`.

**2026-08-02 — `tasksh-v28`**

- **Added: multi-provider AI keys.** The pool now accepts **Groq**,
  **OpenRouter** and OpenAI-compatible keys alongside Gemini. The provider is
  detected from the key prefix (`AIza…` / `gsk_…` / `sk-or-…` / `sk-…`), so
  you just paste a key and it routes itself.
  - **This is the fix that actually adds capacity.** Several Gemini keys from
    one Google account share a single *project* quota and give you nothing;
    a Groq key is a genuinely separate pool. Groq's free tier is also large
    (~1K requests/day on llama-3.3-70b) and needs no card.
  - Two request shapes are supported: Gemini's own protocol, and the
    OpenAI `chat/completions` format that Groq/OpenRouter/OpenAI all speak.
    `contents[]` is translated to `messages[]` (with `model` → `assistant`)
    so the same conversation history works everywhere.
  - Failover is provider-agnostic: `withKeyPool()` doesn't know or care which
    provider it just tried, so a Gemini key hitting its daily cap falls
    through to a Groq key automatically.
  - Model discovery is now **lazy** — a Groq-only user never pays for a
    Gemini `ListModels` call.
  - `/ai-verify` validates any provider: Gemini via ListModels (free), the
    others via a 5-token real call.
  - The key list labels each entry with its provider, and the
    shared-quota warning now appears **only** when you actually have 2+
    Gemini keys, instead of always.
- **Verified:** 17 unit tests on provider detection and request translation
  (prefix ordering, endpoint, bearer auth, role mapping, JSON mode, 429 and
  network errors), browser tests for a mixed Groq+Gemini pool, plus the full
  regression — all 6 tabs, links, tags, XP, export, offline boot and 60fps at
  every size.
- Bumped service worker cache to `tasksh-v28`.

**2026-08-02 — `tasksh-v27`**

- **Fixed: claiming a reward could push your XP negative and demote you.**
  Reported from a live screenshot showing **−35 XP at level 1** with 155
  earned and 40 lost. `computeTotalXP` subtracted reward spending from the
  same number that drives your level, so spending 150 XP on rewards you had
  legitimately earned knocked you from level 2 back to level 1 — and the
  donut showed "earned 155 / lost 40" while silently hiding the 150 spent.
  - Split into two values: **level XP** (lifetime, `earned − lost`, floored
    at 0, never touched by spending) and **spendable balance**
    (`earned − lost − spent`) which is what rewards are paid from.
  - The donut now shows a Spent segment and a "level progress" row, so the
    numbers add up on screen.
  - Balance floors at 0 for pre-v27 saves that were already overspent.
  - Bad habits still reduce level XP — that is the point of them.

- **Added: multiple API keys.** Store up to 10; the worker tries them in
  order and skips any that are rate-limited, so one key hitting its daily
  cap no longer takes the assistant offline.
  - Exhausted keys are **remembered**, not re-probed on every request —
    repeatedly retrying dead keys is a known way to make a large pool
    *slower* than a single key. Cooldown is quota-aware: a per-minute limit
    clears in 90s, a daily one parks until Google's midnight-Pacific reset.
  - An invalid key is skipped, not cooled. A genuine server error stops
    immediately rather than burning the whole pool.
  - **The UI states the real caveat:** Gemini enforces quota per Google
    *project*, not per key, so several keys from the same account share one
    pool and add nothing. Extra capacity needs keys from different accounts.
  - Migrates the old single-key value automatically and keeps it in sync, so
    a phone on a cached pre-v27 bundle still works.

- **Verified:** 8 unit tests on pool failover (fallthrough, cooldown, skip-
  on-next-request, invalid keys, all-exhausted, server errors, all-cooling
  fallback, reset window), the exact XP scenario from the screenshot, claim
  behaviour at sufficient and insufficient balance, plus the full regression
  — all 6 tabs, links, tags, companion, export, offline boot, reduced motion
  and **60fps at phone, laptop and desktop sizes**.
- Bumped service worker cache to `tasksh-v27`.

**2026-08-02 — `tasksh-v26`**

- **Fixed: AI error 400.** Gemini rejects a conversation history that starts
  with a `model` turn or repeats a role on consecutive turns — and both
  happen in normal use here: the pet speaks first when no key is set, and
  applying a diff appends a second pet line right after its reply. Reproduced
  all five failing shapes, then normalised the history (drop leading model
  turns, merge same-role runs, ensure it ends on a model turn). Upstream
  errors now surface Google's actual reason instead of a bare status code.

- **Changed: calm mode → ambient background toggle.** Switches between the
  drifting gradients and the original flat black. Persists across reloads.

- **Added: links.** Any routine, quest habit or vault card can be linked to
  any other, in any combination — a "planting" routine, quest and vault card
  are one real act tracked three ways, so ticking one now ticks them all.
  - Links are stored once, **undirected**, so propagation works both ways
    without the user thinking about direction.
  - **Single-hop by design.** A→B→C does not cascade; one tap can't ripple
    through an entire graph and become impossible to undo. Link A→C
    explicitly if you want that.
  - Unticking propagates too, so a mistaken tap is fully reversible.
  - Link button on routine rows, quest cards and vault cards.

- **Added: quest filtering and tag control.**
  - Filter habits by life area (all / Work / Fitness / Health / Self-Dev).
  - Radar switches between the 4 broad areas and the finer tags.
  - **Tags are now editable** — rename, add and remove, grouped by area.
    Renaming keeps the underlying key, so habits never lose their tag.
    An area can't be emptied of tags (habits there would have nothing to
    resolve to). Reset-to-defaults included.

- **Fixed: two pre-existing bugs found during testing.**
  - The Today tab's routine toggle played the *error* sound and drained the
    pet as if a bad habit had been logged — a v23 edit had landed the
    `badHabit` emit on the wrong function. Completing a routine there also
    never propagated.
  - As a result, logging an actual bad habit had **no** effect on the pet
    since v23. Both restored and covered by tests.

- **Fixed: frame-rate regression, diagnosed by measurement.** Ambience-inside-
  the-panel had dropped large screens to 13–29fps. Isolated each layer rather
  than guessing:
  - **34 star elements each animating `opacity`** = 34 repaints per frame.
    Now one animation on the container with static per-star opacity.
    *(43 animating elements → 10.)*
  - An animated `::after` on the blob layer: a pseudo-element can't get its
    own compositor layer, so animating one repaints its parent every frame.
    Folded into the parent's background. *(+17fps)*
  - `scale: 3` is a separate property from `transform`, so a promoted layer
    was rasterising at the *scaled* size, discarding the downscale saving.
    Folded into `transform`.
  - Above 900px the stack collapses to a single layer; above 1240px the
    drift is dropped entirely (a ~2% drift across a 1320px panel can't be
    seen, but compositing it every frame can be felt).
  - **Result: 1920px 16→52fps, 1366px 29→60fps, phone 60fps. 60fps while
    scrolling at every size.**

- **Verified:** 16 unit tests on link logic (undirected, single-hop,
  idempotent, untick, prune), browser tests for propagation in every
  direction, tag rename/add/delete with the last-tag guard, the ambience
  toggle, plus the full regression — all 6 tabs, companion, export, offline
  boot and reduced motion.
- Bumped service worker cache to `tasksh-v26`.

**2026-08-01 — `tasksh-v25`**  ·  *one companion*

- **Merged the `pet` and `ai` tabs into one.** They were two chat boxes
  talking to the same model: the thing with a face couldn't change anything,
  and the thing that could change things had no personality. Now there is
  one creature — it replies in character, and when a message implies a
  change it hands over a reviewable diff **in the same conversation**.
  - The tab is named after your pet (`pip` by default).
  - New `POST /companion` worker endpoint returns `{reply, actions}` in a
    single call instead of two round trips to two prompts.
  - **The trust boundary did not move.** Actions are still re-validated by
    `sanitiseActions()` and still applied only after you approve the diff.
  - If the model returns prose instead of JSON, the pet speaks it rather
    than erroring — a companion that goes silent on a parse failure is
    worse than one that just talks.
  - Stats collapse behind a toggle so the conversation gets the space.
  - Local greetings still come from the offline voice engine, so the pet
    is never mute without a key.
  - Removed ~390 lines of now-dead code (`PetView`, `AIView`,
    `requestPetReply`, `requestAIActions`). `/pet` and `/ai` remain on the
    worker, annotated as legacy, because a phone on a cached pre-v25
    bundle still calls them until its service worker updates.

- **Fixed: ambience was invisible inside the app.** Reported after v24 —
  the layers were `position: fixed` *behind* `.panel`, which is opaque and
  full-bleed on phones, so it covered them entirely. The layers now render
  **inside** the panel with content lifted above them, and use their own
  stronger gradient set (the originals were tuned for a full viewport where
  they overlap heavily, and washed out in a narrower panel).

- **Fixed: a serious frame-rate regression that fix introduced.** Measured
  **13fps** on a 1366px laptop. Diagnosed by isolation rather than guesswork:
  - The whole ambient stack was being rendered **twice** — fixed behind the
    panel *and* scoped inside it. On a laptop the panel covers most of the
    viewport, so the outer copy was paying full cost to composite pixels
    nobody could see. Removed. *(+17fps)*
  - `.app-root::before/::after` were v22 leftovers animating two
    full-viewport gradient surfaces behind that same opaque panel. Replaced
    with one cheap static gradient for the margin area. *(+18fps)*
  - Gradient layers now rasterise at **1/3 resolution and scale up** —
    radial gradients have no high-frequency detail so the upscale is
    invisible, but the painted area drops ~9x. *(+13fps)*
  - Dropped `mix-blend-mode` on the grain (forces a backdrop re-read every
    frame) and `contain: strict` (forced a composited layer per element,
    multiplying memory bandwidth on large panels).
  - Above 900px the grain is hidden and the wash dialled back — the
    subtlest layers are the least visible on a big screen, so shed them
    rather than drop frames for effects nobody can see.
  - **Result: 1920px 17→46fps, 1366px 13→60fps, phone 60fps.**

- Bumped service worker cache to `tasksh-v25`.

**2026-08-01 — `tasksh-v24`**  ·  *progression*

Last of the three-release arc. v22 built the atmosphere, v23 added the
companion, this closes the loop with things to earn.

- **Fixed: the ambience was invisible inside the app.** The v22 layers were
  `position: fixed` *behind* `.panel` — but `.panel` has an opaque
  background, and on phones it's full-bleed, so it covered them completely.
  You only ever saw ambience in the margins on a wide desktop window.
  - `AmbientBackground` gained a `scoped` mode rendering the same layers
    absolutely **inside** the panel, with all real content lifted to
    `z-index: 1`.
  - The blob gradients were also authored for a full viewport where they
    overlap heavily; inside a narrower panel they washed out. The scoped
    layer now uses its own stronger four-blob set driven by the theme's own
    accents, plus a counter-drifting second layer so it never reads static.
    Measured colour spread across the panel more than doubled.
- **Added: achievements.** 21 total, 7 of them hidden until earned.
  Evaluated as **pure predicates over a snapshot** of existing data rather
  than tracked incrementally, so they cannot desync and a new achievement
  added later awards retroactively. Unlocks queue into a self-dismissing
  toast.
- **Added: coins.** Earned from achievements and level-ups. Deliberately
  unspendable for now — v24 establishes the economy; a shop would need
  balancing against content that doesn't exist yet. Purely additive avoids
  designing a broken sink.
- **Added: level reward screen.** Replaces the silent level change with a
  moment: level, title, coins earned, themes unlocked, whether the pet is
  evolving, and what's next.
  - Crossing several levels at once (big XP import, long absence) reports
    **every** theme unlocked in the span — "Abyss +2 more" — rather than
    only one landing exactly on the new level.
  - Fires once per level via a `seenLevel` marker, so a level-up that
    happened while the app was closed still celebrates on next launch, and
    restoring an older backup won't replay it.
- **Added: achievement gallery** inside the themes sheet, with earned/locked
  states, coin values, and a count of hidden ones still undiscovered.
- **Added:** `tasksh.meta.v1` for one-off flags (seen level, hidden-achievement
  triggers, calm-session count) rather than a key per flag.
- **Verified:** achievements fire and pay out, the toast queues, the reward
  screen fires once and reports multi-level unlocks correctly, the gallery
  hides hidden entries, all 7 tabs render clean, export excludes achievement
  and pet data, boots offline, reduced-motion respected, 43fps with every
  system running at once.
- Bumped service worker cache to `tasksh-v24`.

**2026-08-01 — `tasksh-v23`**  ·  *the pet*

Second of three. v22 built the atmosphere; this adds the companion that lives
in it. Achievements, coins and the level-reward screen are v24.

- **Added: a pet.** New `pet` tab with a creature that grows, reacts and
  talks. Seven forms — Spark → Sprout → Drift → Ember → Cirrus → Solenn →
  Aurelis, unlocking at levels 1/3/6/10/14/17/20 against the v22 curve.
  - **One parametric SVG, not seven files.** Every form shares a body plan
    (round body, big eyes, ear/horn pair, tail, aura) and the stage dials
    each part. It stays recognisably the *same* animal as it grows, which
    is the point of an evolution line, and a new stage is a table row plus
    a few numbers. Late forms gain a neck, wings, back spines and a crown.
  - Colours come from theme variables, so the pet reskins with the app.
  - viewBox was sized from **measured** bounds of all 7 forms at their
    largest mood, after finding late-stage horns and tails were being
    clipped. Verified 0/23 renders clipped.
  - Readable down to 28px for future list/titlebar use.
- **Added: pet stats.** Happiness, energy, friendship, intelligence, plus a
  derived mood (never stored — same principle as XP). Stats decay against
  *real elapsed time*, so a pet left alone for days looks it, but gently:
  full decay takes about a week of total neglect. Friendship fades far
  slower than the rest.
- **Added: stat reactions to real behaviour.** Completing a habit, routine,
  task or vault entry, logging a bad habit, claiming a reward, entering
  calm mode and chatting all move the stats, via a small event bus so
  deeply-nested views don't have to thread callbacks. Effects live in one
  auditable table (`PET_EFFECTS`).
- **Added: hybrid voice.** Greetings, observations and reactions are
  generated **locally** from real state — streaks, completion counts, time
  of day, the pet's own energy — so the pet is never silent offline, with
  no key, or out of quota. Only open-ended chat calls Gemini, via a new
  `/pet` worker endpoint with a fixed persona that **cannot emit actions**,
  so no message can make it edit your data.
- **Added: evolution celebration.** Detected by comparing the form the
  user's level entitles them to against the last stage they actually saw,
  so a level-up while the app was closed still celebrates on next launch,
  and restoring an old backup can't replay evolutions already seen.
- **Fixed: a pre-existing state race in six toggles.** `willBeDone` was
  assigned *inside* a `setState` updater and read on the next line. React
  doesn't guarantee the updater has run by then — it happened to work when
  updates were synchronous. Found it because the pet's stats silently never
  moved. Now derived from current state before dispatching, in
  `toggleGood`, `toggleBad`, routine/vault/today toggles and `toggleTask`.
- **Verified:** stats respond correctly to each action type, evolution
  fires and does not replay, the pet renders on every theme, **60fps** with
  all pet animations running, the pet still speaks with the network fully
  blocked, and pet data stays out of backup exports.
- Bumped service worker cache to `tasksh-v23`.

**2026-07-31 — `tasksh-v22`**  ·  *atmosphere release*

First of three planned releases turning the app into a gamified companion.
This one is the foundation everything else plugs into: themes, ambience and
motion. The pet, achievements and reward screens land in v23/v24.

- **Rebalanced the XP curve.** The old curve put level 20 at 19,000 XP —
  roughly **238 perfect days**, which meant nearly all level-gated content
  would never be seen. New curve `12.5(L-1)(L+6)` reaches level 20 in
  **~103 days**. Two invariants held deliberately: level 2 still unlocks at
  exactly 100 XP, and **no level costs more than before**, so no save can
  be retroactively demoted — some players simply level up on upgrade.
  Verified the inverse is exact on every boundary from level 1 to 40.
- **Added: theme engine.** Six themes — Terminal, Moss (lv3), Dusk (lv6),
  Abyss (lv10), Ember (lv14), Aurora (lv20). Each changes background,
  panels, borders, text, accents, glow, particles and the PWA theme-color.
  - Driven by one `THEMES` table. Adding a theme is a config entry; no
    component changes.
  - **284 hardcoded hex values in the `<style>` block were converted to
    CSS custom properties.** This was the real work — without it a theme
    could only recolour a fraction of the UI. JS colour logic
    (`CATEGORY_PALETTE`, `AREAS`) deliberately keeps literals.
  - Locked themes show the required level and live progress, and are
    genuinely unselectable (verified: clicking one changes nothing).
  - A saved theme that's no longer unlocked (restored backup, older save)
    falls back to default rather than granting unearned content.
- **Added: ambient engine.** Four stacked layers — theme blobs drifting on
  96s/138s offset cycles, a time-of-day wash with a slow light ray, a
  particle field, and film grain. All CSS, no canvas and no rAF loop, so
  cost is compositor-only. Particle positions are memoised per theme so
  they don't jump on re-render.
- **Added: time-of-day ambience.** Morning / afternoon / evening / night,
  layered *over* the theme rather than replacing it, so "Ember at night"
  still looks like Ember. Night adds a star field. Re-checked every 2
  minutes, not every tick.
- **Added: calm mode.** Slows all motion (`--motion-scale`), lifts blur on
  the ambient layers, desaturates the panel and shows a breathing guide.
  Navigation stays fully functional.
- **Added: microinteractions.** Completion pulse ring and a floating +XP
  on habit completion; light-burst and screen-pulse keyframes ready for
  v23's level-up screen. All transform/opacity only.
- **Performance:** measured **60fps** both idle on the heaviest theme
  (Aurora, 16 particles + rays + grain) and while scrolling the Quest tab.
- **Accessibility:** `prefers-reduced-motion` disables particles, rays,
  the breathing guide and all one-shot effects while keeping the colours.
- Bumped service worker cache to `tasksh-v22`.

**Deliberately not done this release** (and why): glassmorphism was
requested but the app is flat terminal/Conky by design — `DESIGN.md`
explicitly forbids card shadows, and adding frosted panels would reverse
that. Confirmed with the owner: staying flat, richness comes from ambience
and motion instead.

**2026-07-31 — `tasksh-v21`**
- **Added: ambient animated background.** Two layers of oversized, very
  low-opacity colour blooms (cyan / amber / blue, all existing palette
  tokens) drifting on 96s and 138s cycles. The two cycle lengths are
  deliberately coprime-ish so they never resync into an obvious loop.
  Implemented as `::before`/`::after` on `.app-root` at `z-index: -1`, so
  it cannot affect layout, text contrast or hit-testing. Peak opacity is
  0.065 — the shift reads as ambient lighting, not animation.
  `prefers-reduced-motion` freezes the drift while keeping the gradients.
- **Changed: Life Areas radar now plots 10 sub-categories, not 4 areas.**
  Habits keep their `area` (which still drives all XP maths and the
  life-area cards) and gain an optional `sub`: Work → Deep Work / Admin /
  Learning, Fitness → Training / Movement, Health → Nutrition / Sleep /
  Mind, Self-Dev → Creative / Social. Editable via a new chip row in each
  habit's edit form; changing the area resets the sub to a valid one.
  - **No migration needed.** `subForHabit()` falls back to the area's
    first sub for untagged habits, so existing data populates the chart
    immediately and nothing has to be re-tagged.
  - Radar label anchoring is now angle-aware (`start`/`middle`/`end`)
    and the viewBox is padded horizontally, because centre-anchoring 10
    labels clipped the left and right ones. Verified 0 clipped labels at
    390px and 1366px.
  - The AI assistant understands `sub` too, and the worker validates that
    a supplied sub actually belongs to the chosen area.
- **Removed from Routines:** the stats row (`N/M today`, `🔥 best
  streak`, completion ring), the 7-day completion bar chart, and the
  per-row 7-day dot strips. `WeekChart` and `WeekDots` are deleted along
  with their CSS.
- **Fixed: the timeline was unreadable on mobile.** Measured on a packed
  14-routine day at 390px: the 24h span was compressed into ~312px, so
  **13 of 14 blocks rendered 3–20px wide and only 1 could fit a label**.
  It technically fit the viewport, which is why it never looked like an
  overflow bug — it was a legibility one.
  - The track now has a floor of 82px per hour (~1970px for a full day)
    and lives in a horizontal scroller, so blocks are wide enough to
    label. **11 of 14 now show labels, up from 1.**
  - Auto-scrolls to centre "now" on first paint, with a `now` button to
    return after browsing. Only scrolls once, so it never fights the user.
  - **Sticky labels:** a block starting left of the visible window keeps
    its label pinned at the edge, so the in-progress routine is never an
    anonymous coloured bar.
  - `overscroll-behavior-x: contain` stops a sideways swipe triggering
    browser back-navigation.
  - Redesigned the card: header with a done count, a thin completion bar,
    hour ticks that switch from 3-hourly to hourly when zoomed, an
    outlined "current" block, and a pulsing now-marker.
- **Verified:** nothing outside the scroll container exceeds the
  viewport, the page itself never scrolls horizontally, the scroller is
  clipped to the card, every *visible* block is labelled, jump-to-now
  works, all 6 tabs render clean, reduced-motion is respected, and the
  app still boots fully offline.
- Bumped service worker cache to `tasksh-v21`.

**2026-07-31 — `tasksh-v20`**
- **Fixed: AI responses were slow.** Root cause was Gemini's *thinking*
  mode, which is on by default for 2.5+ models — the model reasons
  internally before emitting a token, adding seconds of dead wait. This
  task is structured JSON extraction, not reasoning, so that work was
  pure latency.
  - Thinking is now disabled per request. The knob differs by
    generation and sending the wrong one is a hard 400, so
    `thinkingConfigFor()` maps it: 2.5 → `thinkingBudget: 0`,
    3.x → `thinkingLevel: "minimal"`, unknown non-flash → omitted
    entirely. Never both keys in one payload.
  - If a model rejects the config anyway, the request is retried once
    without it rather than failing.
- **Trimmed the system prompt ~33%** (504 → 340 tokens). It's re-sent on
  every request, so this cuts both latency and token spend with no
  change in behaviour.
- **Lowered `maxOutputTokens`** 2048 → 1600. The action list is capped at
  25 anyway, so the extra headroom only ever bought slower worst-case
  responses.
- **Added a live elapsed timer** to the thinking state ("thinking… 2.4s"),
  with a "taking longer than usual" note past 12s. A silent wait reads
  as broken; a counting one reads as progress.
- **Added server-side timing logs** — `wrangler tail` now prints the
  model used, wall-clock ms, and input/output/thinking token counts per
  request, so future latency questions can be answered with data.
- **Verified:** 14 tests on thinking-config selection across model
  generations (including the never-both-keys invariant), browser test of
  the live timer, plus full regression and offline boot.
- Bumped service worker cache to `tasksh-v20`.

**2026-07-31 — `tasksh-v19`**
- **Fixed: every AI request returned 404.** The worker had
  `gemini-2.5-flash-lite` hardcoded, and Google retired that ID. This was
  always going to happen — Google runs a rolling retirement schedule
  (2.0-flash died June 2026, 2.5-flash is slated for October) so *any*
  hardcoded model ID has an expiry date.
  - **Fix: the model is now discovered, not assumed.** The worker calls
    `ListModels` with your key, filters to ones supporting
    `generateContent`, and picks the best by preference order
    (`gemini-flash-lite-latest` → `flash-latest` → `3.5-flash` →
    `3-flash` → the 2.5 pair). If none match it falls back to any
    non-preview flash model, so an unrecognised future generation still
    works untouched.
  - Result cached in KV for 24h, keyed on the last 8 chars of the API
    key, so this costs one extra call per key per day.
  - A 404 mid-flight busts the cache, re-resolves once and retries, so a
    model retired *between* requests self-heals rather than erroring.
- **Fixed: verifying a key burned generation quota.** `/ai-verify` used
  to send a real prompt, so every paste — including retries after a typo
  — ate a request from the daily allowance. It now uses `ListModels`,
  which is free metadata, and additionally reports which model was
  selected.
- **Added: a 3-second cooldown between AI requests.** Repeatedly tapping
  ask on a failing request is the fastest way to exhaust a free-tier day.
  Rapid taps now show a countdown instead of firing. Verified: 5 rapid
  clicks produce 0 requests.
- **Improved: quota errors read like English.** A 429 now says "Daily AI
  limit reached. It resets at 12:30 PM IST" (Google's quota resets at
  midnight Pacific) rather than a raw status code, and no longer risks
  being mistaken for a key problem.
- **Added: `GET /ai-models?key=…`** — lists exactly what a key can call
  and which model was chosen. For diagnosing this class of failure with
  evidence instead of guesswork.
- **Verified:** 9 model-resolution tests covering the current retirement,
  older keys, unrecognised future models, cache behaviour, and invalid
  keys; plus browser tests for the quota message and spam guard.
- Bumped service worker cache to `tasksh-v19`.

**2026-07-31 — `tasksh-v18`**
- **Changed: the AI key is now entered in the app, not deployed as a
  worker secret.** Opening the `ai` tab with no key saved shows a short
  setup screen (link to Google AI Studio, three steps, one input). The
  key is verified against Google via a new `POST /ai-verify` endpoint
  *before* being saved, so a typo is caught immediately instead of
  surfacing as a confusing failure on the first real request.
  - Stored per-device in `localStorage` (`tasksh.aikey.v1`) and sent
    with each `/ai` call.
  - **Deliberately excluded from export/import.** Backups get shared and
    copied between devices; a credential doesn't belong in one.
  - **Never persisted server-side.** The worker forwards the key to
    Google and forgets it — `/ai` still touches no KV.
  - If Google later rejects the key (revoked, deleted, edited), the
    worker returns a distinct `bad_key` code, the app clears the stored
    key and returns to the setup screen with the reason shown, rather
    than repeatedly failing.
  - A `key` button in the tab header allows changing it later.
  - `GEMINI_API_KEY` as a worker secret still works as a **fallback** —
    a client-supplied key takes priority, so one deployed worker can
    serve several people each on their own free quota.
- **Verified:** 18 browser tests covering the whole key lifecycle —
  gate blocks the composer until a key exists, invalid keys are rejected
  and not saved, valid keys unlock and persist across reload, the key is
  forwarded to `/ai`, and a mid-session revocation cleanly bounces back
  to the setup screen with storage cleared. No JS errors.
- Bumped service worker cache to `tasksh-v18`.

**2026-07-31 — `tasksh-v17`**
- **Added: AI assistant (new `ai` tab).** Natural-language control over
  routines, vault habits, quest habits and rewards, plus read-only
  analysis ("what am I neglecting?").
  - **Architecture:** the app posts a trimmed snapshot of its own data
    plus the user's request to a new `POST /ai` endpoint on the existing
    notification worker. The worker calls Gemini `2.5-flash-lite` asking
    for a JSON **action list** — never prose the client has to parse
    loosely — then re-validates every action against a strict schema
    before returning it.
  - **Nothing is applied automatically.** The app renders the actions as
    a colour-coded diff (`+` add / `~` edit / `−` remove) with resolved
    entity names, e.g. `Anime / wind down: 9:30 PM → 10:00 PM`. Any row
    can be tapped to skip it, and nothing touches `localStorage` until
    Apply is pressed. This is deliberate: an LLM with direct write access
    would eventually destroy a long streak by misreading a request.
  - **The model is treated as untrusted input.** `sanitiseActions()` in
    the worker drops anything malformed — bad `HH:MM`, out-of-range
    durations or weekly goals, unknown ops, and critically any
    edit/delete referencing an id that isn't in the snapshot, so the
    model cannot invent ids and mutate arbitrary records. Labels are
    length-capped and the batch is capped at 25 actions.
  - **`applyAIActions()` preserves history.** Edits spread over the
    existing object rather than replacing it, so streak history,
    completion records and icons survive. Verified with an explicit
    regression test — a 3-day streak is byte-identical after a time edit.
    Untouched surfaces are never written, so unrelated `localStorage`
    keys can't be clobbered.
  - **Privacy:** streak history arrays are reduced to counts before
    leaving the device. Tasks and projects are never sent. The worker
    stores nothing — `/ai` does not touch KV.
  - **Cost:** free. Gemini Flash-Lite's free tier is ~1,000 requests/day
    against realistic usage of a handful. Until `GEMINI_API_KEY` is set
    as a worker secret, the tab shows a clear "not configured" message
    rather than failing obscurely.
- **Fixed: notifications delayed by Android Doze.** Pushes were sent at
  the `web-push` default priority, so Android batched them into
  maintenance windows with the screen off — reminders arrived minutes
  late or not at all until the phone was woken. Now sent with
  `{ urgency: "high", TTL: 300 }`; the TTL means a stale reminder is
  dropped rather than delivered long after it was useful. Worker-side
  only — no bundle change was needed for this part.
- **Verified:** 19 worker-validator unit tests, 15 apply-logic tests
  (including history preservation and id-collision safety), end-to-end
  apply + reload persistence, all 6 tabs rendering with no console
  errors, scroll regions intact, offline boot, and all four AI error
  paths (unconfigured / rate-limited / network failure / question with
  no actions) degrading gracefully.
- Bumped service worker cache to `tasksh-v17`.

**2026-07-29 — `tasksh-v15`**
- **Fixed: push arrived, but Chrome showed its generic fallback banner
  instead of the routine.** Symptom was a notification reading *"Tap to
  copy the URL for this app / Share / Open in Chrome browser"*, with no
  sound and no routine text — filed under the tasks.sh app, not Chrome,
  which is what identified it. That banner is Chrome's **mandatory
  anti-abuse fallback**: when a `push` event fires but
  `showNotification()` doesn't complete successfully, the browser is
  required to display *something* so sites can't silently receive push
  data invisibly. Root cause: the notification icon was referenced as a
  relative path (`./icon-192.png`), which fails to resolve when the
  service worker executes in the background with no open page to resolve
  against. Fixed by resolving it absolutely against the SW's own scope:
  `new URL("icon-192.png", self.registration.scope).href`, used for both
  `icon` and `badge`.
- Bumped service worker cache to `tasksh-v15`.

**2026-07-28/29 — worker debugging (no app version change)**
- **Fixed: worker read `env.VAPID_PUBLIC_KEY`, which was never set.**
  Only the private half had been set via `wrangler secret put`; the
  public half was referenced but undefined, so `setVapidDetails()` threw
  on every run. Since the public key isn't sensitive (it ships inside
  `app.jsx` in plain sight), it now lives in `wrangler.toml` under
  `[vars]` rather than as a secret.
- **Added per-step logging to the worker cron.** Previously every tick
  logged an indistinguishable `"* * * * *" - Ok` whether it matched a
  routine or not, which made remote debugging impossible. It now logs
  the IST time it computed, how many devices are subscribed, each
  device's synced routine times, which routines matched, and the
  send result — so `wrangler tail` tells a story instead of a status.
- **Diagnosed: no subscription had ever reached the worker.**
  `wrangler kv key list` returned `[]` across every earlier attempt. It
  started working after a clean uninstall/reinstall of the PWA;
  `wrangler tail` then showed `POST /subscribe - Ok` followed by
  `POST /sync - Ok`. Root cause never fully confirmed — most likely a
  stale cached bundle still pointing at the placeholder worker URL.
- **Diagnosed: a "failed" test that wasn't.** A test routine set for
  4:40 PM never fired because the subscription only completed at
  4:42:33. The cron only fires during the exact minute a routine starts,
  so there was nothing subscribed when 4:40 passed. Documented in
  AGENTS.md as a testing trap.
- **Fixed: notifications arriving very late once they worked.** Android
  **Doze** batches background network activity into periodic maintenance
  windows when the screen is off, and the `web-push` library sends at
  normal priority by default, so the OS felt free to defer delivery.
  Fix is to mark the push urgent.

  > ⚠️ **This fix is not yet committed to this repo.**
  > `worker/src/index.js` still calls `webpush.sendNotification(subscription, payload)`
  > with no options object. Until it reads
  > `{ urgency: "high", TTL: 300 }`, Doze delays persist. Worker-side
  > only — no rebuild, no cache bump, no phone reinstall required.

**2026-07-27 — `tasksh-v14`**
- **Added: real push notifications.** Notifications now appear outside
  the app, in the Android notification shade, with sound and vibration,
  when a routine starts — surviving the app being fully closed. This
  closes the "No real push notifications" known issue that had been open
  since the project started.
  - **App side:** a bell toggle in the titlebar requests permission,
    calls `pushManager.subscribe()` with the VAPID public key, POSTs the
    subscription to the worker, and syncs the device's routine times.
    Failures surface as a toast, never a crash — the button is safe to
    ship before the backend exists.
  - **Service worker:** `push` and `notificationclick` handlers. Click
    focuses an already-open window if there is one, otherwise opens a
    new one. `silent` is deliberately not set, so the OS supplies its
    default sound and vibration.
  - **Backend:** a new `worker/` directory — a Cloudflare Worker with
    `POST /subscribe`, `POST /unsubscribe`, `POST /sync`, and
    `GET /run-check-now` for manual testing, plus a **cron trigger
    running every minute** that checks whether any synced routine's
    `HH:MM` matches the current minute in IST. KV layout is
    `sub:{deviceId}`, `routines:{deviceId}`, and
    `fired:{deviceId}:{routineId}:{date}` as a dedupe marker with a
    2-day TTL so storage can't grow unbounded. Dead subscriptions are
    pruned automatically on a 404/410 from the push service.
  - Entirely within Cloudflare's free tier: ~1,440 cron invocations/day
    against a 100k/day limit.
  - **Deploys separately** from GitHub Pages — a Pages deploy does not
    update the worker, and vice versa.
- **Known limitation:** the worker only understands "starts at HH:MM
  daily." No weekday-only routines, no snooze, no skip-if-already-done.
- **Not verifiable at build time:** actual end-to-end delivery required a
  real Cloudflare account and a real Android device. The permission
  flow, failure handling and worker logic were verified; delivery was
  not. This is what the multi-day debugging session that followed was.


**2026-07-24 — `tasksh-v13`**
- **Fixed: routines timeline was unusable with a dense schedule.** With
  ~10+ routines in a day (reported via screenshot: School, Study, Karate,
  Shower, etc. all packed into a few hours), every routine drew on the
  *same* single row, so anything close together in time visually
  collided — labels overlapping, colors bleeding into each other. Fixed
  with proper interval-partitioning lane-packing
  (`packTimelineLanes()`, near `DayTimeline`): routines sorted by start
  time get greedily assigned to the first lane whose last item already
  ended, which is optimal for minimum lane count (classic "minimum
  lecture rooms" algorithm). `DayTimeline` now renders however many rows
  are needed and the track grows to fit. Verified with a 30-routine dense
  synthetic dataset: zero overlapping blocks in the same lane.
- **Fixed: hour axis labels (12a/3a/6a...) were invisible.** They used
  `top: -16px` inside `.timeline-track`, which has `overflow: hidden` —
  so they were being silently clipped the entire time, on every device.
  Moved them into their own `.timeline-hours` row above the (still
  clipped) track instead of relying on negative positioning inside it.
- **Fixed: a routine spanning past midnight (e.g. seed data's "Sleep",
  11pm + 7.5h) got its block cut off mid-label** ("Sl...") because its
  computed width pushed past the track's right edge and got clipped by
  `overflow: hidden`. Block width is now clamped to end exactly at the
  track edge (`Math.min(rawWidthPct, 100 - leftPct)`). Note: this clamps
  rather than wraps the overflow to a second segment at the start of the
  day — acceptable tradeoff for now, full tooltip info is still in the
  `title` attribute.
- **Redesigned the timeline legend.** Was `flex-wrap` chips that became
  an unreadable wall of fragments with many routines. Now a responsive
  grid (2/3/4 columns by viewport width) with each entry showing time +
  label, ellipsis-truncated, sorted by start time.
- **Removed the per-row "mark done" checkbox from the Routines list** —
  see the Routines feature list in HANDOFF.md and how to re-add it if wanted.
- **Added optional routine alternatives** — see the Routines feature list in HANDOFF.md.
- Bumped service worker cache to `tasksh-v13`.

**2026-07-23 — `tasksh-v12`**
- **Fixed: app looked like a phone simulator on laptops/desktops** — a
  narrow 640px card centered in an otherwise-empty page, no matter how
  wide the window was. See the "Desktop layout" section in HANDOFF.md for
  what changed (widened panel, capped line-length for list views,
  multi-column grids for card views, hover states, breakpoints at 900px
  / 1240px). Phones are unaffected — verified pixel-identical at 390px.
- Bumped service worker cache to `tasksh-v12`.

**2026-07-23 — `tasksh-v11` (routines scroll fix + redesign)**
- **Fixed: Routines tab barely scrollable / felt broken.** The hero clock
  card, quest stats, timeline, week chart, composer, and duration chips
  were all fixed (non-scrolling) siblings above `.task-list` — only the
  routine rows themselves scrolled, in a strip that measured ~117px tall
  out of an 852px screen. Every other tab (Today/Vault/Quest) wraps
  *everything* in one scrollable `.task-list` container; Routines and
  Tasks didn't. Restructured `RoutinesView` to match: the whole tab is now
  one continuous scroll region, same pattern as the others. Verified the
  visible scroll area went from 117px to 757px on a 852px-tall viewport,
  and that `scrollTop` actually moves.
- **Redesigned the Routines timeline.** Was a single flat cyan bar with
  raw 24h numbers (0/4/8/12/16/20/24). Now: 12-hour labels (12a/3a/6a...),
  visible hour gridlines, a dimmed overnight band (10pm-6am), a subtle
  "elapsed today" shading up to the current time, each routine gets a
  stable color from a new curated categorical palette (`colorForId()`,
  near `AREAS`) instead of one uniform color, wide-enough blocks show
  their label inline, and a color-key legend sits below the strip.
- **Fixed: some times displayed in 24-hour format.** Titlebar clock now
  forces `hour12: true` regardless of device locale (some Android phones
  default to 24h). Timeline hour labels switched from raw `0-24` to
  `12a/3a/.../12p/.../12a`. Everywhere else (`minutesToLabel`, the big
  IST clock) was already 12h — only these two were missed. Native
  `<input type="time">` pickers still follow the OS/browser's own locale
  setting; that can't be overridden from the web page itself without
  replacing them with a fully custom picker.
- **Expanded level titles + harder leveling curve.** Titles: Novice →
  Apprentice → Adept → Ranger → Knight → Vanguard → Wizard → Sage →
  Champion → Sentinel → Archon → Warlord → Mystic → Overlord → Ascendant
  → Legend → Mythic → Immortal → Transcendent → Eternal (20 total, up
  from 8) — past that, it appends a roman numeral ("Eternal II", "Eternal
  III"...) via `toRoman()`, so it never visually caps. XP curve changed
  from flat 100 XP/level to a quadratic one (`cumulativeXPForLevel`):
  each level now needs 100 more XP than the last to reach (100, 200, 300,
  400 XP for levels 2/3/4/5...). Level 2 still unlocks at exactly 100 XP
  as before, so no one gets retroactively demoted — only the climb from
  here gets steeper. Verified the math lands exactly on level boundaries
  for XP 0 through 10,000.
- **Added more color throughout the app.** New `CATEGORY_PALETTE` (8
  ANSI/terminal-inspired colors) + `colorForId()` hash function, used for:
  timeline blocks, a matching colored left-border on each routine row
  (same routine = same color in both places), vault habit cards (border +
  icon + progress ring), and project cards.
- Bumped service worker cache to `tasksh-v11`.

**2026-07-22 — `tasksh-v10` (scroll regression)**
- **Fixed: page wouldn't scroll on any tab, including desktop Chrome.**
  The `.tab-content` wrapper added for the tab-switch transition (see
  "2026-07-22" below) was a plain block element with no flex sizing.
  Every tab's actual scroll region (`.task-list`, always styled
  `flex: 1; min-height: 0; overflow-y: auto;`) depends on being a
  **direct** flex child of `.panel` (`display: flex; flex-direction:
  column`) to get a bounded height it can scroll within. Wrapping it one
  level deeper in an unstyled div broke that chain — `.tab-content` grew
  to fit all its content instead of being constrained, so everything
  taller than the panel just got clipped by `.panel`'s `overflow: hidden`
  with nothing to scroll. Fixed by making `.tab-content` itself
  `display: flex; flex-direction: column; flex: 1; min-height: 0;` — a
  transparent pass-through that restores the exact sizing chain that
  existed before the wrapper was added. Verified by forcing a short
  viewport and confirming `.task-list` scrolls (not just has
  `overflow-y: auto` set) on every tab, plus a full functional +
  offline regression pass.
- Note: the Routines tab's list area is fairly cramped vertically now
  (hero card + stats + timeline + week chart all stacked above it) —
  it does scroll correctly, but if it feels too tight on a real phone,
  a follow-up could collapse the week chart by default or shrink the
  timeline strip.
- Bumped service worker cache to `tasksh-v10`.

**2026-07-22 — `tasksh-v9` (tab bar / 100dvh)**
- **Fixed: tab bar invisible on some real mobile browsers.** `.app-root`
  and the mobile `.panel` rule both used `height: 100vh`. On real phone
  browsers, `100vh` is sized as if the address-bar chrome were fully
  collapsed — which is *taller* than what's actually visible whenever the
  toolbar is showing. That made the page taller than the visible screen,
  and a toolbar-collapse reflow could silently scroll the page down by
  roughly the height of the tab bar, pushing it above the fold while
  everything below stayed in view (exactly the symptom reported: tabs
  gone, content below them fine). Fixed by adding `height: 100dvh` as a
  progressive-enhancement fallback after the `100vh` line in both places
  — modern browsers use the dynamic, actually-visible viewport height;
  older ones that don't understand `dvh` silently keep the old `vh`
  value. Also boosted inactive-tab text contrast (`#4B5563` →
  `#7C8591`) and added `flex-shrink: 0` / `min-height` to the tab bar so
  it can't collapse in a squeezed flex layout, as defense in depth.
  Verified by simulating a shorter effective viewport (mimicking an
  address bar still on-screen) and confirming the tab bar's bounding box
  stays fully within the visible area.
- Bumped service worker cache to `tasksh-v9`.

**2026-07-22 — `tasksh-v8`**
- **Major visual overhaul.** Added a dependency-free inline-SVG chart layer
  (`RadarChart`, `RadialProgress`, `DonutChart`, `CalendarHeatmap`,
  `DayTimeline` — all near `DURATION_PRESETS` in `app.jsx`), all
  hand-written with no chart library, so the zero-CDN bundle stays intact:
  - **Quest tab**: radar chart across the 4 life-areas by XP, radial ring
    for level progress, donut for earned-vs-lost XP.
  - **Today tab**: 12-week GitHub-style activity heatmap aggregating
    routines + vault habits + good habits.
  - **Routines tab**: a 24h timeline strip with a live "now" marker,
    replacing the old plain list-only view. Small completion ring
    upgraded to the shared `RadialProgress`.
  - **Tasks tab**: donut chart of open tasks by priority; stats bar
    upgraded to a radial ring.
  - **Vault tab**: habit weekly-goal bar replaced with a compact radial
    ring; month grid now fades in with a stagger.
- **Added: sound engine.** Tiny synthesized UI tones (click/success/
  error/whoosh/delete) via the Web Audio API — oscillators, not audio
  files, so this stays offline-safe. Wired into add/complete/delete/claim
  across every tab, plus a whoosh on tab switch. Mute toggle lives in the
  titlebar next to import/export; preference persists to localStorage.
- **Added: animated counters.** XP totals, streaks, and task counts now
  ease from their old value to the new one (`useAnimatedNumber` /
  `AnimatedNumber`) instead of snapping instantly.
- **Added: tab-switch transition.** Tab content is now wrapped in a
  `key={tab}` container with a fade/slide-in on every switch.
- Bumped service worker cache to `tasksh-v8`.

**2026-07-21 — `tasksh-v7`**
- **Added: streak freeze.** A single missed day no longer resets a streak to
  zero — one "freeze" silently bridges a gap, and a fresh freeze regenerates
  every 7 completed days (see `streakFreezeInfo()` near the top of
  `app.jsx`). `computeStreak()` still returns a plain number so nothing
  that reads it needed to change. When a freeze bridged a gap, a small ❄️
  shows next to the 🔥 streak count on routines, vault habits, and good
  habits, so it's visible rather than silent.
- **Added: Today tab.** New default tab combining the next/current
  routine, top 5 open tasks (sorted by priority), and any rewards
  currently affordable — all with working quick actions (mark routine
  done, complete a task, claim a reward) that write back to the same
  state as their full tabs. "View all in tasks →" jumps to the Tasks tab.
  Tab bar is now horizontally scrollable so 5 tabs don't overflow narrow
  phone widths.
- Bumped service worker cache to `tasksh-v7` (see note in v6 entry below —
  required any time `bundle.js` changes).

**2026-07-20 — `tasksh-v6`**
- **Fixed: duplicate/entangled items on edit or delete.** Every "add" action
  (routines, tasks, vault habits, projects, good/bad habits, rewards) was
  generating ids from a plain in-memory counter, e.g. `let ruid = 200; id:
  ruid++`. That counter reset to its base value on every page reload, so an
  item added in a new session could get an id that collided with one saved
  in an earlier session. Since edits/deletes match by `item.id === id`, two
  items sharing an id meant editing or deleting "one" silently affected
  both. Replaced all 8 of these counters with a single `makeId()` generator
  (near the top of `app.jsx`) seeded from `Date.now()` and incremented on
  every call, so freshly-created ids can't collide with anything from a
  previous session.
- **Added: export/import.** Two icon buttons in the titlebar (down-arrow /
  up-arrow, next to the clock) export all 7 data sets to a timestamped JSON
  file, or import one back in. Import validates the file shape, applies
  whichever recognized keys are present, and pushes the id seed above the
  highest id in the imported file so newly-added items afterward can't
  collide with imported ones either. Round-tripped and tested with
  Playwright.
- Bumped service worker cache to `tasksh-v6` — required any time `bundle.js`
  changes, or returning users get served the stale cached bundle instead of
  the fix (see the deploy section in README.md).

<div align="center">

```
╭─────────────────────────────────────────────────────────────╮
│  CHANGELOG.md · what broke · why · how it was verified      │
╰─────────────────────────────────────────────────────────────╯
```

</div>
