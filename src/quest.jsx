import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { DIFF_VALUE, getISTDateString, getISTParts, last7Days, makeId, streakFreezeInfo } from "./core.jsx";
import { computeStreak, linkBridge, linkUIBridge, refOf } from "./links.jsx";
import { saveMeta } from "./achievements.jsx";
import { petBus, undoBus } from "./pet.jsx";
import { sound } from "./sound.jsx";
import { AnimatedNumber, DonutChart, RadarChart, RadialProgress } from "./charts.jsx";
import { DEFAULT_TAGS, MAX_TAGS, STORAGE_KEY_TAGS, TAG_PALETTE, countHist, habitTags, habitXP, loadTags, normaliseHistory } from "./questModel.jsx";
import { TagEditor, XPSpark, sortQuests } from "./daily.jsx";


// ============================================================
// v73: NIGHTLY PENALTIES
//
// Two rules, both checked once per day at the 03:00 rollover and caught up the
// next time the app is open (a PWA cannot wake itself at night, so "every
// night" has to mean "for the day that ended, as soon as I can run"):
//
//   * routines: fewer than `routineMin` completed today -> every tag loses
//     `routineFine`. The cost is per tag on purpose; the point is that a bad
//     day shows up across the whole radar, not on one corner of it.
//   * daily quests: none of the day's drawn board completed -> ONE random tag
//     loses `questFine`. Random because the board does not know which part of
//     your life the miss belonged to.
//
// Everything here is pure and takes its randomness as an argument, so the
// rules can be tested without a clock, a browser or a React tree.
// ============================================================

/** v76: the Android shell.
 *
 *  Everything here is a no-op on the website, because `window.taskshNative`
 *  only exists inside the APK (native/bridge.src.mjs). That is the whole trick:
 *  one codebase, and the browser build degrades to exactly what it was.
 *
 *  What the shell adds, in the order it matters:
 *    * a 03:01 local notification -- Android can wake itself, so the nightly
 *      settle stops depending on him opening the app;
 *    * a JSON snapshot in Documents on every settle, so a WebView data clear
 *      is recoverable;
 *    * settling on `appStateChange` instead of on a 30s poll.
 */
// ============================================================
// v87: THE NOTIFICATION RECONCILER
//
// The routine scheduler had three separate ways to be wrong, and all three
// came from the same mistake: it acted once and never checked again.
//
//   1. `nativeShell()` is null on the first render -- the bridge is injected
//      after the WebView loads. The resync effect returned early, and because
//      it only re-ran when the routine list changed, it never tried again. On a
//      phone where the list did not change, the sweep never ran at all.
//   2. Turning the bell on scheduled whatever the list held. Editing the list
//      afterwards only rescheduled if the debounce happened to fire.
//   3. Nothing ever removed a notification that had ALREADY been delivered, so
//      a card from an uninstalled routine, carrying an older build's icon,
//      stayed on screen for good.
//
// The fix is to stop treating scheduling as an event and treat it as a
// RECONCILIATION: on boot, on resume, and after every change, ask the phone
// what it is holding, throw away anything no longer in the list, and make sure
// exactly one alarm exists per routine. It is idempotent, so running it often
// is free and running it twice changes nothing.
// ============================================================

/** Waits for the native bridge, then calls back. Six tries over ~1.8s, which
 *  is longer than the injection ever takes in practice. */
function whenNative(cb, tries = 6) {
  if (nativeShell()) { cb(nativeShell()); return () => {}; }
  if (tries <= 0) return () => {};
  let cancelled = false;
  const t = setTimeout(() => { if (!cancelled) whenNative(cb, tries - 1); }, 300 * (7 - tries));
  return () => { cancelled = true; clearTimeout(t); };
}

/** The one function that makes the phone agree with the app. */
async function reconcileNotifications(routines) {
  const n = nativeShell();
  if (!n || !n.resyncRoutines) return null;
  const slim = (routines || [])
    .filter((r) => r && r.time)
    .map((r) => ({ id: r.id, label: r.label, time: r.time, duration: r.duration }));
  try {
    return await n.resyncRoutines(slim);
  } catch {
    return null;
  }
}

function nativeShell() {
  return (typeof window !== "undefined" && window.taskshNative) || null;
}

/** Keeps the OS alarm in step with the penalty config. Silent and idempotent:
 *  turning penalties off cancels the alarm instead of leaving it to fire. */
function nativeScheduleNight(cfg) {
  const n = nativeShell();
  if (!n || !n.scheduleNight) return Promise.resolve(null);
  if (!cfg || !cfg.on) return (n.cancelNight ? n.cancelNight() : Promise.resolve(null));
  return n.scheduleNight(3, 1);
}

const STORAGE_KEY_PENALTY = "tasksh.penalty.v1";

const PENALTY_DEFAULTS = {
  on: true,
  routineMin: 10,     // "at least 10 routines"
  routineFine: 10,    // "deduct 10 points from each tag"
  questMin: 1,        // "at least one task from the set of three"
  questFine: 50,      // "deduct 50 points from a random tag"
};

const PENALTY_BOARDS_MAX = 14;   // a fortnight of remembered boards

/** Keeps only the newest N day-keys, so the store cannot grow forever. */
function capBoards(boards) {
  const days = Object.keys(boards || {}).sort();
  const keep = days.slice(-PENALTY_BOARDS_MAX);
  const out = {};
  for (const d of keep) out[d] = boards[d];
  return out;
}

const PENALTY_LEDGER_MAX = 80;
const PENALTY_CATCHUP_DAYS = 7;   // never charge for more than a week of absence

function loadPenaltyState() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(STORAGE_KEY_PENALTY) || "null"); } catch { raw = null; }
  const cfg = { ...PENALTY_DEFAULTS };
  if (raw && raw.cfg && typeof raw.cfg === "object") {
    for (const k of Object.keys(PENALTY_DEFAULTS)) {
      if (typeof PENALTY_DEFAULTS[k] === "number") {
        const v = Number(raw.cfg[k]);
        cfg[k] = Number.isFinite(v) ? Math.max(0, Math.min(9999, Math.round(v))) : PENALTY_DEFAULTS[k];
      } else if (typeof PENALTY_DEFAULTS[k] === "boolean") {
        cfg[k] = typeof raw.cfg[k] === "boolean" ? raw.cfg[k] : PENALTY_DEFAULTS[k];
      }
    }
  }
  const ledger = Array.isArray(raw && raw.ledger)
    ? raw.ledger
        .filter((e) => e && typeof e.day === "string" && Number.isFinite(e.amount))
        .map((e) => ({ day: e.day, kind: String(e.kind || "penalty"), tag: String(e.tag || ""), amount: Math.round(e.amount), detail: String(e.detail || ""), at: Number(e.at) || 0 }))
        .slice(-PENALTY_LEDGER_MAX)
    : [];
  // lastDay is the last calendar day already settled. Absent on a fresh
  // profile, which is why the first run seeds it instead of charging for a
  // day that was never tracked.
  const lastDay = typeof (raw && raw.lastDay) === "string" ? raw.lastDay : "";
  // v73: the board the night has to judge. The quest tab only remembers
  // TODAY's three picks, so each day's draw is copied here while it is still
  // live -- otherwise "did he do one of his three?" is unanswerable tomorrow.
  const boards = {};
  if (raw && raw.boards && typeof raw.boards === "object") {
    for (const [d, ids] of Object.entries(raw.boards)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && Array.isArray(ids)) {
        boards[d] = ids.filter((x) => x !== null && x !== undefined).map((x) => String(x)).slice(0, 3);
      }
    }
  }
  return { cfg, ledger, lastDay, boards: capBoards(boards) };
}

function savePenaltyState(state) {
  try { localStorage.setItem(STORAGE_KEY_PENALTY, JSON.stringify(state)); } catch { /* full */ }
}

/** What the night cost, given the day and what happened on it.
 *
 *  Returns actions, not storage. Each action names the tag it hits, so the
 *  ledger reads like a receipt and the tag panel can explain itself.
 *  `rand` is injected: the random-tag rule must be testable.
 */
function penaltyForDay({ day, routinesDone, questsDone, tags, questsKnown = true }, cfg, rand = Math.random) {
  const out = [];
  const keys = (tags || []).map((t) => t.key).filter(Boolean);
  if (!cfg || !cfg.on || !keys.length || !day) return out;

  const rMin = Math.max(0, +cfg.routineMin || 0);
  const rFine = Math.max(0, +cfg.routineFine || 0);
  if (rMin > 0 && rFine > 0 && routinesDone < rMin) {
    for (const key of keys) {
      out.push({
        day, kind: "routines", tag: key, amount: -rFine,
        detail: `${routinesDone}/${rMin} routines`,
      });
    }
  }

  const qMin = Math.max(0, +cfg.questMin || 0);
  const qFine = Math.max(0, +cfg.questFine || 0);
  // If the app was closed for the whole of that day we never saw its board,
  // and inventing a missed quest would be a lie with a price on it.
  if (questsKnown && qMin > 0 && qFine > 0 && questsDone < qMin) {
    const i = Math.min(keys.length - 1, Math.max(0, Math.floor((typeof rand === "function" ? rand() : 0) * keys.length)));
    out.push({
      day, kind: "quests", tag: keys[i], amount: -qFine,
      detail: `${questsDone}/${qMin} daily tasks`,
    });
  }
  return out;
}

/** Appends actions to the ledger, stamping them and capping the length. */
function penaltyApplyLedger(ledger, actions, at = Date.now()) {
  const next = [...(ledger || [])];
  for (const a of actions || []) {
    // one entry per (day, kind, tag): re-running the night cannot double-charge
    const dup = next.some((e) => e.day === a.day && e.kind === a.kind && e.tag === a.tag);
    if (dup) continue;
    next.push({ ...a, at });
  }
  return next.slice(-PENALTY_LEDGER_MAX);
}

/** Total penalty on one tag, as a negative number. What the radar subtracts. */
function tagPenaltyTotal(key, ledger) {
  return (ledger || []).reduce((sum, e) => (e.tag === key ? sum + e.amount : sum), 0);
}

/** Which days still need settling.
 *
 *  Walks forward from the day after `lastDay` up to `yesterday`, and never
 *  charges for more than PENALTY_CATCHUP_DAYS of absence -- a phone app that
 *  fines you for not opening it is punishing absence, not sloth.
 */
