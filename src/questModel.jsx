import { timeToMinutes } from "./core.jsx";
import { nativeShell } from "./quest.jsx";
import { DIFFICULTIES } from "./daily.jsx";
import { loadStored } from "./tools.jsx";


// ============================================================
// QUEST TAB — gamified XP system: good/bad habits, life areas,
// reward center. New accent used only here: violet #8B9CF7
// (self-development area), kept consistent with the rest of the palette.
// ============================================================

/** v52: ONE layer of tags, not two.
 *
 *  v26 split categories into 4 fixed AREAS plus 10 editable SUB_AREAS beneath
 *  them, and a quest belonged to exactly one of each. That was two taxonomies
 *  to keep straight, it put a tag called "Deep Work" next to a quest called
 *  "Deep Work", and the fixed four could not be changed without a release.
 *
 *  Now there is a single editable list of tags, and a quest can carry more
 *  than one. The defaults are the owner's five.
 */
const DEFAULT_TAGS = [
  { key: "work",       label: "Work",       color: "#5EEAD4" },
  { key: "body",       label: "Body",       color: "#F5A623" },
  { key: "health",     label: "Health",     color: "#F0576B" },
  { key: "self",       label: "Self",       color: "#8B9CF7" },
  { key: "discipline", label: "Discipline", color: "#60A5FA" },
];

/** Colours offered to a tag the user adds later. Chosen to stay distinct
 *  from each other at an 8px radar label on a dark background. */
const TAG_PALETTE = [
  "#5EEAD4", "#F5A623", "#F0576B", "#8B9CF7", "#60A5FA",
  "#7EE787", "#FB7185", "#C084FC", "#34D399", "#FBBF24",
  "#F472B6", "#38BDF8",
];

/** The radar stops being readable somewhere past a dozen vertices -- labels
 *  collide and the polygon turns to mush. Measured: 10 is comfortable at
 *  360px, 13-character labels still fit. */
const MAX_TAGS = 12;

const STORAGE_KEY_TAGS = "tasksh.tags.v1";

function loadTags() {
  const stored = loadStored(STORAGE_KEY_TAGS, null);
  if (!Array.isArray(stored) || !stored.length) return DEFAULT_TAGS;
  const clean = stored
    .filter((t) => t && typeof t.key === "string" && typeof t.label === "string")
    .map((t) => ({
      key: t.key,
      label: String(t.label).slice(0, 14),
      color: /^#[0-9a-fA-F]{6}$/.test(t.color) ? t.color : TAG_PALETTE[0],
    }))
    .slice(0, MAX_TAGS);
  return clean.length ? clean : DEFAULT_TAGS;
}

/** Which tags a quest counts toward.
 *
 *  Reads the new `tags` array, and falls back to migrating the old
 *  `area`/`sub` pair so a v51 backup restores without losing its shape.
 *  Anything it cannot place lands on the first tag rather than vanishing
 *  from the chart.
 */
function habitTags(h, tags = DEFAULT_TAGS) {
  const known = new Set(tags.map((t) => t.key));
  if (Array.isArray(h && h.tags)) {
    const kept = h.tags.filter((k) => known.has(k));
    if (kept.length) return kept;
  }
  const migrated = migrateAreaToTag(h, known);
  return migrated.length ? migrated : [tags[0].key];
}

/** Old four areas -> the new five. `fitness` became `body`; everything the
 *  old scheme called admin-ish consistency is `discipline` now. */
const AREA_TO_TAG = { work: "work", fitness: "body", health: "health", self: "self" };

function migrateAreaToTag(h, known) {
  const out = [];
  const push = (k) => { if (k && known.has(k) && !out.includes(k)) out.push(k); };
  // a few old sub-tags map somewhere other than their parent area
  const SUB_OVERRIDE = {
    screen: "discipline", admin: "discipline", movement: "health",
    spirituality: "self", social: "self", mind: "health",
  };
  if (h && h.sub && SUB_OVERRIDE[h.sub]) push(SUB_OVERRIDE[h.sub]);
  if (h && h.area) push(AREA_TO_TAG[h.area]);
  return out;
}

