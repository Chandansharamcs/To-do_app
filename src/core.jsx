import { streakInfo } from "./lib/streak.mjs";



// ---- design tokens ----
// bg: #0B0D10 panel: #14171C accent(cyan): #5EEAD4 accent2(amber): #F5A623
// danger: #F0576B text: #E7EAEE muted: #6B7280 mono: JetBrains Mono, sans: Inter

// ---- unique id generation ----
// Seeded from Date.now() (not a small fixed counter) so freshly-generated
// ids never collide with ids created in a previous session after a reload.
// Each call also increments the seed, so ids created in the same tick
// (e.g. importing several items at once) stay unique too.
let __idSeed = Date.now();
function makeId() {
  __idSeed += 1;
  return __idSeed;
}

// pushes the global id seed forward so newly-created items never collide
// with ids that were just imported from a backup file
function ensureIdSeedAbove(value) {
  if (typeof value === "number" && Number.isFinite(value) && value > __idSeed) {
    __idSeed = value;
  }
}

const PRIORITIES = [
  { key: "low", label: "low", color: "#6B7280" },
  { key: "mid", label: "mid", color: "#5EEAD4" },
  { key: "high", label: "high", color: "#F5A623" },
];

// ---- IST clock + calendar helpers ----
function getISTParts() {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(new Date());
  const get = (type) => +parts.find((p) => p.type === type).value;
  return { hour: get("hour"), minute: get("minute"), second: get("second") };
}

function getISTDateLabel() {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  return fmt.format(new Date());
}

// Minutes past IST midnight at which one day becomes the next. 03:00 is the
// "still awake, still yesterday" line: a quest finished at 01:30 belongs to
// the day you were up for, and the board does not reshuffle under your thumb
// at midnight.
const DAY_ROLLOVER_MINUTES = 3 * 60;

// "YYYY-MM-DD" for the IST calendar day at `offsetDays` from now (can be negative)
function getISTDateString(offsetDays = 0) {
  // v63: the day rolls over at 03:00 IST, not at midnight. Subtracting the
  // rollover before formatting means everything downstream -- streaks, the
  // seven-day strips, the daily board, expense dates, "yesterday" labels --
  // inherits the rule for free, because they all ask this one function what
  // day it is. Two of them used to answer for themselves; that is how a
  // habit and a streak end up disagreeing about the day you were awake for.
  const d = new Date(Date.now() - DAY_ROLLOVER_MINUTES * 60000 + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}

/** The last seven days, oldest first, for any history of date strings.
 *
 *  v55 inlined this inside RoutinesCard; v58 puts the same strip on Today's
 *  spotlight card, so it lives here once. Two copies of a date rule is how
 *  the two tabs end up disagreeing about what "yesterday" was. */
function last7Days(history) {
  const set = new Set(history || []);
  return Array.from({ length: 7 }, (_, i) => {
    const off = i - 6;
    const d = getISTDateString(off);
    return { d, on: set.has(d), today: off === 0 };
  });
}

function getISTWeekdayShort(offsetDays = 0) {
  const d = new Date(Date.now() - DAY_ROLLOVER_MINUTES * 60000 + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", weekday: "narrow" }).format(d);
}

function timeToMinutes(t) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

function minutesToLabel(mins) {
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const ampm = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

function formatDuration(mins) {
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function minutesToInputValue(mins) {
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// current streak of consecutive IST-days present in `history`, counting
// from today backward (streak stays alive for one pending day: if
// yesterday was done but today isn't checked off *yet*, it still shows).
//
// Also grants a "freeze": one missed day can be silently bridged without
// breaking the streak, and a fresh freeze regenerates every 7 completed
// days. This mirrors the "streak freeze" pattern used by most habit
// trackers, since a single off day resetting weeks of progress to zero
// tends to make people give up rather than keep going.
// Days bought back with a shop freeze (see src/lib/shop.mjs). The shop module
// publishes them here so all four streak call sites pick them up unchanged.
let __protectedDays = [];
function setProtectedDays(days) { __protectedDays = Array.isArray(days) ? days : []; }

function streakFreezeInfo(history) {
  return streakInfo(history, getISTDateString(0), __protectedDays);
}

// ---- daily tasks as tagged points (v53) -----------------------------------
//
// Until v53 a daily task paid coins and nothing else, so the radar -- which
// reads XP -- could not see them at all. Nine of the twenty things in this
// user's inventory are physical (laps, push-ups, punches, hangs, karate, two
// workouts) and the Body axis still read 2 quests. The work was being done;
// the chart had no way to hear about it.
//
// A daily task now carries `tags` and a `history` of the days it was ticked.
// Its difficulty value is paid TWICE over: once as coins (the spendable
// currency, unchanged) and once as points into every tag it wears. Same
// full-credit rule as quests -- a 2-tag task gives its whole value to both
// axes, because it genuinely was both.
const DIFF_VALUE = { easy: 10, mid: 50, hard: 100 };

export { setProtectedDays, DAY_ROLLOVER_MINUTES, DIFF_VALUE, PRIORITIES, ensureIdSeedAbove, formatDuration, getISTDateLabel, getISTDateString, getISTParts, last7Days, makeId, minutesToInputValue, minutesToLabel, streakFreezeInfo, timeToMinutes };