function penaltyDaysToSettle(lastDay, today, yesterday) {
  if (!lastDay) return [];
  if (!(lastDay < yesterday)) return [];
  const days = [];
  // date arithmetic on "YYYY-MM-DD" without a timezone: step the ISO string
  const toDate = (s) => new Date(`${s}T00:00:00Z`);
  const iso = (d) => d.toISOString().slice(0, 10);
  let cur = toDate(lastDay);
  cur = new Date(cur.getTime() + 86400000);
  while (iso(cur) <= yesterday) {
    days.push(iso(cur));
    cur = new Date(cur.getTime() + 86400000);
  }
  return days.slice(-PENALTY_CATCHUP_DAYS);
}

/** Cost per slip. Independent of the reward on purpose: skipping a workout
 *  should be allowed to cost less than doing it earns. */
function habitPenalty(h) { return Math.max(0, +h.penalty || 0); }

/** Net XP a single habit contributes. The one place the sign is decided. */
function habitNet(h) {
  return habitXP(h) * countHist(h, "done") - habitPenalty(h) * countHist(h, "slip");
}

function habitDoneOn(h, date) {
  return normaliseHistory(h.history).some((e) => e.d === date && e.t === "done");
}
function habitSlipOn(h, date) {
  return normaliseHistory(h.history).some((e) => e.d === date && e.t === "slip");
}

/**
 * Records or clears one mark. A day is either done, slipped, or neither --
 * "I did it and also didn't" is not a state the XP maths can price.
 *
 * Tapping the mark that is already set CLEARS it. Tapping the other one
 * REPLACES it. The distinction matters: an earlier version dropped the day
 * entirely and then re-added, so slipping a completed day and immediately
 * undoing left the day blank rather than done -- a silent loss of a
 * completion, and of a streak.
 */
function markHabit(h, date, type) {
  const hist = normaliseHistory(h.history);
  const cur = hist.find((e) => e.d === date);
  const rest = hist.filter((e) => e.d !== date);
  // same mark twice = clear it; different mark = switch to it
  if (cur && cur.t === type) return { ...h, history: rest.slice(-400) };
  return { ...h, history: [...rest, { d: date, t: type }].slice(-400) };
}

/**
 * Folds a v34 save into the merged shape.
 *
 * A bad habit becomes a habit with NO reward and a penalty equal to its old
 * cost, and every history entry becomes a slip. That is deliberately the
 * arithmetic identity of the old model: earned - lost is unchanged, so nobody
 * gains or loses a level by upgrading. The user can add a reward afterwards
 * if they want "avoided junk food" to be worth something.
 */
function mergeHabitLists(good, bad) {
  const g = (Array.isArray(good) ? good : []).map((h) => ({
    ...h,
    xp: Math.max(0, +h.xp || 0),
    penalty: Math.max(0, +h.penalty || 0),
    history: normaliseHistory(h.history),
  }));

  // The two lists numbered their ids INDEPENDENTLY -- both seed sets start at
  // 1, and so do most real saves. Concatenating them produced two habits with
  // id 1, and every lookup is by id, so marking "Deep Work" also marked "High
  // Screen Time". Re-id any collision; nothing references habit ids across
  // saves except links, which are remapped below.
  const used = new Set(g.map((h) => h.id));
  const remap = new Map();

  const b = (Array.isArray(bad) ? bad : []).map((h) => {
    let id = h.id;
    if (used.has(id)) {
      id = makeId();
      remap.set(h.id, id);
    }
    used.add(id);
    return {
      ...h,
      id,
      xp: Math.max(0, +h.xp2 || 0),
      penalty: Math.max(0, +h.xp || 0),
      history: normaliseHistory(h.history).map((e) => ({ d: e.d, t: "slip" })),
      wasBad: true,
    };
  });

  return [...g, ...b];
}

/** XP on one tag.
 *
 *  OPTION ① -- full credit. A quest tagged Body AND Discipline gives its full
 *  value to BOTH axes. The axes therefore do NOT sum to your total XP, and
 *  they are not meant to: the radar answers "how much effort landed here",
 *  and a workout genuinely was both.
 *
 *  The alternative -- splitting the XP between its tags -- was rejected
 *  because it makes a 2-tag quest worth half per axis, so the chart would
 *  reward you for under-tagging and the data would rot. Your LEVEL still
 *  counts every quest exactly once; only the chart reads differently.
 */
function computeTagXPRaw(tagKey, habits, tags) {
  return (habits || [])
    .filter((h) => habitTags(h, tags).includes(tagKey))
    .reduce((sum, h) => sum + habitNet(h) * habitTagShare(h, tagKey), 0);
}

/** Everything behind one radar vertex, for the tap-a-dot popup.
 *  Pure so the arithmetic can be tested without rendering a chart.
 *
 *  v53: `dailyItems` is whatever daily tasks also land on this axis. They
 *  only ever add -- a daily task you did not do pays nothing, it does not
 *  subtract -- so they contribute to `gained` and `done` and never to
 *  `lost` or `slipped`. */
function axisBreakdown(habits, filterFn, dailyItems) {
  const mine = (habits || []).filter(filterFn);
  let gained = 0, lost = 0, done = 0, slipped = 0;
  for (const h of mine) {
    const d = countHist(h, "done"), sl = countHist(h, "slip");
    gained += habitXP(h) * d;
    lost += habitPenalty(h) * sl;
    done += d;
    slipped += sl;
  }
  const daily = (dailyItems || []).filter((t) => dailyDoneCount(t) > 0);
  for (const t of daily) {
    gained += dailyItemXP(t);
    done += dailyDoneCount(t);
  }
  const raw = gained - lost;
  const rows = mine
    .map((h) => ({ id: h.id, label: h.label, net: habitNet(h), daily: false }))
    .concat(daily.map((t) => ({ id: `d${t.id}`, label: t.text, net: dailyItemXP(t), daily: true })))
    .sort((a, b) => b.net - a.net);
  return {
    count: mine.length + daily.length, gained, lost, done, slipped,
    raw, value: Math.max(0, raw), rows,
    dailyCount: daily.length, dailyXP: daily.reduce((s, t) => s + dailyItemXP(t), 0),
  };
}

/** Floored, so a pure-penalty tag reads as empty rather than inside-out.
 *  The true figure is kept by computeTagXPRaw for the axis popup. */
function computeTagXP(tagKey, habits, tags) {
  return Math.max(0, computeTagXPRaw(tagKey, habits, tags));
}

/** ONE RADAR AXIS (v53): quests plus daily tasks.
 *
 *  Floored on the SUM rather than on each half. A tag sitting at -40 from
 *  slipped quests that then earns +100 from daily tasks reads 60, not 100 --
 *  flooring the quest half first would quietly forgive the penalty, which is
 *  exactly the kind of free money the v51 economy audit was about. */
// ---- v73: what share of a quest's points go to each of its tags -----------
//
// Before this, a quest with two tags gave its FULL points to both, which is
// why a two-tag quest quietly doubled its weight on the radar. A quest can now
// carry `tagShare: { key: percent }`. Unset means "full points to every tag",
// which is exactly the old behaviour -- so nobody's existing graph moves until
// they actually open the allocation control and change it.
function habitTagShare(h, key) {
  const raw = h && h.tagShare;
  if (!raw || typeof raw !== "object") return 1;
  const v = Number(raw[key]);
  if (!Number.isFinite(v)) return 1;
  return Math.max(0, Math.min(100, v)) / 100;
}

/** An even split across the quest's tags, used to seed the editor. */
function evenTagShare(keys) {
  const list = (keys || []).filter(Boolean);
  if (!list.length) return {};
  const each = Math.floor(100 / list.length);
  const out = {};
  list.forEach((k, i) => {
    out[k] = i === 0 ? 100 - each * (list.length - 1) : each;
  });
  return out;
}

/** Does the split add up? A share that does not total 100 is refused on save. */
function tagShareTotal(share) {
  if (!share || typeof share !== "object") return 100;
  return Object.values(share).reduce((sum, v) => sum + (Number.isFinite(Number(v)) ? Number(v) : 0), 0);
}

function tagAxisRaw(tagKey, habits, tags, inventory, ledger) {
  // v73: the graph is what the penalties were asked to hit, so the ledger is
  // subtracted here -- one place, so the radar, the popup and the tag editor
  // can never disagree about what a tag is worth.
  return computeTagXPRaw(tagKey, habits, tags)
    + computeDailyTagXP(tagKey, inventory, tags)
    + tagPenaltyTotal(tagKey, ledger);
}

function tagAxisXP(tagKey, habits, tags, inventory, ledger) {
  return Math.max(0, tagAxisRaw(tagKey, habits, tags, inventory, ledger));
}

/** The editable tag list. Habits reference a tag KEY, so renaming or
 *  recolouring never has to rewrite a single quest. */
function useTags() {
  const [tags, setTags] = useState(loadTags);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_TAGS, JSON.stringify(tags)); } catch {}
  }, [tags]);

  const renameTag = useCallback((key, label) => {
    const l = String(label || "").trim().slice(0, 14);
    if (!l) return;
    setTags((prev) => prev.map((t) => (t.key === key ? { ...t, label: l } : t)));
  }, []);

  const recolourTag = useCallback((key, color) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return;
    setTags((prev) => prev.map((t) => (t.key === key ? { ...t, color } : t)));
  }, []);

  const addTag = useCallback((label) => {
    const l = String(label || "").trim().slice(0, 14);
    if (!l) return;
    setTags((prev) => {
      if (prev.length >= MAX_TAGS) return prev;
      let base = l.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 12) || "tag";
      let key = base, n = 2;
      while (prev.some((t) => t.key === key)) key = `${base}${n++}`;
      // first unused colour, so two new tags are never the same shade
      const used = new Set(prev.map((t) => t.color));
      const color = TAG_PALETTE.find((c) => !used.has(c)) || TAG_PALETTE[prev.length % TAG_PALETTE.length];
      return [...prev, { key, label: l, color }];
    });
  }, []);

  /** Removing a tag must not orphan the quests wearing it, so the caller
   *  hands in a repair function that strips the key from every habit. */
  const removeTag = useCallback((key, repair) => {
    setTags((prev) => (prev.length <= 1 ? prev : prev.filter((t) => t.key !== key)));
    if (repair) repair(key);
  }, []);

  const resetTags = useCallback(() => setTags(DEFAULT_TAGS), []);

  return { tags, renameTag, recolourTag, addTag, removeTag, resetTags };
}