// ---- habit history (v35) --------------------------------------------------
//
// v34 and earlier kept two lists: goodHabits (history added XP) and badHabits
// (history subtracted it). A date string alone carried the sign, because the
// list it lived in decided what it meant.
//
// v35 merges them. One habit can now be COMPLETED or SLIPPED on the same day,
// so a bare date can no longer say which, and each entry becomes
//
//     { d: "2026-08-15", t: "done" | "slip" }
//
// Old string entries are still read as "done", so a v34 backup restores
// without rewriting anything. normaliseHistory() is the single place that
// knows about both shapes -- nothing else should ever branch on it.

function normaliseHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .map((e) => (typeof e === "string" ? { d: e, t: "done" } : e))
    .filter((e) => e && typeof e.d === "string");
}

function countHist(h, type) {
  return normaliseHistory(h.history).filter((e) => e.t === type).length;
}

/** Reward per completion. Defaults preserve v34 habits unchanged. */
function habitXP(h) { return Math.max(0, +h.xp || 0); }

// ============================================================
// v78: THE HOME-SCREEN WIDGET — the model it reads
//
// A widget runs in ANOTHER process (the launcher's). It cannot see the
// WebView's localStorage, cannot run a line of this file, and is drawn with
// RemoteViews, which supports a handful of layouts and no scripts at all.
//
// So the app pushes a small JSON "model" out to native storage whenever the
// routine list changes, the widget draws that, and the widget's ✓ button
// queues an action back that this file applies on the next open. Both
// directions are plain data, which is also why the builder below is pure and
// testable without a phone.
//
// Everything here is a no-op on the website: no bridge, no push.
// ============================================================

const WIDGET_MODEL_MAX_AGE_MS = 36 * 60 * 60 * 1000;   // a stale model is worse than none

/** A "YYYY-MM-DD" IST day + "HH:MM" -> epoch ms. Pure, so it can be tested.
 *  IST is UTC+05:30 with no daylight saving, which is the only reason this
 *  arithmetic is allowed to be this simple. */
function istEpochMs(day, hhmm) {
  const [y, m, d] = String(day).split("-").map(Number);
  const [hh, mm] = String(hhmm || "00:00").split(":").map(Number);
  if (!y || !m || !d) return 0;
  return Date.UTC(y, m - 1, d, (hh || 0) - 5, (mm || 0) - 30, 0, 0);
}

/** The IST day for an arbitrary instant (the 03:00 rollover, same rule as
 *  getISTDateString, but with the clock passed in so tests are deterministic). */
function istDayFor(nowMs) {
  const d = new Date(nowMs - 3 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}

/** "18:40" -> "6:40 PM". The widget is a clock, and a clock he cannot read at
 *  a glance is decoration. 12-hour is the only format it ever prints. */
function to12h(hhmm) {
  const [h, m] = String(hhmm || "0:0").split(":").map(Number);
  if (!Number.isFinite(h)) return "";
  const hh = ((h % 24) + 24) % 24;
  const suffix = hh < 12 ? "AM" : "PM";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(m || 0).padStart(2, "0")} ${suffix}`;
}

/** What the widget draws. One routine, its clock, and how many are done.
 *
 *  `state` is what the next few minutes look like:
 *    "now"   — you are inside this routine right now
 *    "next"  — it starts later today
 *    "done"  — every routine today is ticked
 *    "empty" — no routines at all
 */
/** v81: today's board, flattened for a widget that scrolls.
 *
 *  The widget cannot read the inventory, so the three cards are resolved to
 *  plain strings here. `done` decides the tick, `slot` is kept so a tick can be
 *  routed back to the right difficulty when the app applies it.
 */
function widgetQuests(daily, inventory, day) {
  const picks = (daily && daily.picks) || {};
  const done = (daily && daily.done) || [];
  return (DIFFICULTIES || []).map((d) => {
    const id = picks[d.key];
    const item = id ? (inventory || []).find((t) => t.id === id) : null;
    if (!item) return null;
    return {
      id: String(item.id),
      label: String(item.text || "").slice(0, 70),
      slot: d.key,
      coins: Number(d.coins) || 0,
      done: done.includes(item.id),
    };
  }).filter(Boolean);
}

function widgetModel(routines, nowMs = Date.now(), quests) {
  const list = (routines || [])
    .filter((r) => r && typeof r.time === "string")
    .slice()
    .sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
  const day = istDayFor(nowMs);
  const nowIST = new Date(nowMs + 5.5 * 3600 * 1000).toISOString().slice(11, 16);
  const nowMin = timeToMinutes(nowIST);
  const done = list.filter((r) => (r.history || []).includes(day)).length;

  // v85: the whole day is sent, not just one chosen routine.
  //
  // The widget used to receive a single frozen "next" whose start and end times
  // were absolute, and it kept drawing them until the app was opened again --
  // which is the "always about five hours behind" he saw. A phone that holds
  // the full schedule can work out which routine is current on any minute by
  // itself, with no network and no battery cost.
  const isDoneAny = (r) => (r.history || []).includes(day);
  const schedule = {
    items: list.map((r) => {
      const dur = Math.max(0, Number(r.duration) || 0);
      // v88: "what comes after this one" is decided here, once, from the same
      // sorted list -- so the widget never has to guess and the phone and the
      // app cannot disagree about the order.
      const i = list.indexOf(r);
      const after = list.slice(i + 1).find((x) => !isDoneAny(x)) || null;
      return {
        id: String(r.id),
        label: String(r.label || "").slice(0, 60),
        time: r.time,
        time12: to12h(r.time),
        duration: dur,
        startMs: istEpochMs(day, r.time),
        endMs: istEpochMs(day, r.time) + dur * 60000,
        done: isDoneAny(r),
        alt: Array.isArray(r.alternatives) && r.alternatives.length ? String(r.alternatives[0]).slice(0, 40) : "",
        afterLabel: after ? String(after.label || "").slice(0, 60) : "",
        afterTime12: after ? to12h(after.time) : "",
      };
    }),
  };

  const base = {
    v: 1, day, nowMin, total: list.length, done, updatedAt: nowMs,
    quests: Array.isArray(quests) ? quests : [],
    schedule,
  };

  if (!list.length) return { ...base, state: "empty", next: null };

  const isDone = isDoneAny;
  const current = list.find((r) => {
    const s = timeToMinutes(r.time);
    return nowMin >= s && nowMin < s + (Number(r.duration) || 0);
  });
  // The next thing still TO DO, not simply the next thing on the clock: a
  // widget that keeps offering a routine already ticked is the bug he hit.
  const upcoming = list.find((r) => timeToMinutes(r.time) > nowMin && !isDone(r));

  const pick = current || upcoming || null;
  if (!pick) {
    // Nothing running and nothing left to start today: report the day.
    return { ...base, state: "done", next: null };
  }

  const dur = Math.max(0, Number(pick.duration) || 0);
  return {
    ...base,
    state: current ? "now" : "next",
    next: {
      id: String(pick.id),
      label: String(pick.label || "").slice(0, 60),
      time: pick.time,
      time12: to12h(pick.time),
      duration: dur,
      startMs: istEpochMs(day, pick.time),
      endMs: istEpochMs(day, pick.time) + (dur * 60000),
      doneToday: isDone(pick),
      alt: Array.isArray(pick.alternatives) && pick.alternatives.length ? String(pick.alternatives[0]).slice(0, 40) : "",
    },
  };
}

/** Is this model still worth drawing? A widget showing yesterday's routine is
 *  a lie, so a model older than ~36h is treated as absent. */
function widgetModelFresh(model, nowMs = Date.now()) {
  if (!model || model.v !== 1) return false;
  if (!model.updatedAt) return false;
  return Math.abs(nowMs - model.updatedAt) < WIDGET_MODEL_MAX_AGE_MS;
}

/** The line the widget prints above the routine. One function so the wording
 *  is testable and identical everywhere. */
function widgetHeadline(model, nowMs = Date.now()) {
  // Word for word with WidgetProvider.headline(). Two copies of a string is
  // how a widget and its tests end up telling different stories, so this one
  // exists to be tested and the Java one exists to be drawn -- same words.
  //
  // Order matters and it used to be wrong: "already ticked" was checked before
  // the state, so a routine you were *inside* printed "done today" and the
  // countdown -- the whole point of the widget -- never appeared.
  if (!model || model.state === "empty" || !model.total) return "no routines";
  if (!model.next) return model.done >= model.total ? "all done" : "day over";

  if (model.state === "now") {
    const left = Math.max(0, model.next.endMs - nowMs);
    const mins = Math.ceil(left / 60000);
    const tail = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m left` : `${mins}m left`;
    return model.next.doneToday ? `done · ${tail} to go` : `now · ${tail}`;
  }

  const toStart = model.next.startMs - nowMs;
  if (toStart <= 0) return "starting now";
  const mins = Math.max(0, Math.round(toStart / 60000));
  const tail = mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
  return model.next.doneToday ? `done today · next in ${tail}` : `next in ${tail}`;
}