// curated ANSI/terminal-inspired categorical palette, used to give each
// routine/habit a stable, distinct color (hashed from its id) instead of
// everything sharing one accent color
const CATEGORY_PALETTE = [
  "#5EEAD4", // cyan
  "#F5A623", // amber
  "#F0576B", // coral/red
  "#8B9CF7", // violet
  "#7EE787", // green
  "#F778BA", // pink
  "#79C0FF", // blue
  "#E3B341", // gold
];

/**
 * Position-based colour for the day's routines: first is red, last is cyan.
 *
 * Interpolates HUE rather than RGB -- a straight RGB lerp from red to cyan
 * passes through grey at the midpoint, which looks like a rendering fault
 * rather than a gradient. Going up through the hue wheel (red → amber →
 * green → cyan) keeps every step saturated and happens to land on the app's
 * existing palette on the way.
 *
 * Saturation and lightness are pinned to the palette's own values so the
 * gradient sits alongside CATEGORY_PALETTE without looking imported.
 */
// The ramp behind ordered cards. Module-level rather than threaded through
// every component: applyTheme sets it once, and gradientHue stays a pure
// function of (index, count) so the existing tests still hold.
let THEME_RAMP = [352, 171];                // red → cyan, the warm way round
function setThemeRamp(ramp) {
  THEME_RAMP = Array.isArray(ramp) && ramp.length === 2 ? ramp : [352, 171];
}

function gradientHue(i, n) {
  const t = n <= 1 ? 0 : Math.min(1, Math.max(0, i / (n - 1)));
  const [from, to] = THEME_RAMP;
  // always travel the short way round the wheel, or a two-stop ramp can
  // detour through half the spectrum and look like a rainbow accident
  let delta = (to - from) % 360;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return (from + t * delta + 360) % 360;
}

function gradientColor(i, n) {
  return hslToHex(gradientHue(i, n), 0.80, 0.64);
}

/* v62: the v40 card wash is gone. It had no call sites -- v43 replaced it
   with cardStateVars and left the function behind, still carrying the only
   multi-stop gradient in the app. Removed rather than flattened: a wash that
   nothing renders cannot be justified even as a solid tint. */

/** v43: state only. No position ramp.
 *
 *  The red->cyan ramp went through three forms -- a tint across the face, a
 *  bloom behind the card, a gradient border -- and none of them earned their
 *  keep. Position in a list is not information worth a colour, and every
 *  version competed with the one colour that IS information: whether the
 *  thing is done.
 *
 *  So: nothing by default, cyan when it is finished, red when it slipped.
 *  Those two are the whole vocabulary now.
 */
function cardStateVars(state) {
  if (state === "done") return { "--edge": "hsla(171, 80%, 55%, 0.85)" };
  if (state === "failed") return { "--edge": "hsla(352, 80%, 60%, 0.85)" };
  return {};   // untouched items inherit the theme's plain border
}

function hslToHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60  ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] :
    h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const hex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

function colorForId(id) {
  const n = typeof id === "number" ? id : String(id).split("").reduce((s, c) => s + c.charCodeAt(0), 0);
  return CATEGORY_PALETTE[Math.abs(n) % CATEGORY_PALETTE.length];
}

const LEVEL_TITLES = [
  "Novice", "Apprentice", "Adept", "Ranger", "Knight", "Vanguard", "Wizard",
  "Sage", "Champion", "Sentinel", "Archon", "Warlord", "Mystic", "Overlord",
  "Ascendant", "Legend", "Mythic", "Immortal", "Transcendent", "Eternal",
];

/** 400 completions of one task is over a year of it being drawn every single
 *  day -- unreachable with a random three-a-day draw, but bounded rather
 *  than endless. */
const DAILY_HISTORY_MAX = 400;

/** Points one completion of this task is worth. */
function dailyValue(item) {
  return DIFF_VALUE[item && item.diff] || DIFF_VALUE.easy;
}

/** How many times it has ever been completed. */
function dailyDoneCount(item) {
  return Array.isArray(item && item.history) ? item.history.length : 0;
}

/** How many days since a daily task was last completed, and a phrase for it.
 *
 *  The inventory row already said how many times an item had been done and
 *  what it had earned. It never said WHEN -- so an item done twice in 2024
 *  looked identical to one done twice last week, and the list could not be
 *  pruned on evidence. Dates are IST calendar days compared as strings, so
 *  nothing here re-derives a timezone.
 */
function dailyLastDone(item) {
  const hist = (item && item.history) || [];
  if (!hist.length) return null;
  const last = hist.reduce((a, b) => (String(b) > String(a) ? String(b) : String(a)));
  const days = istDaysBetween(last, getISTDateString(0));
  if (days === null) return null;
  return { date: last, days };
}

/** Whole IST calendar days from `from` to `to`. Both are YYYY-MM-DD. */
function istDaysBetween(from, to) {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

/** "today", "yesterday", "9d ago", "3mo ago". Quiet, not cute. */
function daysAgoLabel(days) {
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}

/** Lifetime points from one daily task. */
function dailyItemXP(item) {
  return dailyValue(item) * dailyDoneCount(item);
}

/** Which tags a daily task counts toward.
 *
 *  Unlike habitTags there is deliberately NO fallback to the first tag. A
 *  habit always had an area, so inventing one was recovery; a daily task may
 *  genuinely be untagged, and quietly filing "Bring milk" under Work would be
 *  making data up. Untagged tasks still pay coins and still count toward your
 *  level -- they just do not move a radar axis. */
function dailyTags(item, tags) {
  const known = new Set((tags || []).map((t) => t.key));
  return Array.isArray(item && item.tags) ? item.tags.filter((k) => known.has(k)) : [];
}

/** Lifetime daily-task points on one axis. Full credit per tag. */
function computeDailyTagXP(tagKey, inventory, tags) {
  return (inventory || [])
    .filter((t) => dailyTags(t, tags).includes(tagKey))
    .reduce((s, t) => s + dailyItemXP(t), 0);
}

/** Every daily task's points, counted ONCE each -- what the level reads.
 *  A 2-tag task is double-counted on the chart and single-counted here, the
 *  same split quests have had since v52. */
function computeDailyTotalXP(inventory) {
  return (inventory || []).reduce((s, t) => s + dailyItemXP(t), 0);
}

/** Record a completion. Idempotent per day: the board can only pay once, and
 *  a second call for the same day must not mint a second 100 points. */
function logDailyDone(inventory, id, day) {
  return (inventory || []).map((t) => {
    if (t.id !== id) return t;
    const hist = Array.isArray(t.history) ? t.history : [];
    if (hist.includes(day)) return t;
    return { ...t, history: [...hist, day].slice(-DAILY_HISTORY_MAX) };
  });
}

// LEVEL XP -- lifetime progress. Deliberately does NOT subtract reward
// spending: claiming a reward you earned should never demote you or push you
// negative. Before v27 it did both (155 earned - 40 lost - 150 spent = -35 XP
// and a drop from level 2 to level 1), which punished the user for using the
// feature. Bad habits still count against you; that's the point of them.
//
// v53: daily tasks join the total. Each is counted ONCE here no matter how
// many tags it wears, so the level stays an honest "how much did you do"
// while the radar stays an honest "where did it land". The pace roughly
// triples -- a full board is 160/day against a measured habit pace of
// 58.5/day -- which was the user's explicit choice when asked.
function computeTotalXP(habits, inventory) {
  const quests = (habits || []).reduce((s, h) => s + habitNet(h), 0);
  const daily = (inventory || []).reduce(
    (s, t) => s + (DIFF_VALUE[t && t.diff] || DIFF_VALUE.easy)
                * (Array.isArray(t && t.history) ? t.history.length : 0),
    0
  );
  return Math.max(0, quests + daily);
}

// SPENDABLE BALANCE -- what rewards actually cost against. This is the number
// that goes down when you claim something.
/** v44: floored at zero.
 *
 *  Screen Time sat at a negative number because it is a bad habit -- every
 *  slip subtracts and nothing ever adds. A negative axis made the radar
 *  plot inside-out and read as "you are worse than nothing at this", which
 *  is not a thing. The penalty still counts against total XP; it just does
 *  not drag an axis below the floor. */
// Cumulative XP required to REACH level L (L >= 1).
//
// Still quadratic -- each level costs more than the last -- but flattened in
// v22. The old curve (50*L*(L-1)) put level 20 at 19,000 XP, roughly 238
// perfect days away, which meant nearly all the level-gated content added in
// v22 was effectively unreachable. This curve reaches level 20 in ~103 days
// of steady use while keeping the same shape.
//
// Two invariants deliberately preserved:
//   * level 2 still unlocks at exactly 100 XP
//   * no level costs MORE than it did before, so no existing save can be
//     retroactively demoted -- some players will simply level up on upgrade
// Cumulative XP required to REACH level L (L >= 1).
//
// v36 REPLACED the v22 curve at the user's request, and deliberately broke the
// old "no save can be retroactively demoted" invariant -- they asked for a
// harder climb and accepted the drop. Grounded in measurement rather than
// taste: their real history is 1755 XP over exactly 30 days (58.5/day), so
// the curve is fitted so that
//
//     level 7   costs more than a month of their actual pace  (so they land on 6)
//     level 60  arrives at roughly two years of the same pace
//
// Sub-quadratic on purpose. The old quadratic put level 60 at 48,675 XP -- and
// doubling it to make the early game harder pushed the final pet form out to
// four and a half years, which is not a goal, it is an asymptote.
const LEVEL_K = 160;      // XP to reach level 2
const LEVEL_P = 1.35;     // curve steepness

function cumulativeXPForLevel(level) {
  if (level <= 1) return 0;
  return Math.round(LEVEL_K * Math.pow(level - 1, LEVEL_P));
}

function levelFromXP(xp) {
  const clamped = Math.max(0, xp);
  let level = Math.max(1, Math.floor(1 + Math.pow(clamped / LEVEL_K, 1 / LEVEL_P)));

  // cumulativeXPForLevel ROUNDS to whole XP, so the closed-form inverse can
  // land a level low exactly on a boundary: level 4 costs round(705.06) = 705,
  // but the inverse of 705 is 3.9998, which floors to 3. Standing on the
  // threshold and being told you have not reached it is the kind of bug people
  // notice immediately. Correct against the real table -- at most one step.
  while (cumulativeXPForLevel(level + 1) <= clamped) level++;
  while (level > 1 && cumulativeXPForLevel(level) > clamped) level--;

  const into = clamped - cumulativeXPForLevel(level);
  const span = cumulativeXPForLevel(level + 1) - cumulativeXPForLevel(level);
  return { level, into, span };
}

// Milestones now land every 10 levels, so an unlock is a real event rather
// than something that happens twice in the first week.
const MILESTONE_EVERY = 10;

// small roman-numeral converter, used past the last named title
// (e.g. "Eternal II", "Eternal III"...) so leveling never visually caps
function toRoman(num) {
  const table = [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]];
  let n = num, out = "";
  for (const [v, s] of table) {
    while (n >= v) { out += s; n -= v; }
  }
  return out;
}