// ============================================================
// v78: THE UPDATE PILL — how a sideloaded app learns it is old
//
// The website updates itself on reload. The APK cannot: it is a file on his
// phone. GitHub Actions artefacts need a login and expire, which is why the
// release APK is also published to Pages at a fixed URL and the app checks
// version.json against its own build.
//
// Verify, don't assert: the build number comes from the same place the APK's
// versionCode does (package.json), and native.test.mjs fails if APP_VERSION and
// the package version ever drift apart.
// ============================================================

const APP_VERSION = "5.40.0";
/** v79: the version of THIS bundle, which can outrun the APK around it. The
 *  APK was built from a bundle of some version; a downloaded bundle says what
 *  it is, and the two can differ -- that is the point of an over-the-air
 *  update. Compared with the feed's bundleVersion to decide "newer". */
const BUNDLE_VERSION = "5.40.0";
const RELEASES_URL = "https://github.com/Chandansharamcs/To-do_app/releases/latest";
const BUNDLE_URL = "https://chandansharamcs.github.io/To-do_app/bundle.js";
const APP_VERSION_CODE = 5040000;   // matches android versionCode, see native.test.mjs
const APK_URL = "https://chandansharamcs.github.io/To-do_app/tasksh.apk";
const VERSION_URL = "https://chandansharamcs.github.io/To-do_app/version.json";

/** Should the pill appear? Pure, so the rule is testable without a network.
 *  A remote that is missing, malformed, or not newer is silence. */
function updateAvailable(local, remote) {
  if (!remote || typeof remote !== "object") return null;
  const code = Number(remote.versionCode);
  if (!Number.isFinite(code) || code <= 0) return null;
  if (code <= Number(local || 0)) return null;
  const version = String(remote.version || "").slice(0, 16);
  if (!version) return null;
  return { version, versionCode: code, apk: String(remote.apk || APK_URL).slice(0, 200) };
}

/** v79: which update, if any, is worth doing? Pure, so the rule is testable.
 *
 *  Two different things can be out of date:
 *    * the BUNDLE (the app itself, 1.1 MB) -- fixable inside the app;
 *    * the APK (the shell around it, 3.5 MB) -- needs an install.
 *  The bundle wins when both are available, because it is the cheaper fix and
 *  it is usually enough: most releases only touch bundle code.
 *
 *  Returns {kind:"bundle"|"apk", ...} or null. */
function updateChoice(local, feed) {
  if (!feed || typeof feed !== "object") return null;

  const bundleVersion = String(feed.bundleVersion || "");
  const bundleSha = String(feed.bundleSha256 || "");
  const code = Number(feed.versionCode);
  const apkNewer = Number.isFinite(code) && code > Number(local && local.versionCode || 0);

  // A bundle update is only possible where the shell can write one; callers
  // pass canBundle=false on the website and in the first build that has no
  // Bundle plugin.
  if (local && local.canBundle && bundleSha && bundleVersion && bundleVersion !== String(local.bundleVersion || "")) {
    return {
      kind: "bundle",
      version: bundleVersion.slice(0, 16),
      url: String(feed.bundleUrl || BUNDLE_URL).slice(0, 200),
      sha256: bundleSha.slice(0, 64),
      bytes: Number(feed.bundleBytes) || 0,
    };
  }
  if (apkNewer) {
    const version = String(feed.version || "").slice(0, 16);
    if (!version) return null;
    return {
      kind: "apk",
      version,
      versionCode: code,
      apk: String(feed.apk || APK_URL).slice(0, 200),
      releases: String(feed.releases || RELEASES_URL).slice(0, 200),
    };
  }
  return null;
}

/** Sends the model to the Android shell (no-op on the web). */
function pushWidgetModel(model) {
  const n = nativeShell();
  if (!n || !n.pushWidget) return;
  try { n.pushWidget(JSON.stringify(model)); } catch { /* shell gone */ }
}

// ============================================================
// v73: ROUTINE PRESETS
//
// Winter is the reason: the same day, at different times. A preset is a named
// snapshot of the whole routine list -- times, durations, alternatives -- so
// swapping seasons is one tap instead of twelve edits.
//
// Creating one asks the question he asked for: copy the current list to edit,
// or start from an empty one. Nothing here ever mutates a preset implicitly;
// "update from current" is a separate, deliberate action.
// ============================================================

const STORAGE_KEY_PRESETS = "tasksh.routinePresets.v1";

function loadPresets() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(STORAGE_KEY_PRESETS) || "null"); } catch { raw = null; }
  // The store is {presets, activeId}. An array is also accepted because the
  // first cut of this file wrote one -- cheap to keep, impossible to regret.
  const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.presets) ? raw.presets : null);
  if (!list) return { presets: [], activeId: null };
  const presets = list
    .filter((p) => p && typeof p.name === "string" && Array.isArray(p.routines))
    .map((p) => ({
      id: Number(p.id) || 0,
      name: String(p.name).slice(0, 24),
      routines: p.routines
        .filter((r) => r && typeof r.label === "string")
        .map((r) => ({
          id: Number(r.id) || 0,
          label: String(r.label).slice(0, 60),
          time: /^\d{1,2}:\d{2}$/.test(String(r.time)) ? String(r.time) : "07:00",
          duration: Math.max(5, Math.min(720, Number(r.duration) || 30)),
          alternatives: Array.isArray(r.alternatives) ? r.alternatives.map((a) => String(a).slice(0, 40)).filter(Boolean) : [],
        })),
      madeAt: Number(p.madeAt) || 0,
    }));
  const wantActive = Number(raw && raw.activeId);
  const activeId = presets.some((p) => p.id === wantActive) ? wantActive : null;
  return { presets, activeId };
}

function savePresets(state) {
  try { localStorage.setItem(STORAGE_KEY_PRESETS, JSON.stringify(state)); } catch { /* full */ }
}

/** A copy of the routine list that is safe to edit.
 *
 *  New ids, and history deliberately dropped: a preset is a template for a
 *  season, and carrying last winter's streak into it would credit the new
 *  routine with days it never ran.
 */
function presetRoutinesFrom(list, makeIdFn) {
  return (list || []).map((r) => ({
    id: makeIdFn(),
    label: String(r.label || "").slice(0, 60),
    time: r.time,
    duration: r.duration,
    alternatives: Array.isArray(r.alternatives) ? [...r.alternatives] : [],
  }));
}

export { APP_VERSION, APP_VERSION_CODE, BUNDLE_VERSION, DEFAULT_TAGS, MAX_TAGS, RELEASES_URL, STORAGE_KEY_TAGS, TAG_PALETTE, VERSION_URL, countHist, habitTags, habitXP, loadPresets, loadTags, migrateAreaToTag, normaliseHistory, presetRoutinesFrom, pushWidgetModel, savePresets, updateChoice, widgetModel, widgetQuests };