// 20 titles across a 60-level climb: one every three levels, so the name
// changes often enough to notice without running out at level 21.
function titleForLevel(lvl) {
  const idx = Math.floor((Math.max(1, lvl) - 1) / 3);
  if (idx < LEVEL_TITLES.length) return LEVEL_TITLES[idx];
  const tier = idx - LEVEL_TITLES.length + 2;
  return `${LEVEL_TITLES[LEVEL_TITLES.length - 1]} ${toRoman(tier)}`;
}


const seedGoodHabits = [
  { id: 1, label: "Deep Work", tags: ["work"], desc: "one uninterrupted block, no phone", xp: 40, history: [getISTDateString(0), getISTDateString(-1)] },
  { id: 2, label: "Workout", tags: ["body"], desc: "any real session, however short", xp: 20, history: [getISTDateString(-1)] },
  { id: 3, label: "Healthy Diet", tags: ["health"], desc: "no junk for the whole day", xp: 10, history: [] },
  { id: 4, label: "Reading", tags: ["self"], desc: "a chapter, for yourself not for school", xp: 10, history: [] },
];

const seedBadHabits = [
  { id: 1, label: "High Screen Time", tags: ["discipline"], xp: 20, history: [] },
  { id: 2, label: "Junk Food", tags: ["health"], xp: 20, history: [] },
];

const seedRewards = [
  { id: 1, label: "Watch a movie", cost: 100, claimed: [] },
  { id: 2, label: "Order takeout", cost: 150, claimed: [] },
  { id: 3, label: "Take a day off", cost: 250, claimed: [] },
];

// ---- habit card (v35) ------------------------------------------------------
// One card replaces GoodHabitCard and BadHabitCard. Every habit now has two
/** Builds one month of a quest's history as calendar rows (#10).
 *
 *  Pure, and takes `today` rather than reading the clock, so the tests can
 *  pin a date instead of hoping the suite never runs across midnight.
 *  Returns 6 rows of 7 cells, Monday-first; cells outside the month are null.
 */
function habitMonthGrid(habit, year, month, today) {
  const marks = {};
  for (const e of normaliseHistory(habit && habit.history)) marks[e.d] = e.t;
  const pad = (v) => String(v).padStart(2, "0");
  const first = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  // getUTCDay() is Sunday-first; the grid is Monday-first
  const lead = (first.getUTCDay() + 6) % 7;

  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${year}-${pad(month)}-${pad(d)}`;
    cells.push({ d: ds, day: d, state: marks[ds] || null, today: ds === today, future: ds > today });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  while (cells.length < 42) cells.push(null);

  const rows = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/** Counts for the month shown, plus the all-time figures underneath it. */
function habitHistoryStats(habit, year, month) {
  const entries = normaliseHistory(habit && habit.history);
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  const inMonth = entries.filter((e) => e.d.startsWith(prefix));
  const tally = (list, t) => list.filter((e) => e.t === t).length;
  const doneDays = entries.filter((e) => e.t === "done").map((e) => e.d);
  return {
    monthDone: tally(inMonth, "done"),
    monthSlip: tally(inMonth, "slip"),
    allDone: tally(entries, "done"),
    allSlip: tally(entries, "slip"),
    streak: computeStreak(doneDays),
    best: longestRun(doneDays),
  };
}

/** Longest run of consecutive days ever recorded. Sorted-set walk rather
 *  than a date-by-date scan, so a two-year history is still instant. */
function longestRun(days) {
  const set = [...new Set(days)].sort();
  let best = 0, run = 0, prev = null;
  const next = (ds) => {
    const [y, m, d] = ds.split("-").map(Number);
    const t = new Date(Date.UTC(y, m - 1, d) + 86400000);
    return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
  };
  for (const d of set) {
    run = prev && next(prev) === d ? run + 1 : 1;
    if (run > best) best = run;
    prev = d;
  }
  return best;
}

const MONTH_NAMES = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Steps a {year, month} cursor without ever producing month 0 or 13. */
function shiftMonth(cursor, delta) {
  const m0 = cursor.year * 12 + (cursor.month - 1) + delta;
  return { year: Math.floor(m0 / 12), month: (m0 % 12) + 1 };
}

/** A sideways drag that can mean two different things (#3).
 *
 *  Right = done, left = slipped, matching the two buttons it replaces. The
 *  axis is locked on the first few pixels of movement: a gesture that starts
 *  vertical is a scroll and is handed straight back to the browser, which is
 *  the difference between a list that feels native and one that fights you.
 */
function useSwipeMark({ onRight, onLeft, threshold = 64, enabled = true }) {
  const [dx, setDx] = useState(0);
  const dragging = useRef(false);
  const start = useRef({ x: 0, y: 0 });
  const axis = useRef(null);
  const moved = useRef(false);

  const down = (e) => {
    if (!enabled) return;
    dragging.current = true;
    moved.current = false;
    axis.current = null;
    start.current = { x: e.clientX, y: e.clientY };
  };

  const move = (e) => {
    if (!dragging.current) return;
    const ddx = e.clientX - start.current.x;
    const ddy = e.clientY - start.current.y;
    if (axis.current === null) {
      if (Math.abs(ddx) < 6 && Math.abs(ddy) < 6) return;
      axis.current = Math.abs(ddx) > Math.abs(ddy) ? "x" : "y";
      if (axis.current === "y") { dragging.current = false; setDx(0); return; }
    }
    if (axis.current !== "x") return;
    if (Math.abs(ddx) > 4) moved.current = true;
    // resistance past the trigger point so the row cannot be flung off screen
    const capped = Math.sign(ddx) * Math.min(Math.abs(ddx), threshold + (Math.abs(ddx) - threshold) * 0.35);
    setDx(Math.abs(ddx) > threshold ? capped : ddx);
  };

  const end = () => {
    if (!dragging.current) { setDx(0); return; }
    dragging.current = false;
    const d = dx;
    setDx(0);
    if (d >= threshold && onRight) onRight();
    else if (d <= -threshold && onLeft) onLeft();
  };

  const cancel = () => { dragging.current = false; setDx(0); };

  return {
    dx,
    armed: dx >= threshold ? "right" : dx <= -threshold ? "left" : null,
    dragging: dragging.current,
    handlers: {
      onPointerDown: down,
      onPointerMove: move,
      onPointerUp: end,
      onPointerCancel: cancel,
      onPointerLeave: end,
    },
  };
}

/** The per-quest calendar (#10). The Vault's card chrome was reused here --
 *  the feature went away, the shape it left behind did not. */
function QuestHistory({ habit, onClose }) {
  const todayStr = getISTDateString(0);
  const [y, m] = todayStr.split("-").map(Number);
  const [cursor, setCursor] = useState({ year: y, month: m });
  const rows = useMemo(() => habitMonthGrid(habit, cursor.year, cursor.month, todayStr), [habit, cursor, todayStr]);
  const stats = useMemo(() => habitHistoryStats(habit, cursor.year, cursor.month), [habit, cursor]);
  const atToday = cursor.year === y && cursor.month === m;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet qh-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <span className="sheet-title">{habit.label}</span>
          <button className="sheet-close" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="qh-nav">
          <button onClick={() => { setCursor(shiftMonth(cursor, -1)); sound.click(); }} aria-label="Previous month">‹</button>
          <span className="qh-month">{MONTH_NAMES[cursor.month - 1]} {cursor.year}</span>
          <button disabled={atToday} onClick={() => { setCursor(shiftMonth(cursor, 1)); sound.click(); }} aria-label="Next month">›</button>
        </div>

        <div className="qh-dow">
          {["m", "t", "w", "t", "f", "s", "s"].map((d, i) => <span key={i}>{d}</span>)}
        </div>

        <div className="qh-grid">
          {rows.map((row, ri) => row.map((cell, ci) => (
            <span
              key={`${ri}-${ci}`}
              className={`qh-cell ${cell ? "" : "blank"} ${cell && cell.state ? cell.state : ""} ${cell && cell.today ? "today" : ""} ${cell && cell.future ? "future" : ""}`}
              title={cell ? `${cell.d}: ${cell.state || "nothing recorded"}` : ""}
            >
              {cell ? cell.day : ""}
            </span>
          )))}
        </div>

        <div className="qh-key">
          <span><i className="qh-swatch done" /> completed</span>
          <span><i className="qh-swatch slip" /> skipped</span>
          <span><i className="qh-swatch" /> nothing</span>
        </div>

        <div className="qh-stats">
          <div><span className="qh-stat-n">{stats.monthDone}</span><span className="qh-stat-l">done this month</span></div>
          <div><span className="qh-stat-n">{stats.monthSlip}</span><span className="qh-stat-l">skipped</span></div>
          <div><span className="qh-stat-n">{stats.streak}</span><span className="qh-stat-l">streak now</span></div>
          <div><span className="qh-stat-n">{stats.best}</span><span className="qh-stat-l">best run</span></div>
        </div>
        <div className="qh-all">{stats.allDone} completed and {stats.allSlip} skipped all time</div>
      </div>
    </div>
  );
}

// marks: ✓ did it (adds xp) and ✗ did the opposite (subtracts penalty). A
// habit with penalty 0 behaves exactly like a v34 good habit; one with xp 0
// behaves exactly like a v34 bad habit. The old split was never a difference
// in kind, only in which list a row happened to live in.
/** A habit's last seven days, in three states rather than two.
 *
 *  Routines can only be done or not, so their strip is binary. A quest can
 *  also SLIP, and the difference between "did not do it" and "did the
 *  opposite" is the whole point of a paired quest -- so a slipped day is red
 *  here, not an empty square. Today is ringed so the strip is never ambiguous
 *  about which end is now.
 */
function HabitWeek({ habit }) {
  const map = useMemo(() => {
    const m = {};
    for (const e of normaliseHistory(habit.history)) m[e.d] = e.t;
    return m;
  }, [habit.history]);
  const days = last7Days(Object.keys(map)).map((d) => ({ ...d, t: map[d.d] || null }));
  const done = days.filter((d) => d.t === "done").length;
  const slips = days.filter((d) => d.t === "slip").length;
  return (
    <div className="habit-week" aria-label={`${done} of the last 7 days done, ${slips} slipped`}>
      {days.map((d) => (
        <span key={d.d} className={`hw-dot ${d.t || ""} ${d.today ? "today" : ""}`} title={`${d.d}${d.t ? ` — ${d.t}` : ""}`} />
      ))}
      <span className="hw-count">
        {done}/7{slips > 0 ? ` · ${slips}✗` : ""}
      </span>
    </div>
  );
}

function HabitCard({ habit, tags = DEFAULT_TAGS, allHabits = [], onMark, onDelete, onSave, onHistory,
                    index = 0, total = 1 }) {
  const today = getISTDateString(0);
  const doneToday = habitDoneOn(habit, today);
  const slipToday = habitSlipOn(habit, today);

  const [fx, setFx] = useState(0);
  const fireFx = () => { if (!doneToday) setFx((n) => n + 1); };

  // v45: swipe right to complete, left to fail. The two buttons stay -- a
  // gesture nobody told you about is not a feature, it is a secret.
  const swipe = useSwipeMark({
    onRight: () => { fireFx(); sound.complete(); onMark(habit.id, "done", true); },
    onLeft: () => { sound.fail(); onMark(habit.id, "slip", true); },
  });
  // streaks count completions only -- a slip is not a quiet day, it breaks it
  const { streak, freezeUsed } = streakFreezeInfo(
    normaliseHistory(habit.history).filter((e) => e.t === "done").map((e) => e.d)
  );
  const mine = habitTags(habit, tags);
  const tagObjs = mine.map((k) => tags.find((t) => t.key === k)).filter(Boolean);
  const area = tagObjs[0] || tags[0];

  // Delete arms first, then confirms. A habit carries months of history and
  // the button sits next to edit on a small row -- a single mis-tap used to
  // destroy the lot with no undo anywhere in the app.
  const [armed, setArmed] = useState(false);
  const armTimer = useRef(null);
  useEffect(() => () => { if (armTimer.current) clearTimeout(armTimer.current); }, []);
  const askDelete = () => {
    if (armed) { onDelete(habit.id); return; }
    setArmed(true);
    sound.click();
    if (armTimer.current) clearTimeout(armTimer.current);
    armTimer.current = setTimeout(() => { setArmed(false); armTimer.current = null; }, 4000);
  };

  const [editing, setEditing] = useState(false);
  const [eLabel, setELabel] = useState(habit.label);
  const [eTags, setETags] = useState(() => habitTags(habit, tags));
  const [eDesc, setEDesc] = useState(habit.desc || "");
  const [eXP, setEXP] = useState(habitXP(habit));
  const [ePen, setEPen] = useState(habitPenalty(habit));
  const [eOpp, setEOpp] = useState(habit.opposite || "");
  // v73: per-tag allocation, only meaningful when the quest wears 2+ tags
  const [eShare, setEShare] = useState(() => (habit.tagShare && typeof habit.tagShare === "object" ? { ...habit.tagShare } : {}));

  const openEdit = () => {
    setELabel(habit.label);
    setETags(habitTags(habit, tags));
    setEDesc(habit.desc || "");
    setEXP(habitXP(habit));
    setEPen(habitPenalty(habit));
    setEOpp(habit.opposite || "");
    setEShare(habit.tagShare && typeof habit.tagShare === "object" ? { ...habit.tagShare } : {});
    setEditing(true);
  };

  const saveEdit = () => {
    const text = eLabel.trim();
    if (!text) return;
    // v73: a split is only stored when the quest has 2+ tags and the numbers
    // add up. Anything else clears it, which means "full points to every tag"
    // -- the behaviour every existing quest already had.
    let share = null;
    if (eTags.length > 1 && tagShareTotal(eShare) === 100) {
      share = {};
      for (const k of eTags) share[k] = Math.max(0, Math.min(100, +eShare[k] || 0));
    }
    onSave(habit.id, {
      label: text, tags: eTags, desc: eDesc.trim().slice(0, 90),
      xp: Math.max(0, +eXP || 0),
      penalty: Math.max(0, +ePen || 0),
      opposite: eOpp || null,
      tagShare: share,
    });
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="quest-habit-card good editing">
        <div className="routine-edit">
          <input
            className="edit-label"
            value={eLabel}
            onChange={(e) => setELabel(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveEdit()}
            autoFocus
          />
          {/* v52: tags are a multi-select. A quest may wear more than one,
              and each one gets the FULL value on the radar -- see
              computeTagXPRaw for why that is the honest choice. Never zero:
              deselecting the last tag would drop the quest off the chart. */}
          <div className="edit-row edit-row-tags">
            {tags.map((t) => {
              const on = eTags.includes(t.key);
              return (
                <button
                  key={t.key}
                  type="button"
                  className={`area-chip ${on ? "active" : ""}`}
                  style={{ "--ac": t.color }}
                  onClick={() => setETags((prev) =>
                    prev.includes(t.key)
                      ? (prev.length > 1 ? prev.filter((k) => k !== t.key) : prev)
                      : [...prev, t.key])}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          {eTags.length > 1 && (
            <div className="edit-share">
              <div className="edit-share-head">
                <span>points per tag</span>
                <span className={`edit-share-total ${tagShareTotal(eShare) === 0 ? "" : tagShareTotal(eShare) === 100 ? "ok" : "bad"}`}>
                  {tagShareTotal(eShare) === 0 ? "in full" : `${tagShareTotal(eShare)}%`}
                </span>
              </div>
              {eTags.map((key) => {
                const t = tags.find((x) => x.key === key) || { label: key, color: "#7C8591" };
                const cur = Number.isFinite(Number(eShare[key])) ? Number(eShare[key]) : 0;
                return (
                  <label className="edit-share-row" key={key}>
                    <span className="edit-share-name" style={{ color: t.color }}>{t.label}</span>
                    <input
                      type="range" min="0" max="100" step="5" value={cur}
                      onChange={(e) => setEShare((prev) => ({ ...prev, [key]: +e.target.value }))}
                    />
                    <span className="edit-share-val">{cur}%</span>
                  </label>
                );
              })}
              <div className="edit-share-actions">
                <button type="button" className="edit-share-btn" onClick={() => setEShare(evenTagShare(eTags))}>
                  split evenly
                </button>
                <button type="button" className="edit-share-btn" onClick={() => setEShare({})}>
                  full to each
                </button>
              </div>
              <div className="edit-share-hint">
                {tagShareTotal(eShare) === 0
                  ? "unset — this quest counts in full toward every tag. move a slider to share it instead."
                  : tagShareTotal(eShare) === 100
                    ? "the whole quest value is shared across these tags"
                    : "a split has to total 100% before it is saved"}
              </div>
            </div>
          )}
          <input
            className="edit-label edit-desc"
            placeholder="what this actually means (optional)"
            value={eDesc}
            maxLength={90}
            onChange={(e) => setEDesc(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveEdit()}
          />

          {/* reward and penalty are separate on purpose: skipping a workout
              should be allowed to cost less than doing it earns */}
          <div className="edit-row edit-xp-row">
            <label className="edit-xp-field">
              <span className="edit-xp-tag gain">✓ adds</span>
              <input type="number" min="0" step="5" className="duration-input"
                     value={eXP} onChange={(e) => setEXP(e.target.value)} />
            </label>
            <label className="edit-xp-field">
              <span className="edit-xp-tag lose">✗ cuts</span>
              <input type="number" min="0" step="5" className="duration-input"
                     value={ePen} onChange={(e) => setEPen(e.target.value)} />
            </label>
          </div>

          {/* pairing: marking one habit done marks its partner slipped, so
              "sleep early" and "sleep after 12" cannot both be true */}
          <div className="edit-row edit-opp-row">
            <span className="edit-xp-tag">opposite of</span>
            <select className="edit-opp-select" value={eOpp}
                    onChange={(e) => setEOpp(e.target.value)}>
              <option value="">— none —</option>
              {allHabits.filter((h) => h.id !== habit.id).map((h) => (
                <option key={h.id} value={h.id}>{h.label}</option>
              ))}
            </select>
          </div>

          <div className="edit-actions">
            <button className="edit-cancel" onClick={() => setEditing(false)}>cancel</button>
            <button className="edit-save" onClick={saveEdit}>save</button>
          </div>
        </div>
      </div>
    );
  }

  const meta = [];
  if (habitXP(habit) > 0) meta.push(`+${habitXP(habit)}`);
  if (habitPenalty(habit) > 0) meta.push(`−${habitPenalty(habit)}`);

  return (
    <div className="swipe-rail">
      <div className={`swipe-hint right ${swipe.dx > 0 ? "show" : ""} ${swipe.armed === "right" ? "armed" : ""}`}>
        <span>✓ done</span>
      </div>
      <div className={`swipe-hint left ${swipe.dx < 0 ? "show" : ""} ${swipe.armed === "left" ? "armed" : ""}`}>
        <span>✗ failed</span>
      </div>
    <div
      className={`quest-habit-card good edge ${fx ? "just-completed" : ""} ${slipToday ? "slipped" : ""}`}
      key={`h${habit.id}`}
      data-qid={habit.id}
      style={{
        ...cardStateVars(doneToday ? "done" : slipToday ? "failed" : null),
        transform: swipe.dx ? `translateX(${swipe.dx}px)` : undefined,
        transition: swipe.dragging ? "none" : "transform 200ms cubic-bezier(.65,0,.35,1)",
      }}
      {...swipe.handlers}
    >
      {fx > 0 && <span className="xp-pop" key={fx}>+{habitXP(habit)}</span>}
      <span className="area-dot" style={{ background: area.color }} />
      <div className="quest-habit-main">
        <span className="quest-habit-label">{habit.label}</span>
        <span className="quest-habit-meta">
          {meta.join(" / ")} XP
          {tagObjs.map((t) => (
            <span key={t.key} className="quest-tag-pip" style={{ color: t.color }}> · {t.label}</span>
          ))}
          {/* the streak and its freeze are one token: they used to split
              across two lines when the tag label was long, leaving a lone
              snowflake on the next row */}
          {streak > 0 && (
            <span className="quest-streak"> · 🔥{streak}{freezeUsed ? " ❄️" : ""}</span>
          )}
        </span>
        {habit.desc && <span className="quest-habit-desc">{habit.desc}</span>}
        <HabitWeek habit={habit} />
      </div>
      <button
        className="hist-btn"
        onClick={(e) => { e.stopPropagation(); onHistory && onHistory(habit); sound.click(); }}
        aria-label="Quest history"
        title="calendar history"
      >
        <svg viewBox="0 0 24 24" width="13" height="13">
          <rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <rect x="7" y="13" width="3" height="3" fill="currentColor" />
          <rect x="14" y="13" width="3" height="3" fill="currentColor" opacity="0.45" />
        </svg>
      </button>

      <button
        className="link-btn"
        onClick={(e) => { e.stopPropagation(); linkUIBridge.open(refOf("good", habit.id)); sound.click(); }}
        aria-label="Links"
        title="Link to other items"
      >
        <svg viewBox="0 0 24 24" width="12" height="12">
          <path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          <path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      </button>

      {/* v63: no buttons. A quest is answered by swiping the row -- two
          controls per row competed with the gesture that already does the
          job, and on a 360px screen they were squeezing delete. What remains
          is the receipt, not the control: nothing to tap, does not swallow a
          swipe, it just says which way the row went. */}
      {(doneToday || slipToday) && (
        <span
          className={`quest-state ${doneToday ? "done" : "slip"}`}
          aria-label={doneToday ? "done today" : "slipped today"}
          title={doneToday ? "done today" : "slipped today"}
        >
          {doneToday ? "✓" : "✗"}
        </span>
      )}
      <button className="vault-card-edit" onClick={openEdit} aria-label="Edit habit">
        <svg viewBox="0 0 24 24" width="13" height="13">
          <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {armed ? (
        <button className="del-btn armed" onClick={askDelete} aria-label="Confirm delete habit">
          sure?
        </button>
      ) : (
        <button className="del-btn" onClick={askDelete} aria-label="Delete habit">
          <svg viewBox="0 0 24 24" width="13" height="13">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </div>
    </div>
  );
}

function RewardCard({ reward, canClaim, onClaim, onDelete, onSave }) {
  const [editing, setEditing] = useState(false);
  const [eLabel, setELabel] = useState(reward.label);
  const [eCost, setECost] = useState(reward.cost);

  const openEdit = () => {
    setELabel(reward.label);
    setECost(reward.cost);
    setEditing(true);
  };
  const saveEdit = () => {
    const text = eLabel.trim();
    if (!text) return;
    onSave(reward.id, { label: text, cost: Math.max(1, +eCost || reward.cost) });
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="reward-card">
        <div className="routine-edit">
          <input
            className="edit-label"
            value={eLabel}
            onChange={(e) => setELabel(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveEdit()}
            autoFocus
          />
          <div className="edit-row">
            <input type="number" min="1" step="10" className="duration-input" value={eCost} onChange={(e) => setECost(e.target.value)} />
            <span className="edit-unit">XP cost</span>
          </div>
          <div className="edit-actions">
            <button className="edit-cancel" onClick={() => setEditing(false)}>cancel</button>
            <button className="edit-save" onClick={saveEdit}>save</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="reward-card">
      <div className="reward-top">
        <span className="reward-label">{reward.label}</span>
        <div className="project-card-actions">
          <button className="vault-card-edit" onClick={openEdit} aria-label="Edit reward">
            <svg viewBox="0 0 24 24" width="13" height="13">
              <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button className="vault-card-del" onClick={() => onDelete(reward.id)} aria-label="Delete reward">
            <svg viewBox="0 0 24 24" width="13" height="13">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>
      <span className="reward-cost">{reward.cost} ◉</span>
      <button className="reward-claim" disabled={!canClaim} onClick={() => onClaim(reward.id)}>
        {canClaim ? "claim reward" : "not enough coins"}
      </button>
      {reward.claimed?.length > 0 && <span className="reward-claimed-count">claimed {reward.claimed.length}x</span>}
    </div>
  );
}

/** Tap a radar vertex and this says exactly what it is made of (#8).
 *
 *  Deliberately not a modal: it opens underneath the chart it describes, so
 *  the dot you tapped is still on screen next to the number it produced.
 */
function AxisDetail({ axis, habits, onClose }) {
  const b = useMemo(() => axisBreakdown(habits, axis.pick, axis.daily), [habits, axis]);
  const clamped = b.raw < 0;
  return (
    <div className="axis-pop" role="dialog" aria-label={`${axis.label} points`}>
      <div className="axis-pop-head">
        <span className="axis-pop-dot" style={{ background: axis.color || "var(--accent)" }} />
        <span className="axis-pop-name">{axis.label}</span>
        <button className="axis-pop-close" onClick={onClose} aria-label="Close">×</button>
      </div>

      <div className="axis-pop-value">
        <span className="axis-pop-xp">{b.value}</span>
        <span className="axis-pop-unit">XP</span>
        {clamped && <span className="axis-pop-raw">held at zero · true balance {b.raw}</span>}
      </div>

      <div className="axis-pop-split">
        <span className="axis-pop-gain">+{b.gained}</span>
        <span className="axis-pop-sep">/</span>
        <span className="axis-pop-lose">−{b.lost}</span>
        <span className="axis-pop-meta">{b.done} done · {b.slipped} slipped · {b.count} item{b.count === 1 ? "" : "s"}</span>
      </div>

      {b.dailyCount > 0 && (
        <div className="axis-pop-daily">
          {b.dailyXP} of that is daily tasks ({b.dailyCount} tagged here)
        </div>
      )}

      {b.rows.length === 0 ? (
        <div className="axis-pop-empty">nothing tagged here yet</div>
      ) : (
        <div className="axis-pop-rows">
          {b.rows.slice(0, 6).map((r) => (
            <div key={r.id} className="axis-pop-row">
              <span className="axis-pop-row-label">
                {r.daily && <span className="axis-pop-daily-mark">◉</span>}{r.label}
              </span>
              <span className={`axis-pop-row-net ${r.net < 0 ? "neg" : r.net > 0 ? "pos" : ""}`}>
                {r.net > 0 ? `+${r.net}` : r.net}
              </span>
            </div>
          ))}
          {b.rows.length > 6 && <div className="axis-pop-more">+{b.rows.length - 6} more</div>}
        </div>
      )}
    </div>
  );
}

// Tag levels are derived, not saved. Unlike an explicitly allocated radar
// share, a multi-tag item earns its full value on each tag in this view.
function tagLevelRows(tags, habits, inventory, ledger, today, weekStart) {
  return tags.map((tag) => {
    const quests = (habits || []).filter((h) => habitTags(h, tags).includes(tag.key));
    const tasks = (inventory || []).filter((t) => dailyTags(t, tags).includes(tag.key));
    const xp = Math.max(0, quests.reduce((n, h) => n + habitNet(h), 0)
      + tasks.reduce((n, t) => n + dailyItemXP(t), 0) + tagPenaltyTotal(tag.key, ledger));
    const { level, into, span } = levelFromXP(xp);
    const validDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
    const available = quests.length + tasks.length > 0 &&
      quests.every((h) => Array.isArray(h.history) && h.history.every((e) => validDate(typeof e === "string" ? e : e && e.d))) &&
      tasks.every((t) => Array.isArray(t.history) && t.history.every(validDate));
    const recent = (d) => d >= weekStart && d <= today;
    const week = available ? quests.reduce((n, h) => n + normaliseHistory(h.history)
      .filter((e) => e.t === "done" && recent(e.d)).length * habitXP(h), 0)
      + tasks.reduce((n, t) => n + t.history.filter(recent).length * dailyValue(t), 0) : null;
    return { ...tag, xp, level, into, span, pct: into / span * 100, week };
  }).sort((a, b) => a.pct - b.pct || a.label.localeCompare(b.label));
}

function TagLevelBars({ rows }) {
  const [expanded, setExpanded] = useState(null);
  return <div className="tag-level-list" aria-label="Tag levels">
    {rows.map((row) => <div className="tag-level-row" key={row.key} style={{ "--tag-color": row.color }}>
      <button className="tag-level-toggle" type="button" aria-expanded={expanded === row.key}
        onClick={() => setExpanded(expanded === row.key ? null : row.key)}>
        <span className="tag-level-name">&gt; {row.label}</span>
        <span className="tag-level-number">lv.{String(row.level).padStart(2, "0")}</span>
        <span className="tag-level-track" aria-hidden="true">{Array.from({ length: 10 }, (_, i) =>
          <span className="tag-level-cell" key={i}><span style={{ "--fill": `${Math.max(0, Math.min(100, row.pct * 10 - i * 100))}%`, "--delay": `${i * 45}ms` }} /></span>)}</span>
        <span className="tag-level-pct">{Math.floor(row.pct)}%</span>
        {row.week !== null && <span className="tag-level-week">+{row.week}/7d</span>}
      </button>
      {expanded === row.key && <div className="tag-level-detail">{row.xp} total XP · {row.span - row.into} XP to next level</div>}
    </div>)}
  </div>;
}

function QuestView({ habits, setHabits, rewards, setRewards, tagCtl, coins = 0, spend,
                     inventory = [], setInventory, penaltyLedger = [] }) {
  const ledger = penaltyLedger;
  const tags = tagCtl.tags;
  const [areaFilter, setAreaFilter] = useState("all");
  const [showTagEditor, setShowTagEditor] = useState(false);
  const [pickedAxis, setPickedAxis] = useState(null);
  const [tagView, setTagView] = useState(() => {
    try { return localStorage.getItem("tasksh.tags.view.v1") === "bars" ? "bars" : "radar"; }
    catch { return "radar"; }
  });
  const chooseTagView = (view) => {
    setTagView(view);
    try { localStorage.setItem("tasksh.tags.view.v1", view); } catch {}
  };
  const [historyFor, setHistoryFor] = useState(null);
  const totalXP = useMemo(() => computeTotalXP(habits, inventory), [habits, inventory]);
  // v41: rewards are paid for in COINS, not XP.
  //
  // Daily quests and pomodoro blocks both minted coins and nothing anywhere
  // accepted them, while the reward centre charged XP -- so spending a
  // reward quietly dragged the number that also drives levels and the pet.
  // Two currencies, one sink, and the sink was plumbed to the wrong one.
  // XP is now progression only; coins are the spendable balance.
  const { level, into, span } = levelFromXP(totalXP);
  const levelPct = Math.round((into / span) * 100);

  /**
   * Records ✓ done or ✗ slipped for today.
   *
   * If the habit is paired with an opposite, the partner gets the inverse
   * mark: you cannot have both slept early and slept after midnight. The
   * partner is updated in the SAME setHabits call, because two sequential
   * updaters would each see stale state.
   */
  const markToday = (id, type, quiet = false) => {
    const today = getISTDateString(0);
    const cur = habits.find((h) => h.id === id);
    if (!cur) return;
    // derive before dispatching -- the updater may not have run yet
    const had = type === "done" ? habitDoneOn(cur, today) : habitSlipOn(cur, today);
    const willBeOn = !had;
    const partnerId = cur.opposite ? String(cur.opposite) : null;
    // v64: everything needed to put the board back exactly as it was
    const snapshot = habits;
    const undoLabel = `${cur.label} · ${had ? "cleared" : type === "done" ? "done" : "slipped"}`;

    setHabits((prev) => prev.map((h) => {
      if (h.id === id) return markHabit(h, today, type);
      if (willBeOn && partnerId && String(h.id) === partnerId) {
        const inverse = type === "done" ? "slip" : "done";
        const already = inverse === "done" ? habitDoneOn(h, today) : habitSlipOn(h, today);
        return already ? h : markHabit(h, today, inverse);
      }
      return h;
    }));

    // Links mean "when this is COMPLETED, complete that too". A slip is not a
    // completion event, so it must not travel: clicking ✗ on Deep Work was
    // silently slipping a linked habit the user never touched. Only the done
    // mark propagates -- opposite-pairing above is the mechanism for slips.
    if (type === "done") linkBridge.propagate("good", id, willBeOn);

    if (!willBeOn) { sound.click(); return; }
    if (type === "done") {
      // a swipe plays its own gesture sound before calling through, so the
      // button sound would be a second voice on top of it
      if (!quiet) sound.success();
      petBus.emit("habitDone");
      // hidden-achievement triggers: note the hour the user actually finished
      const hh = getISTParts().hour;
      if (hh < 6) saveMeta({ earlyFinish: true });
      if (hh >= 0 && hh < 4) saveMeta({ lateFinish: true });
    } else {
      if (!quiet) sound.error();
      petBus.emit("badHabit");
    }

    // v64: the row holds its place for a moment before the sort moves it.
    // Without this the list re-orders under your thumb and the next swipe
    // lands on a different quest than the one you were looking at.
    holdSort();
    undoBus.offer(() => setHabits(snapshot), undoLabel);
  };

  const delHabit = (id) => { setHabits((prev) => prev.filter((h) => h.id !== id)); sound.delete(); };
  const saveHabit = (id, patch) => setHabits((prev) => prev.map((h) => (h.id === id ? { ...h, ...patch } : h)));

  const claimReward = (id) => {
    const reward = rewards.find((r) => r.id === id);
    if (!reward || coins < reward.cost) { sound.error(); return; }
    const today = getISTDateString(0);
    if (spend) spend(reward.cost);
    setRewards((prev) => prev.map((r) => (r.id === id ? { ...r, claimed: [...(r.claimed || []), today] } : r)));
    sound.success();
    petBus.emit("rewardClaimed");
  };
  const delReward = (id) => { setRewards((prev) => prev.filter((r) => r.id !== id)); sound.delete(); };
  const saveReward = (id, patch) => setRewards((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const [ghLabel, setGhLabel] = useState("");
  const [ghArea, setGhArea] = useState(() => (tags[0] ? tags[0].key : "work"));
  const [ghXP, setGhXP] = useState(20);
  const [ghPen, setGhPen] = useState(0);
  const [rwLabel, setRwLabel] = useState("");
  const [rwCost, setRwCost] = useState(100);

  const addHabit = () => {
    const t = ghLabel.trim();
    if (!t) return;
    setHabits((prev) => [...prev, {
      id: makeId(), label: t, tags: [ghArea],
      xp: Math.max(0, +ghXP || 0),
      penalty: Math.max(0, +ghPen || 0),
      history: [],
    }]);
    setGhLabel("");
    sound.click();
  };

  const addReward = () => {
    const t = rwLabel.trim();
    if (!t) return;
    setRewards((prev) => [...prev, { id: makeId(), label: t, cost: +rwCost || 50, claimed: [] }]);
    setRwLabel("");
    sound.click();
  };

  // Radar plots the finer sub-categories (10 vertices) rather than the 4
  // broad areas, so the shape reads as detailed instead of a sparse diamond.
  // Each vertex keeps its parent area's colour so the four groups stay
  // visually legible around the ring.
  /** One axis per tag. Full credit (option ①): a quest wearing two tags
   *  contributes its whole value to both, so the axes do NOT sum to your
   *  total XP and were never meant to. See computeTagXPRaw. */
  /** v53: daily tasks land here too. Each axis is quests + daily tasks, so
   *  "20 laps on roof" finally shows up as Body instead of only as coins. */
  const areaAxes = useMemo(() => tags.map((t) => ({
    key: t.key, label: t.label, color: t.color,
    value: tagAxisXP(t.key, habits, tags, inventory, ledger),
    raw: tagAxisRaw(t.key, habits, tags, inventory, ledger),
    penalty: tagPenaltyTotal(t.key, ledger),
    pick: (h) => habitTags(h, tags).includes(t.key),
    daily: (inventory || []).filter((x) => dailyTags(x, tags).includes(t.key)),
  })), [tags, habits, inventory, ledger]);

  const tagRows = useMemo(() => tagLevelRows(tags, habits, inventory, ledger,
    getISTDateString(0), getISTDateString(-6)), [tags, habits, inventory, ledger]);

  /** Which axis is carrying the week and which one is being neglected.
   *
   *  The polygon answers "what shape am I" but never in words, and reading a
   *  radar precisely is hard at 12 axes on a phone. Naming the two extremes
   *  costs one line and is the thing you would otherwise have to work out.
   *  Only shown when the axes actually differ -- on a fresh profile every
   *  axis is zero and a split of "strongest work, weakest body" would be a
   *  lie dressed as insight. */
  const radarSplit = useMemo(() => {
    if (areaAxes.length < 2) return null;
    const vals = areaAxes.map((a) => a.value);
    if (Math.max(...vals) === Math.min(...vals)) return null;
    const strong = areaAxes.reduce((a, b) => (b.value > a.value ? b : a));
    const weak = areaAxes.reduce((a, b) => (b.value < a.value ? b : a));
    return { strong, weak };
  }, [areaAxes]);

  // A fixed ceiling, so growth pushes the polygon outward instead of
  // flattening its neighbours.
  const radarMax = useMemo(() => {
    const peak = Math.max(...areaAxes.map((x) => x.value), 1);
    const step = peak <= 100 ? 25 : peak <= 500 ? 50 : 100;
    return Math.ceil(peak / step) * step;
  }, [areaAxes]);

  // How much of the chart is double-counted, so the one number that could
  // mislead is stated rather than hidden.
  const doubleTagged = useMemo(
    () => habits.filter((h) => habitTags(h, tags).length > 1).length
        + (inventory || []).filter((t) => dailyTags(t, tags).length > 1).length,
    [habits, inventory, tags]
  );

  /** Stated rather than hidden: a daily task with no tag is invisible to the
   *  chart, and that is exactly the failure mode v53 exists to end. */
  const untaggedDaily = useMemo(
    () => (inventory || []).filter((t) => dailyTags(t, tags).length === 0).length,
    [inventory, tags]
  );

  // v64: after a mark the row stays put for 700ms before the sort runs, so
  // the list never re-orders between your finger leaving the screen and your
  // next swipe arriving.
  // Holds the ORDER ON SCREEN, not just "stop sorting" -- freezing the sort
  // alone drops back to the stored array order, which is a different jump.
  const [frozenIds, setFrozenIds] = useState(null);
  const freezeTimer = useRef(null);
  const holdSort = () => {
    setFrozenIds(visibleHabits.map((h) => h.id));
    clearTimeout(freezeTimer.current);
    freezeTimer.current = setTimeout(() => setFrozenIds(null), 700);
  };
  useEffect(() => () => clearTimeout(freezeTimer.current), []);

  const todayStr = getISTDateString(0);
  // v63: display order is alphabetical, then done, then slipped. The stored
  // array keeps its own order; nothing here writes back.
  const habitsForView = areaFilter === "all" ? habits : habits.filter((h) => habitTags(h, tags).includes(areaFilter));
  const visibleHabits = (frozenIds
    ? [...habitsForView].sort((a, b) => {
        const ia = frozenIds.indexOf(a.id);
        const ib = frozenIds.indexOf(b.id);
        return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib);
      })
    : sortQuests(habitsForView, todayStr));

  // v64: net XP per day for the last fortnight. The radar shows shape, the
  // donut shows totals -- neither shows whether you are going up.
  const spark = useMemo(() => {
    const days = Array.from({ length: 14 }, (_, i) => getISTDateString(i - 13));
    return days.map((d) => ({
      d,
      v: habits.reduce((n, h) => {
        const done = (h.history || []).some((x) => x.d === d && x.t === "done");
        const slip = (h.history || []).some((x) => x.d === d && x.t === "slip");
        return n + (done ? habitXP(h) : 0) - (slip ? habitPenalty(h) : 0);
      }, 0),
    }));
  }, [habits]);
  const earnedXP = habits.reduce((s, h) => s + habitXP(h) * countHist(h, "done"), 0)
                 + computeDailyTotalXP(inventory);
  const lostXP = habits.reduce((s, h) => s + habitPenalty(h) * countHist(h, "slip"), 0);
  const spentXP = rewards.reduce((s, r) => s + r.cost * (r.claimed?.length || 0), 0);
  const habitsDoneToday = habits.filter((h) => habitDoneOn(h, todayStr)).length;
  const habitsSlippedToday = habits.filter((h) => habitSlipOn(h, todayStr)).length;

  return (
    <div className="task-list vault-scroll">
      <div className="hero-card hero-card-viz">
        <div className="hero-viz-row">
          <RadialProgress
            pct={levelPct}
            size={112}
            stroke={9}
            color="#5EEAD4"
            label={`LVL ${level}`}
            sublabel={titleForLevel(level)}
          />
          <div className="hero-viz-stats">
            <span className="hero-xp-total"><AnimatedNumber value={totalXP} /> <small>XP</small></span>
            <span className="hero-xp-spend">◉ {coins} to spend</span>
            <span className="hero-xp-sub">{into}/{span} to next level</span>
            <div className="hero-xp-split">
              <span className="hero-xp-earned">+<AnimatedNumber value={earnedXP} /></span>
              <span className="hero-xp-lost">−<AnimatedNumber value={lostXP} /></span>
            </div>
          </div>
        </div>
      </div>

      <div className="section-header"><span>TAGS</span></div>
      <div className="radar-card">
        <div className="radar-controls">
          <div className="radar-mode">
            <button type="button" className={tagView === "radar" ? "active" : ""} aria-pressed={tagView === "radar"} onClick={() => chooseTagView("radar")}>[ radar ]</button>
            <button type="button" className={tagView === "bars" ? "active" : ""} aria-pressed={tagView === "bars"} onClick={() => chooseTagView("bars")}>[ bars ]</button>
          </div>
          <button className="radar-edit" onClick={() => setShowTagEditor(true)}>edit tags</button>
        </div>
        {tagView === "bars" ? <TagLevelBars rows={tagRows} /> : <>
        <RadarChart
          axes={areaAxes}
          size={252}
          maxValue={radarMax}
          picked={pickedAxis}
          onPick={(ax) => { setPickedAxis(pickedAxis === ax.key ? null : ax.key); sound.click(); }}
        />
        {pickedAxis && areaAxes.some((a) => a.key === pickedAxis) && (
          <AxisDetail
            axis={areaAxes.find((a) => a.key === pickedAxis)}
            habits={habits}
            onClose={() => { setPickedAxis(null); sound.whoosh(); }}
          />
        )}
        {!pickedAxis && (
          <div className="radar-hint">tap a dot for its exact points</div>
        )}
        {!pickedAxis && areaAxes.length > 1 && radarSplit && (
          <div className="radar-split">
            <span className="rs-strong">
              <span className="rs-dot" style={{ background: radarSplit.strong.color }} />
              strongest {radarSplit.strong.label} · {radarSplit.strong.value}
            </span>
            <span className="rs-weak">
              <span className="rs-dot" style={{ background: radarSplit.weak.color }} />
              weakest {radarSplit.weak.label} · {radarSplit.weak.value}
            </span>
          </div>
        )}
        {doubleTagged > 0 && (
          <div className="radar-note">
            {doubleTagged} thing{doubleTagged === 1 ? " counts" : "s count"} toward more than one
            tag, in full. The axes add up to more than your XP on purpose — your
            level still counts each one once.
          </div>
        )}
        {untaggedDaily > 0 && (
          <div className="radar-note">
            {untaggedDaily} daily task{untaggedDaily === 1 ? " has" : "s have"} no tag — {untaggedDaily === 1 ? "it pays" : "they pay"} coins
            and level but {untaggedDaily === 1 ? "lands" : "land"} on no axis. Tag {untaggedDaily === 1 ? "it" : "them"} on the TASKS tab.
          </div>
        )}
        </>}
      </div>

      {(earnedXP > 0 || lostXP > 0) && (
        <>
          <div className="section-header"><span>XP SOURCE</span></div>
          <XPSpark data={spark} />
          <div className="donut-card">
            <DonutChart
              size={120}
              stroke={16}
              centerLabel={totalXP}
              centerSublabel="net XP"
              segments={[
                { key: "earned", label: "Earned", value: earnedXP, color: "#5EEAD4" },
                { key: "lost", label: "Lost", value: lostXP, color: "#F0576B" },
              ]}
            />
            <div className="donut-legend">
              <div className="donut-legend-row">
                <span className="donut-legend-dot" style={{ background: "#5EEAD4" }} />
                <span>Earned from good habits</span>
                <span className="donut-legend-val"><AnimatedNumber value={earnedXP} /></span>
              </div>
              <div className="donut-legend-row">
                <span className="donut-legend-dot" style={{ background: "#F0576B" }} />
                <span>Lost to bad habits</span>
                <span className="donut-legend-val"><AnimatedNumber value={lostXP} /></span>
              </div>
              <div className="donut-legend-row">
                <span className="donut-legend-dot" style={{ background: "#F5A623" }} />
                <span>Coins spent on rewards</span>
                <span className="donut-legend-val"><AnimatedNumber value={spentXP} /></span>
              </div>
              <div className="donut-legend-row donut-legend-total">
                <span className="donut-legend-dot" style={{ background: "transparent" }} />
                <span>Level progress (spending doesn&apos;t count)</span>
                <span className="donut-legend-val"><AnimatedNumber value={totalXP} /></span>
              </div>
            </div>
          </div>
        </>
      )}

      <div className="area-filter">
        <button className={areaFilter === "all" ? "active" : ""}
                onClick={() => setAreaFilter("all")}>all</button>
        {tags.map((t) => (
          <button key={t.key}
                  className={areaFilter === t.key ? "active" : ""}
                  style={{ "--ac": t.color }}
                  onClick={() => { setAreaFilter(t.key); sound.click(); }}>
            {t.label}
          </button>
        ))}
      </div>

      {showTagEditor && (
        <TagEditor
          tagCtl={tagCtl}
          usage={Object.fromEntries(tags.map((t) => [
            t.key,
            habits.filter((h) => habitTags(h, tags).includes(t.key)).length
              + (inventory || []).filter((x) => dailyTags(x, tags).includes(t.key)).length,
          ]))}
          onDropTag={(key) => {
            setHabits((prev) => prev.map((h) => {
              const kept = habitTags(h, tags).filter((k) => k !== key);
              return { ...h, tags: kept.length ? kept : [tags.find((t) => t.key !== key)?.key].filter(Boolean) };
            }));
            // Daily tasks are allowed to end up with nothing -- unlike a quest
            // they have no fallback, so dropping the tag drops them off the
            // chart rather than reassigning them somewhere they do not belong.
            if (setInventory) {
              setInventory((prev) => prev.map((x) => (
                dailyTags(x, tags).includes(key)
                  ? { ...x, tags: dailyTags(x, tags).filter((k) => k !== key) }
                  : x
              )));
            }
          }}
          onClose={() => setShowTagEditor(false)}
        />
      )}
      {historyFor && (
        <QuestHistory
          habit={habits.find((h) => h.id === historyFor.id) || historyFor}
          onClose={() => { setHistoryFor(null); sound.whoosh(); }}
        />
      )}

      <div className="section-header habits-header">
        <span>HABITS</span>
        <span className="habits-today">
          {habitsDoneToday} of {habits.length} done today
          {habitsSlippedToday > 0 ? ` · ${habitsSlippedToday} slipped` : ""}
        </span>
      </div>
      <div className="quest-habit-list">
        {habits.length === 0 ? (
          <div className="empty-state">
            <div className="glyph">{"{ }"}</div>
            <div className="msg">no habits yet</div>
          </div>
        ) : (
          visibleHabits.map((h, i) => (
            <HabitCard
              key={h.id}
              habit={h}
              allHabits={habits}
              tags={tags}
              onMark={markToday}
              onHistory={(h) => setHistoryFor(h)}
              onDelete={delHabit}
              onSave={saveHabit}
              index={i}
              total={visibleHabits.length}
            />
          ))
        )}
      </div>
      <div className="composer">
        <input
          type="text"
          placeholder="new habit..."
          value={ghLabel}
          onChange={(e) => setGhLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addHabit()}
        />
        <button className="add-btn" onClick={addHabit} aria-label="Add habit">
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="duration-chips">
        {tags.map((t) => (
          <button key={t.key} className={ghArea === t.key ? "active" : ""}
                  style={{ "--ac": t.color }} onClick={() => setGhArea(t.key)}>
            {t.label}
          </button>
        ))}
        <label className="new-xp-field">
          <span className="edit-xp-tag gain">✓</span>
          <input type="number" min="0" step="5" className="duration-custom" value={ghXP}
                 onChange={(e) => setGhXP(+e.target.value || 0)} />
        </label>
        <label className="new-xp-field">
          <span className="edit-xp-tag lose">✗</span>
          <input type="number" min="0" step="5" className="duration-custom" value={ghPen}
                 onChange={(e) => setGhPen(+e.target.value || 0)} />
        </label>
      </div>

      <div className="section-header"><span>REWARD-CENTER</span></div>
      <div className="vault-grid">
        {rewards.length === 0 ? (
          <div className="empty-state">
            <div className="glyph">{"{ }"}</div>
            <div className="msg">no rewards set up</div>
          </div>
        ) : (
          rewards.map((r) => (
            <RewardCard key={r.id} reward={r} canClaim={coins >= r.cost} onClaim={claimReward} onDelete={delReward} onSave={saveReward} />
          ))
        )}
      </div>
      <div className="composer">
        <input
          type="text"
          placeholder="new reward..."
          value={rwLabel}
          onChange={(e) => setRwLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addReward()}
        />
        <input type="number" min="10" step="10" className="duration-custom" value={rwCost} onChange={(e) => setRwCost(+e.target.value || 50)} />
        <button className="add-btn" onClick={addReward} aria-label="Add reward">
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export { MONTH_NAMES, QuestView, capBoards, cardStateVars, colorForId, computeDailyTotalXP, computeTotalXP, cumulativeXPForLevel, dailyDoneCount, dailyItemXP, dailyLastDone, dailyTags, daysAgoLabel, habitDoneOn, habitSlipOn, levelFromXP, loadPenaltyState, logDailyDone, mergeHabitLists, nativeScheduleNight, nativeShell, penaltyApplyLedger, penaltyDaysToSettle, penaltyForDay, reconcileNotifications, savePenaltyState, seedBadHabits, seedGoodHabits, seedRewards, setThemeRamp, titleForLevel, useSwipeMark, useTags, whenNative };
