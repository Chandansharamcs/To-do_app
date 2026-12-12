import { ALL_KEY, budgetStatus } from "./lib/budget.mjs";
import React, { useState, useMemo, useEffect, useCallback } from "react";
import { getISTDateString, makeId } from "./core.jsx";
import { sound } from "./sound.jsx";
import { DonutChart } from "./charts.jsx";
import { useFlash } from "./chrome.jsx";
import { MONTH_NAMES, useSwipeMark } from "./quest.jsx";
import { rngGroup } from "./rngdle.jsx";
import { loadStored } from "./tools.jsx";


// ============================================================
// EXPENSES (v46)
//
// Deliberately the "simple" tier you asked for: spending, categories and
// charts. No income, no balance, no budgets, no bank link. Everything is
// local, like the rest of the app.
//
// The three things the research kept naming as the difference between a
// tracker you keep using and one you abandon in a week:
//   1. entry has to be fast -- amount first, big keys, one hand
//   2. a daily view with an average, not just a monthly total
//   3. categories that are quick to pick and quick to read back
// Those are what got built. Receipt capture and auto-categorisation need a
// camera and a server, which this app is not.
// ============================================================

const STORAGE_KEY_EXPENSES = "tasksh.expenses.v1";

/** Starter categories. Colours come from the existing area palette rather
 *  than a new one, so a theme change carries them along. */
const EXPENSE_CATS = [
  { key: "food",      label: "food",      color: "#F59E0B", glyph: "◍" },
  { key: "transport", label: "transport", color: "#60A5FA", glyph: "▸" },
  { key: "bills",     label: "bills",     color: "#FB7185", glyph: "▤" },
  { key: "shopping",  label: "shopping",  color: "#C084FC", glyph: "◆" },
  { key: "health",    label: "health",    color: "#5EEAD4", glyph: "✚" },
  { key: "fun",       label: "fun",       color: "#34D399", glyph: "★" },
  { key: "other",     label: "other",     color: "#9AA4B2", glyph: "·" },
];

const EXPENSE_CURRENCIES = ["₹", "$", "€", "£", "¥"];

/** Accepts what a person actually types into an amount box.
 *
 *  "1,200" (grouping), "12.50", " 40 ", and running sums like "120+45+30"
 *  or "500-120" -- the calculator-style entry every fast tracker has, because
 *  splitting a bill in your head and typing one number is the step people
 *  skip. Parsed by hand rather than with eval: this takes user text.
 *  Returns null for anything it cannot read, never NaN.
 */
function parseAmount(text) {
  const raw = String(text == null ? "" : text).replace(/[,\s₹$€£¥]/g, "");
  if (!raw) return null;
  // every term must actually contain a digit, so "12+", "1..2" and a bare
  // operator are refused rather than silently read as the part before them
  if (!/^\d*\.?\d+([+-]\d*\.?\d+)*$/.test(raw)) return null;
  const parts = raw.match(/[+-]?[^+-]+/g);
  if (!parts) return null;
  let total = 0;
  for (const p of parts) {
    const sign = p[0] === "-" ? -1 : 1;
    const body = p.replace(/^[+-]/, "");
    if (body === "" || body === ".") return null;
    const v = Number(body);
    if (!Number.isFinite(v)) return null;
    total += sign * v;
  }
  if (!Number.isFinite(total) || total <= 0) return null;
  // money is stored in whole minor units (paise/cents) so repeated addition
  // can never drift the way 0.1 + 0.2 does
  return Math.round(total * 100);
}

/** Minor units back to something readable. Whole amounts lose the ".00",
 *  because "₹240" is the number you remember and "₹240.00" is noise. */
function formatMoney(minor, currency = "₹", { compact = false } = {}) {
  const neg = minor < 0;
  const abs = Math.abs(Math.round(minor || 0));
  if (compact && abs >= 10000000) return `${neg ? "−" : ""}${currency}${(abs / 10000000).toFixed(1)}L`;
  if (compact && abs >= 100000) return `${neg ? "−" : ""}${currency}${(abs / 100000).toFixed(1)}k`;
  const whole = Math.floor(abs / 100);
  const cents = abs % 100;
  const grouped = rngGroup(whole);
  return `${neg ? "−" : ""}${currency}${grouped}${cents ? `.${String(cents).padStart(2, "0")}` : ""}`;
}

/** "2026-10-18" -> "2026-10". The month key everything groups by. */
function expenseMonthKey(dateStr) {
  return String(dateStr || "").slice(0, 7);
}

function expenseMonthLabel(monthKey) {
  const [y, m] = String(monthKey).split("-").map(Number);
  return `${MONTH_NAMES[(m || 1) - 1]} ${y}`;
}

function daysInMonth(monthKey) {
  const [y, m] = String(monthKey).split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Everything the month view needs, in one pass.
 *
 *  `today` is passed in rather than read from the clock so the per-day
 *  average can be "so far this month" for the current month and "the whole
 *  month" for a past one -- dividing October's spending by 31 on the 3rd
 *  gives an average that is wrong by a factor of ten.
 */
function summariseExpenses(items, monthKey, today) {
  const mine = (items || []).filter((e) => expenseMonthKey(e.d) === monthKey);
  const total = mine.reduce((s, e) => s + e.amt, 0);

  const byCat = {};
  const byDay = {};
  let biggest = null;
  for (const e of mine) {
    byCat[e.cat] = (byCat[e.cat] || 0) + e.amt;
    byDay[e.d] = (byDay[e.d] || 0) + e.amt;
    if (!biggest || e.amt > biggest.amt) biggest = e;
  }

  const span = daysInMonth(monthKey);
  const isCurrent = expenseMonthKey(today) === monthKey;
  const elapsed = isCurrent ? Math.max(1, Number(String(today).slice(8, 10))) : span;
  const daysWithSpend = Object.keys(byDay).length;

  const cats = Object.entries(byCat)
    .map(([key, amt]) => ({ key, amt, share: total ? amt / total : 0 }))
    .sort((a, b) => b.amt - a.amt);

  return {
    total, count: mine.length, byCat, byDay, cats, biggest,
    span, elapsed, daysWithSpend,
    perDay: Math.round(total / elapsed),
    perSpendDay: daysWithSpend ? Math.round(total / daysWithSpend) : 0,
    today: byDay[today] || 0,
    projected: isCurrent ? Math.round((total / elapsed) * span) : total,
    isCurrent,
  };
}

/** One bar per day of the month, zeros included -- a gap in the chart has to
 *  mean "nothing spent", and it cannot if missing days are simply absent. */
function expenseDailySeries(items, monthKey) {
  const byDay = {};
  for (const e of items || []) {
    if (expenseMonthKey(e.d) === monthKey) byDay[e.d] = (byDay[e.d] || 0) + e.amt;
  }
  const span = daysInMonth(monthKey);
  const out = [];
  for (let day = 1; day <= span; day++) {
    const d = `${monthKey}-${String(day).padStart(2, "0")}`;
    out.push({ d, day, amt: byDay[d] || 0 });
  }
  return out;
}

/** Months that actually contain something, newest first, with the current
 *  month always present so a fresh install has somewhere to stand. */
function expenseMonths(items, today) {
  const set = new Set((items || []).map((e) => expenseMonthKey(e.d)));
  set.add(expenseMonthKey(today));
  return [...set].filter(Boolean).sort().reverse();
}

function shiftMonthKey(monthKey, delta) {
  const [y, m] = String(monthKey).split("-").map(Number);
  const m0 = y * 12 + (m - 1) + delta;
  return `${Math.floor(m0 / 12)}-${String((m0 % 12) + 1).padStart(2, "0")}`;
}

/** Spending grouped into day headings, newest first. */
function groupExpensesByDay(items, monthKey) {
  const mine = (items || []).filter((e) => expenseMonthKey(e.d) === monthKey);
  const days = {};
  for (const e of mine) (days[e.d] = days[e.d] || []).push(e);
  return Object.keys(days)
    .sort()
    .reverse()
    .map((d) => ({
      d,
      total: days[d].reduce((s, e) => s + e.amt, 0),
      items: days[d].slice().sort((a, b) => (b.at || 0) - (a.at || 0)),
    }));
}

/** This month against the same stretch of last month. "You are spending more
 *  than last month" is only true if it compares like with like -- the 10th of
 *  October against the whole of September is not a comparison. */
function compareToPreviousMonth(items, monthKey, today) {
  const now = summariseExpenses(items, monthKey, today);
  const prevKey = shiftMonthKey(monthKey, -1);
  const upTo = now.elapsed;
  const prevItems = (items || []).filter((e) => {
    if (expenseMonthKey(e.d) !== prevKey) return false;
    return Number(e.d.slice(8, 10)) <= upTo;
  });
  const prev = prevItems.reduce((s, e) => s + e.amt, 0);
  if (!prev) return null;
  return { prev, now: now.total, delta: now.total - prev, pct: (now.total - prev) / prev, upTo };
}

/** Comma-separated, quoted, with a UTF-8 BOM so a note with a ₹ or an
 *  accent does not arrive as mojibake in Excel. */
function expensesToCSV(items, cats) {
  const label = (key) => (cats.find((c) => c.key === key) || { label: key }).label;
  const esc = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
  const rows = [["date", "category", "amount", "note"].map(esc).join(",")];
  for (const e of [...(items || [])].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))) {
    rows.push([esc(e.d), esc(label(e.cat)), (e.amt / 100).toFixed(2), esc(e.note || "")].join(","));
  }
  return "\ufeff" + rows.join("\n");
}

// ---- named items (v48) -----------------------------------------------------
//
// An entry's `note` has always been free text. v48 makes it the entry's NAME
// and treats the set of names you have used as a library: type "sweets" once
// and it offers itself forever after, carrying the category and the amount
// you usually pay with it.
//
// Deliberately NOT a managed list of items you have to set up first. The
// research on this was unambiguous: every setup step between you and logging
// a purchase is where the habit dies. A typo just makes a new name, which is
// a smaller problem than not recording the spend at all.
//
// The storage shape is unchanged — still `note` on each entry — so this needs
// no migration and an old backup restores into it untouched.

/** Case- and space-insensitive key, so "Sweets", "sweets " and "SWEETS" are
 *  one item. The display form is whichever spelling you used most recently. */
function expenseNameKey(name) {
  return String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
}

/** The library: every name ever used, with what it usually costs.
 *
 *  `cat` and `lastAmt` are what make a suggestion worth tapping — picking
 *  "sweets" should fill in the category and the price you normally pay, not
 *  just the word.
 */
function expenseNameIndex(items) {
  const map = new Map();
  for (const e of items || []) {
    const key = expenseNameKey(e.note);
    if (!key) continue;
    const at = Number.isFinite(e.at) ? e.at : 0;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, {
        key, name: String(e.note).trim(), count: 1, total: e.amt,
        lastAt: at, lastD: e.d, cat: e.cat, lastAmt: e.amt,
      });
      continue;
    }
    prev.count += 1;
    prev.total += e.amt;
    // the most recent entry decides the spelling, the category and the price
    if (at >= prev.lastAt) {
      prev.lastAt = at; prev.lastD = e.d; prev.cat = e.cat;
      prev.lastAmt = e.amt; prev.name = String(e.note).trim();
    }
  }
  return [...map.values()].map((x) => ({ ...x, avg: Math.round(x.total / x.count) }));
}

/** What to offer while they type.
 *
 *  Ranking: things that start with what you typed beat things that merely
 *  contain it, then how often you buy them. An empty query offers your most
 *  frequent names, which is the one-tap case for a daily chai.
 */
function suggestNames(index, query, limit = 6) {
  const q = expenseNameKey(query);
  const scored = [];
  for (const it of index) {
    if (!q) { scored.push({ it, rank: 2 }); continue; }
    const k = it.key;
    if (k === q) continue;                      // already typed exactly
    if (k.startsWith(q)) scored.push({ it, rank: 0 });
    else if (k.includes(q)) scored.push({ it, rank: 1 });
  }
  scored.sort((a, b) => a.rank - b.rank || b.it.count - a.it.count || b.it.lastAt - a.it.lastAt);
  return scored.slice(0, limit).map((s) => s.it);
}

/** Spend per named item over a set of entries, biggest first. Unnamed
 *  entries are grouped under their category rather than silently dropped. */
function summariseByName(items, catLabel) {
  const map = new Map();
  for (const e of items || []) {
    const key = expenseNameKey(e.note) || `~${e.cat}`;
    const label = expenseNameKey(e.note)
      ? String(e.note).trim()
      : `(unnamed ${catLabel ? catLabel(e.cat) : e.cat})`;
    const prev = map.get(key);
    if (prev) { prev.total += e.amt; prev.count += 1; }
    else map.set(key, { key, label, total: e.amt, count: 1, cat: e.cat });
  }
  return [...map.values()]
    .map((x) => ({ ...x, avg: Math.round(x.total / x.count) }))
    .sort((a, b) => b.total - a.total);
}

// ---- the year (v48) --------------------------------------------------------

/** Twelve months, zeros included.
 *
 *  `today` decides how far "so far" goes: dividing a year's spending by 12 in
 *  February is the same mistake as dividing a month's by 31 on the 3rd, and
 *  it is wrong in the same flattering direction.
 */
function summariseYear(items, year, today) {
  const prefix = `${year}-`;
  const mine = (items || []).filter((e) => String(e.d).startsWith(prefix));
  const total = mine.reduce((s, e) => s + e.amt, 0);

  const months = [];
  for (let m = 1; m <= 12; m++) {
    const key = `${year}-${String(m).padStart(2, "0")}`;
    months.push({ key, m, label: MONTH_NAMES[m - 1], amt: 0 });
  }
  const byCat = {};
  for (const e of mine) {
    const m = Number(String(e.d).slice(5, 7));
    if (m >= 1 && m <= 12) months[m - 1].amt += e.amt;
    byCat[e.cat] = (byCat[e.cat] || 0) + e.amt;
  }

  const thisYear = String(today).slice(0, 4) === String(year);
  const elapsed = thisYear ? Math.max(1, Number(String(today).slice(5, 7))) : 12;
  const active = months.filter((x) => x.amt > 0).length;
  const biggest = months.reduce((b, x) => (!b || x.amt > b.amt ? x : b), null);

  const cats = Object.entries(byCat)
    .map(([key, amt]) => ({ key, amt, share: total ? amt / total : 0 }))
    .sort((a, b) => b.amt - a.amt);

  return {
    year, total, count: mine.length, months, cats, biggest,
    elapsed, activeMonths: active, isCurrent: thisYear,
    perMonth: Math.round(total / elapsed),
    projected: thisYear ? Math.round((total / elapsed) * 12) : total,
    items: mine,
  };
}

/** Every year that has something in it, newest first, current year always
 *  present so a fresh install has somewhere to stand. */
function expenseYears(items, today) {
  const set = new Set((items || []).map((e) => String(e.d).slice(0, 4)).filter((y) => /^\d{4}$/.test(y)));
  set.add(String(today).slice(0, 4));
  return [...set].sort().reverse();
}

/** A contiguous month-by-month series from the first entry to today, with no
 *  holes. A line chart that skips empty months draws a slope between
 *  January and April and calls it a trend. */
function expenseAllTimeSeries(items, today) {
  const withDates = (items || []).filter((e) => typeof e.d === "string" && e.d.length >= 7);
  if (!withDates.length) return [];
  const keys = withDates.map((e) => e.d.slice(0, 7)).sort();
  let cursor = keys[0];
  const end = String(today).slice(0, 7);
  const totals = {};
  for (const e of withDates) {
    const k = e.d.slice(0, 7);
    totals[k] = (totals[k] || 0) + e.amt;
  }
  const out = [];
  let guard = 0;
  while (cursor <= end && guard++ < 600) {
    out.push({ key: cursor, amt: totals[cursor] || 0 });
    cursor = shiftMonthKey(cursor, 1);
  }
  return out;
}

function loadExpenses() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_EXPENSES) || "null");
    if (!raw || typeof raw !== "object") throw 0;
    const items = (Array.isArray(raw.items) ? raw.items : [])
      .filter((e) => e && Number.isFinite(e.amt) && e.amt > 0 && typeof e.d === "string")
      .map((e) => ({
        id: e.id || makeId(),
        amt: Math.round(e.amt),
        cat: typeof e.cat === "string" ? e.cat : "other",
        note: typeof e.note === "string" ? e.note.slice(0, 120) : "",
        d: e.d.slice(0, 10),
        at: Number.isFinite(e.at) ? e.at : 0,
        // v54: which recurring rule produced this, if any. Kept even after
        // the rule is deleted, so the history still explains itself.
        ...(e.rule ? { rule: e.rule } : {}),
      }));
    const cats = Array.isArray(raw.cats) && raw.cats.length
      ? raw.cats.filter((c) => c && typeof c.key === "string")
      : EXPENSE_CATS;
    return {
      items,
      cats,
      currency: EXPENSE_CURRENCIES.includes(raw.currency) ? raw.currency : "₹",
      // v94: kept inline (not cleanBudgets) so this function stays self-contained for expenses.test.mjs
      budgets: Object.fromEntries(Object.entries(raw.budgets && typeof raw.budgets === "object" ? raw.budgets : {}).map(([k, v]) => [k, Math.round(Number(v))]).filter(([, v]) => v > 0)),
    };
  } catch {
    return { items: [], cats: EXPENSE_CATS, currency: "₹", budgets: {} };
  }
}

function saveExpenses(state) {
  try { localStorage.setItem(STORAGE_KEY_EXPENSES, JSON.stringify(state)); } catch {}
}

// ---- editable expense categories (v54) ------------------------------------
//
// `cats` has been persisted since v46 but there was no way to change it, so
// the seven starters were effectively hard-coded: "education", "cricket",
// "recharge" had nowhere to go and everything landed in `other`. Same shape
// as the tag editor on purpose -- one pattern for "a list of labelled,
// coloured things the user owns".

const EXPENSE_CAT_COLORS = [
  "#F59E0B", "#60A5FA", "#FB7185", "#C084FC", "#5EEAD4",
  "#34D399", "#F472B6", "#38BDF8", "#FBBF24", "#A78BFA",
  "#7EE787", "#9AA4B2",
];
const EXPENSE_GLYPHS = ["◍", "▸", "▤", "◆", "✚", "★", "·", "▲", "●", "◈", "✦", "▣"];
const MAX_EXPENSE_CATS = 16;

/** Stable key from a label. Collisions get a numeric suffix rather than
 *  silently merging two categories into one. */
function expenseCatKey(label, taken = []) {
  const base = String(label || "").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 14) || "cat";
  let key = base, n = 2;
  while (taken.includes(key)) key = `${base}${n++}`;
  return key;
}

function addExpenseCat(cats, label) {
  const l = String(label || "").trim().slice(0, 16);
  if (!l || cats.length >= MAX_EXPENSE_CATS) return cats;
  const key = expenseCatKey(l, cats.map((c) => c.key));
  const used = new Set(cats.map((c) => c.color));
  const color = EXPENSE_CAT_COLORS.find((c) => !used.has(c)) || EXPENSE_CAT_COLORS[cats.length % EXPENSE_CAT_COLORS.length];
  return [...cats, { key, label: l, color, glyph: EXPENSE_GLYPHS[cats.length % EXPENSE_GLYPHS.length] }];
}

function renameExpenseCat(cats, key, label) {
  const l = String(label || "").trim().slice(0, 16);
  if (!l) return cats;
  return cats.map((c) => (c.key === key ? { ...c, label: l } : c));
}

function recolourExpenseCat(cats, key, color) {
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) return cats;
  return cats.map((c) => (c.key === key ? { ...c, color } : c));
}

/** Removing a category must not orphan the spending filed under it, or that
 *  money silently vanishes from every total. Entries are MOVED, never
 *  deleted -- a category is a label, not a container. */
function removeExpenseCat(state, key, moveTo) {
  if (state.cats.length <= 1) return state;
  const target = state.cats.find((c) => c.key === moveTo && c.key !== key)
    || state.cats.find((c) => c.key !== key);
  return {
    ...state,
    cats: state.cats.filter((c) => c.key !== key),
    items: state.items.map((e) => (e.cat === key ? { ...e, cat: target.key } : e)),
  };
}

// ---- recurring entries (v54) ----------------------------------------------
//
// "every 1st of the month add 4000 as education" -- his words. There is no
// server to run a cron on, and a PWA is not running when it is closed, so a
// rule cannot fire on time. It fires on the next OPEN, and it back-dates the
// entry to the day it was due, because the rent left on the 1st whether or
// not the app was looking.
//
// Two failure modes this is built to avoid:
//   * double-firing. The rule records the last date it fired; nothing on or
//     before that ever fires again, however many times the app re-opens or
//     React re-runs an effect.
//   * a brand-new rule back-filling a year of history it was never there
//     for. Nothing before `createdOn` ever fires.

const STORAGE_KEY_RECURRING = "tasksh.recurring.v1";
const RECUR_MAX_CATCHUP = 24;     // occurrences one open may add
const RECUR_MAX_SCAN = 400;       // days to look back, so a stale rule is bounded

function isoAddDays(iso, n) {
  const [y, m, d] = String(iso).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + n * 86400000).toISOString().slice(0, 10);
}
function isoDayOfWeek(iso) {
  const [y, m, d] = String(iso).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
function isoDaysInMonth(iso) {
  const [y, m] = String(iso).split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Does this rule fire on this date?
 *
 *  Monthly rules clamp: "the 31st" in February is the 28th (or 29th). The
 *  alternative -- skipping February entirely -- means a monthly bill is paid
 *  eleven times a year, which is worse and much harder to notice. */
function recurFiresOn(rule, iso) {
  if (!rule || rule.active === false) return false;
  if (rule.every === "day") return true;
  if (rule.every === "week") return isoDayOfWeek(iso) === Number(rule.day);
  if (rule.every === "month") {
    const dom = Number(String(iso).slice(8, 10));
    return dom === Math.min(Math.max(1, Number(rule.day) || 1), isoDaysInMonth(iso));
  }
  return false;
}

/** Every date this rule owes, oldest first. Pure: the caller decides what to
 *  do with them, which is what makes this testable without a clock. */
function recurDueDates(rule, todayIso) {
  if (!rule || rule.active === false) return [];
  const floor = [rule.lastRun ? isoAddDays(rule.lastRun, 1) : null, rule.createdOn, isoAddDays(todayIso, -RECUR_MAX_SCAN)]
    .filter(Boolean)
    .sort()
    .pop();
  const out = [];
  for (let d = floor; d <= todayIso; d = isoAddDays(d, 1)) {
    if (recurFiresOn(rule, d)) out.push(d);
    if (out.length >= RECUR_MAX_CATCHUP) break;
  }
  return out;
}

/** One due date -> one expense entry. Stamped with the rule id so the row
 *  can say where it came from and a deleted rule's history stays readable. */
function recurToExpense(rule, iso) {
  return {
    id: makeId(),
    amt: Math.round(rule.amount),
    cat: rule.cat,
    note: rule.name || "",
    d: iso,
    at: 0,
    rule: rule.id,
  };
}

/** Fire everything owed. Returns the new rule list AND the new entries, so
 *  the caller writes each store exactly once. */
function runRecurring(rules, todayIso) {
  const added = [];
  const next = (rules || []).map((r) => {
    const due = recurDueDates(r, todayIso);
    if (!due.length) return r;
    for (const iso of due) added.push(recurToExpense(r, iso));
    return { ...r, lastRun: due[due.length - 1] };
  });
  return { rules: next, added };
}

function loadRecurring() {
  const raw = loadStored(STORAGE_KEY_RECURRING, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r) => r && Number.isFinite(Number(r.amount)) && Number(r.amount) > 0)
    .map((r) => ({
      id: r.id || makeId(),
      kind: "expense",
      every: ["day", "week", "month"].includes(r.every) ? r.every : "month",
      day: Number(r.day) || 1,
      amount: Math.round(Number(r.amount)),
      cat: typeof r.cat === "string" ? r.cat : "other",
      name: typeof r.name === "string" ? r.name.slice(0, 40) : "",
      active: r.active !== false,
      createdOn: typeof r.createdOn === "string" ? r.createdOn : getISTDateString(0),
      lastRun: typeof r.lastRun === "string" ? r.lastRun : null,
    }))
    .slice(0, 40);
}

/** Human sentence for a rule, used in the list and in the AI diff.
 *
 *  `rule.amount` is in MINOR units (paise), like every other amount in this
 *  tool -- see parseAmount. Interpolating it raw printed "\u20b9400000" for a
 *  \u20b94000 rule, which is the kind of mistake a money tracker only has to
 *  make once. */
function recurLabel(rule, cats = [], currency = "₹") {
  const cat = cats.find((c) => c.key === rule.cat);
  const when = rule.every === "day" ? "every day"
    : rule.every === "week" ? `every ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][Number(rule.day) || 0]}`
    : `every ${ordinal(Number(rule.day) || 1)} of the month`;
  return `${formatMoney(rule.amount, currency)} ${cat ? cat.label : rule.cat}${rule.name ? ` · ${rule.name}` : ""} — ${when}`;
}

/** The model talks in rupees, the store keeps paise.
 *
 *  "add 4000 as education" means \u20b94000, and storing 4000 would file
 *  \u20b940. One conversion, in one place, so the two never meet unconverted. */
const AI_MAJOR_TO_MINOR = 100;
function aiAmountToMinor(n) {
  return Math.round(Number(n) * AI_MAJOR_TO_MINOR);
}

function ordinal(n) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** One shared money store (v54).
 *
 *  Expenses used to live in `useState` inside ExpensesTool, which was fine
 *  while the tool was the only thing that touched them. Three things need
 *  them now: the tool, the recurring runner that fires on app open, and the
 *  companion, which could not see a single rupee. Prop-drilling through
 *  ToolsView for all three would be worse than a twelve-line store.
 *
 *  Rules persist to their own key rather than inside the expenses blob, so a
 *  backup keeps one key per concern.
 */
const expenseStore = (() => {
  let state = null;
  const subs = new Set();
  const read = () => ({ ...loadExpenses(), rules: loadRecurring() });
  const get = () => (state || (state = read()));
  const set = (next) => {
    const v = typeof next === "function" ? next(get()) : next;
    state = v;
    saveExpenses({ items: v.items, cats: v.cats, currency: v.currency, budgets: v.budgets || {} });
    try { localStorage.setItem(STORAGE_KEY_RECURRING, JSON.stringify(v.rules || [])); } catch {}
    subs.forEach((f) => f(v));
  };
  return {
    get, set,
    reload() { state = null; subs.forEach((f) => f(get())); },
    sub(f) { subs.add(f); return () => subs.delete(f); },
  };
})();

function useExpenseStore() {
  const [, bump] = useState(0);
  useEffect(() => expenseStore.sub(() => bump((n) => n + 1)), []);
  return [expenseStore.get(), expenseStore.set];
}

/** Vertical bars, one per day. Not a library: the whole app is one file with
 *  no chart dependency, and a month of bars is forty lines of SVG. */
function DayBars({ series, currency, max, onPick, picked, today }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const peak = Math.max(1, max || Math.max(...series.map((s) => s.amt), 1));

  return (
    <div className="xp-bars" role="img" aria-label={`daily spending, peak ${formatMoney(peak, currency)}`}>
      {series.map((s) => {
        const frac = s.amt / peak;
        const isToday = s.d === today;
        return (
          <button
            key={s.d}
            className={`xp-bar ${picked === s.d ? "on" : ""} ${isToday ? "today" : ""} ${s.amt ? "" : "empty"}`}
            style={{ "--h": `${mounted ? Math.max(s.amt ? 3 : 1, frac * 100) : 0}%` }}
            onClick={() => onPick && onPick(picked === s.d ? null : s.d)}
            aria-label={`${s.d}: ${formatMoney(s.amt, currency)}`}
            title={`${s.d} · ${formatMoney(s.amt, currency)}`}
          >
            <span />
          </button>
        );
      })}
    </div>
  );
}

/** Amount first, then category: the order the money arrives in your head.
 *  The keypad is here rather than relying on the phone keyboard because a
 *  numeric keyboard still costs a layout shift and half the screen, and this
 *  one can carry +, − and a decimal point that actually behave. */
function ExpenseComposer({ cats, currency, onAdd, defaultCat, nameIndex = [] }) {
  const [text, setText] = useState("");
  const [cat, setCat] = useState(defaultCat || cats[0].key);
  const [note, setNote] = useState("");
  const [flash, triggerFlash] = useFlash();
  const parsed = parseAmount(text);

  // Suggestions are the point of naming an entry: tapping one fills the
  // name, the category AND the price you normally pay, so a repeat purchase
  // is one tap rather than three fields.
  const hints = useMemo(() => suggestNames(nameIndex, note, 5), [nameIndex, note]);
  const useHint = (h) => {
    setNote(h.name);
    setCat(h.cat);
    if (!text) setText(String(h.lastAmt / 100).replace(/\.00$/, ""));
    sound.toggle();
  };

  const key = (k) => {
    sound.tick();
    if (k === "del") { setText((t) => t.slice(0, -1)); return; }
    if (k === "." && /\.\d*$/.test(text)) return;          // one point per term
    if ((k === "+" || k === "-") && /[+-]$/.test(text)) {
      setText((t) => t.slice(0, -1) + k);                  // swap the operator
      return;
    }
    if ((k === "+" || k === "-") && !text) return;
    setText((t) => (t + k).slice(0, 18));
  };

  const commit = () => {
    if (!parsed) { triggerFlash(); sound.error(); return; }
    onAdd({ amt: parsed, cat, note: note.trim().slice(0, 120) });
    setText("");
    setNote("");
    sound.cash();
  };

  return (
    <div className={`xp-composer ${flash ? "shake" : ""}`}>
      <div className="xp-amount-row">
        <span className="xp-cur">{currency}</span>
        <span className={`xp-amount ${text ? "" : "ghost"}`}>{text || "0"}</span>
        {parsed !== null && /[+-]/.test(text) && (
          <span className="xp-amount-sum">= {formatMoney(parsed, currency)}</span>
        )}
      </div>

      <div className="xp-cats">
        {cats.map((c) => (
          <button
            key={c.key}
            className={`xp-cat ${cat === c.key ? "on" : ""}`}
            style={{ "--cc": c.color }}
            onClick={() => { setCat(c.key); sound.toggle(); }}
          >
            <span className="xp-cat-glyph">{c.glyph}</span>
            {c.label}
          </button>
        ))}
      </div>

      <input
        className="xp-note"
        placeholder="what was it? e.g. sweets"
        value={note}
        maxLength={120}
        onChange={(e) => setNote(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && commit()}
      />
      {hints.length > 0 && (
        <div className="xp-hints">
          {hints.map((h) => (
            <button key={h.key} className="xp-hint" onClick={() => useHint(h)}>
              <span className="xp-hint-name">{h.name}</span>
              <span className="xp-hint-amt">{formatMoney(h.lastAmt, currency, { compact: true })}</span>
            </button>
          ))}
        </div>
      )}

      {/* Four columns, operators down the right-hand edge where a thumb
          already is. DOM order IS the layout -- a grid that relies on
          auto-flow for a keypad reflows the moment a key is added. */}
      <div className="xp-pad">
        {["1", "2", "3", "del",
          "4", "5", "6", "+",
          "7", "8", "9", "-",
          ".", "0"].map((k) => (
          <button
            key={k}
            className={`xp-key ${k === "+" || k === "-" ? "op" : ""} ${k === "del" ? "op" : ""}`}
            onClick={() => key(k)}
            aria-label={k === "del" ? "Delete" : k === "-" ? "Minus" : k === "+" ? "Plus" : k}
          >
            {k === "del" ? "⌫" : k === "-" ? "−" : k}
          </button>
        ))}
        <button className="xp-key add" disabled={parsed === null} onClick={commit}>add</button>
      </div>
    </div>
  );
}

function ExpenseRow({ item, cat, currency, onDelete, onRepeat }) {
  const swipe = useSwipeMark({ onLeft: () => onDelete(item.id), threshold: 72 });
  return (
    <div className="swipe-rail">
      <div className={`swipe-hint left ${swipe.dx < 0 ? "show" : ""} ${swipe.armed === "left" ? "armed" : ""}`}>
        <span>✗ delete</span>
      </div>
      <div
        className="xp-row"
        style={{
          transform: swipe.dx ? `translateX(${Math.min(0, swipe.dx)}px)` : undefined,
          transition: swipe.dragging ? "none" : "transform 200ms cubic-bezier(.65,0,.35,1)",
        }}
        {...swipe.handlers}
      >
        <span className="xp-row-dot" style={{ background: cat.color }} />
        <span className="xp-row-main">
          <span className="xp-row-cat">{item.note || cat.label}</span>
          {item.note && <span className="xp-row-sub">{cat.label}</span>}
        </span>
        <span className="xp-row-amt">{formatMoney(item.amt, currency)}</span>
        <button className="xp-repeat" onClick={() => onRepeat(item)} aria-label="Log this again" title="log again">
          ↻
        </button>
      </div>
    </div>
  );
}

/** Spend per named item. The point of naming an entry is being able to ask
 *  "how much do I actually spend on sweets", and that question needs a
 *  table, not a pie. */
function ExpenseNameTable({ rows, currency, catOf, limit = 10 }) {
  const [all, setAll] = useState(false);
  if (!rows.length) {
    return <div className="xp-empty-small">nothing named yet — give an entry a name and it shows up here</div>;
  }
  const peak = rows[0].total;
  const shown = all ? rows : rows.slice(0, limit);
  return (
    <>
      <div className="xp-names">
        {shown.map((r) => (
          <div key={r.key} className="xp-name-row">
            <span className="xp-name-bar" style={{ width: `${Math.max(2, (r.total / peak) * 100)}%`, background: catOf(r.cat).color }} />
            <span className="xp-name-label">{r.label}</span>
            <span className="xp-name-n">×{r.count}</span>
            <span className="xp-name-total">{formatMoney(r.total, currency, { compact: true })}</span>
          </div>
        ))}
      </div>
      {rows.length > limit && (
        <button className="xp-more" onClick={() => { setAll(!all); sound.click(); }}>
          {all ? "show less" : `+${rows.length - limit} more`}
        </button>
      )}
    </>
  );
}

/** Every month you have ever logged, as one line. Contiguous by
 *  construction: a line that skips empty months draws a slope between
 *  January and April and calls it a trend. */
function ExpenseLine({ series, currency, height = 76 }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(t);
  }, []);
  if (series.length < 2) {
    return <div className="xp-empty-small">one month of history so far — the line needs two</div>;
  }
  const W = 300, H = height, pad = 4;
  const peak = Math.max(1, ...series.map((s) => s.amt));
  const x = (i) => pad + (i / (series.length - 1)) * (W - pad * 2);
  const y = (v) => H - pad - (v / peak) * (H - pad * 2);
  const d = series.map((s, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(s.amt).toFixed(1)}`).join(" ");
  const area = `${d} L${x(series.length - 1).toFixed(1)},${H - pad} L${x(0).toFixed(1)},${H - pad} Z`;
  const last = series[series.length - 1];
  return (
    <div className="xp-line-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" className="xp-line">
        <path d={area} className="xp-line-area" style={{ opacity: mounted ? 1 : 0 }} />
        <path d={d} className="xp-line-path" style={{ opacity: mounted ? 1 : 0 }} />
        <circle cx={x(series.length - 1)} cy={y(last.amt)} r="3" className="xp-line-dot" />
      </svg>
      <div className="xp-line-ends">
        <span>{series[0].key}</span>
        <span>peak {formatMoney(peak, currency, { compact: true })}</span>
        <span>{last.key}</span>
      </div>
    </div>
  );
}

/** Twelve bars, one per month. Tap one to open that month. */
function ExpenseYearBars({ months, currency, onPick, current }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const peak = Math.max(1, ...months.map((m) => m.amt));
  return (
    <div className="xp-year-bars">
      {months.map((m) => (
        <button
          key={m.key}
          className={`xp-year-bar ${m.amt ? "" : "empty"} ${m.key === current ? "on" : ""}`}
          onClick={() => onPick(m)}
          aria-label={`${m.label}: ${formatMoney(m.amt, currency)}`}
          title={`${m.label} · ${formatMoney(m.amt, currency)}`}
        >
          <span className="xp-year-col">
            <span style={{ height: `${mounted ? Math.max(m.amt ? 3 : 1, (m.amt / peak) * 100) : 0}%` }} />
          </span>
          <span className="xp-year-m">{m.label[0]}</span>
        </button>
      ))}
    </div>
  );
}

/** Recurring rules + the category editor (v54).
 *
 *  Both live behind one tab because they are the two things you set up once
 *  and then forget -- unlike `add`, which is a ten-second daily action and
 *  must not grow a settings panel.
 */
function ExpenseRules({ state, setState, today, showCats, setShowCats, catDraft, setCatDraft, catArmed, setCatArmed }) {
  const [amount, setAmount] = useState("");
  const [cat, setCat] = useState(state.cats[0]?.key || "other");
  const [name, setName] = useState("");
  const [every, setEvery] = useState("month");
  const [day, setDay] = useState(1);
  const [flash, triggerFlash] = useFlash();

  const catOf = (k) => state.cats.find((c) => c.key === k) || { key: k, label: k, color: "#9AA4B2", glyph: "·" };
  const rules = state.rules || [];

  const addRule = () => {
    const amt = parseAmount(amount);
    if (!amt || amt <= 0) { triggerFlash(); sound.error(); return; }
    setState((m) => ({ ...m, rules: [...(m.rules || []), {
      id: makeId(), kind: "expense", every, day: Number(day) || 1,
      amount: Math.round(amt), cat, name: name.trim().slice(0, 40),
      active: true, createdOn: today, lastRun: null,
    }] }));
    setAmount(""); setName("");
    sound.success();
  };

  const toggle = (id) => {
    setState((m) => ({ ...m, rules: m.rules.map((r) => (r.id === id ? { ...r, active: !r.active } : r)) }));
    sound.toggle();
  };
  const drop = (id) => {
    setState((m) => ({ ...m, rules: m.rules.filter((r) => r.id !== id) }));
    sound.delete();
  };

  const addCat = () => {
    const l = catDraft.trim();
    if (!l) { sound.error(); return; }
    setState((m) => ({ ...m, cats: addExpenseCat(m.cats, l) }));
    setCatDraft(""); sound.success();
  };

  return (
    <>
      <div className="xp-section">
        <span>AUTOMATIC</span>
        <span className="xp-section-note">added on the day it is due</span>
      </div>

      <div className={`xp-rule-form ${flash ? "shake" : ""}`}>
        <div className="xp-rule-row">
          <input className="xp-rule-amt" inputMode="decimal" placeholder="4000"
                 value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" />
          <input className="xp-rule-name" placeholder="what for…" maxLength={40}
                 value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" />
        </div>
        <div className="duration-chips xp-rule-cats">
          {state.cats.map((c) => (
            <button key={c.key} className={cat === c.key ? "active" : ""} style={{ "--ac": c.color }}
                    onClick={() => { setCat(c.key); sound.click(); }}>{c.glyph} {c.label}</button>
          ))}
        </div>
        <div className="duration-chips">
          {[["month", "monthly"], ["week", "weekly"], ["day", "daily"]].map(([k, l]) => (
            <button key={k} className={every === k ? "active" : ""}
                    onClick={() => { setEvery(k); setDay(k === "week" ? 1 : 1); sound.click(); }}>{l}</button>
          ))}
        </div>
        {every !== "day" && (
          <div className="duration-chips xp-rule-days">
            {every === "week"
              ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => (
                  <button key={d} className={Number(day) === i ? "active" : ""}
                          onClick={() => { setDay(i); sound.click(); }}>{d}</button>
                ))
              : [1, 5, 10, 15, 20, 25, 28, 31].map((d) => (
                  <button key={d} className={Number(day) === d ? "active" : ""}
                          onClick={() => { setDay(d); sound.click(); }}>{ordinal(d)}</button>
                ))}
          </div>
        )}
        <div className="xp-rule-preview">
          {recurLabel({ amount: parseAmount(amount) || 0, cat, name, every, day }, state.cats, state.currency)}
        </div>
        <button className="note-btn save xp-rule-add" onClick={addRule}>add rule</button>
      </div>

      {rules.length === 0 ? (
        <div className="empty-state">
          <div className="glyph">{"{ }"}</div>
          <div className="msg">no automatic entries yet</div>
        </div>
      ) : (
        <div className="xp-rule-list">
          {rules.map((r) => (
            <div key={r.id} className={`xp-rule-card ${r.active ? "" : "off"}`} style={{ "--cc": catOf(r.cat).color }}>
              <button className="xp-rule-main" onClick={() => toggle(r.id)}>
                <span className="xp-rule-label">{recurLabel(r, state.cats, state.currency)}</span>
                <span className="xp-rule-meta">
                  {r.active ? "on" : "paused"}
                  {r.lastRun ? ` · last ${r.lastRun}` : " · not fired yet"}
                </span>
              </button>
              <button className="del-btn" onClick={() => drop(r.id)} aria-label="Delete rule">
                <svg viewBox="0 0 24 24" width="13" height="13">
                  <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="xp-section">
        <span>CATEGORIES</span>
        <button className="note-btn" onClick={() => { setShowCats(!showCats); sound.click(); }}>
          {showCats ? "done" : "edit"}
        </button>
      </div>

      {!showCats ? (
        <div className="duration-chips xp-cat-preview">
          {state.cats.map((c) => (
            <span key={c.key} className="xp-cat-chip" style={{ "--cc": c.color }}>{c.glyph} {c.label}</span>
          ))}
        </div>
      ) : (
        <div className="xp-cat-edit">
          {state.cats.map((c) => {
            const used = state.items.filter((e) => e.cat === c.key).length;
            return (
              <div className="tag-row" key={c.key}>
                <button className="tag-dot swatch" style={{ background: c.color }} aria-label={`Recolour ${c.label}`}
                        onClick={() => {
                          const i = EXPENSE_CAT_COLORS.indexOf(c.color);
                          setState((m) => ({ ...m, cats: recolourExpenseCat(m.cats, c.key, EXPENSE_CAT_COLORS[(i + 1) % EXPENSE_CAT_COLORS.length]) }));
                          sound.click();
                        }} />
                <input className="tag-input" value={c.label} maxLength={16}
                       onChange={(e) => setState((m) => ({ ...m, cats: renameExpenseCat(m.cats, c.key, e.target.value) }))} />
                <span className="tag-use">{used}</span>
                {catArmed === c.key ? (
                  <button className="tag-del armed" onClick={() => {
                    setState((m) => removeExpenseCat(m, c.key));
                    setCatArmed(null); sound.delete();
                  }}>sure?</button>
                ) : (
                  <button className="tag-del" disabled={state.cats.length <= 1}
                          onClick={() => { setCatArmed(c.key); sound.click(); }}>×</button>
                )}
              </div>
            );
          })}
          <div className="tag-row">
            <input className="tag-input" placeholder="new category…" maxLength={16}
                   value={catDraft} onChange={(e) => setCatDraft(e.target.value)}
                   onKeyDown={(e) => e.key === "Enter" && addCat()} />
            <button className="tag-add" disabled={state.cats.length >= MAX_EXPENSE_CATS} onClick={addCat}>add</button>
          </div>
          <div className="xp-cat-note">
            deleting a category moves its spending to another one — the money is never thrown away.
          </div>
        </div>
      )}
    </>
  );
}

// v94: monthly budgets. Limits live in state.budgets (minor units); maths is src/lib/budget.mjs.
function BudgetPanel({ sum, state, setState, catOf }) {
  const [open, setOpen] = useState(false);
  const budgets = state.budgets || {};
  const rows = budgetStatus(sum, budgets);
  const setLimit = (key, text) => {
    const n = parseAmount(text);
    const next = { ...budgets };
    if (n && n > 0) next[key] = n; else delete next[key];
    setState({ ...state, budgets: next });
  };
  const keys = [ALL_KEY, ...state.cats.map((c) => c.key)];
  const label = (k) => (k === ALL_KEY ? "everything" : catOf(k).label);
  return (
    <div className="bud">
      <div className="xp-section">
        <span>BUDGETS</span>
        <button type="button" className="rem-btn" onClick={() => setOpen((o) => !o)}>{open ? "done" : rows.length ? "edit" : "set"}</button>
      </div>
      {rows.map((r) => (
        <div key={r.key} className={`bud-row ${r.state}`}>
          <div className="bud-top"><span>{label(r.key)}</span>
            <span>{formatMoney(r.spent, state.currency, { compact: true })} / {formatMoney(r.limit, state.currency, { compact: true })}</span></div>
          <div className="bud-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.min(100, Math.round(r.pct * 100))} aria-label={`${label(r.key)} budget`}>
            <i style={{ width: `${Math.min(100, r.pct * 100)}%` }} />
          </div>
          <div className="bud-note">{r.state === "over" ? `over by ${formatMoney(-r.left, state.currency)}` : r.state === "pace" ? `on pace for ${formatMoney(r.projected, state.currency, { compact: true })}, over the limit` : `${formatMoney(r.left, state.currency)} left`}</div>
        </div>
      ))}
      {open && (
        <div className="bud-edit">
          {keys.map((k) => (
            <label key={k} className="bud-field"><span>{label(k)}</span>
              <input inputMode="decimal" placeholder="no limit" defaultValue={budgets[k] ? String(budgets[k] / 100) : ""}
                onBlur={(e) => setLimit(k, e.target.value)} aria-label={`${label(k)} monthly limit`} /></label>
          ))}
        </div>
      )}
    </div>
  );
}

function ExpensesTool() {
  // v54: one shared store, because the recurring runner and the companion
  // write here too. Writing is still "set the whole object", same as the
  // useState it replaced.
  const [state, setState] = useExpenseStore();
  const [month, setMonth] = useState(() => expenseMonthKey(getISTDateString(0)));
  const [view, setView] = useState("add");
  const [pickedDay, setPickedDay] = useState(null);
  const [armed, setArmed] = useState(null);
  const [showCats, setShowCats] = useState(false);
  const [catDraft, setCatDraft] = useState("");
  const [catArmed, setCatArmed] = useState(null);
  const today = getISTDateString(0);

  const catOf = useCallback(
    (key) => state.cats.find((c) => c.key === key) || { key, label: key, color: "#9AA4B2", glyph: "·" },
    [state.cats]
  );

  const sum = useMemo(() => summariseExpenses(state.items, month, today), [state.items, month, today]);
  const nameIndex = useMemo(() => expenseNameIndex(state.items), [state.items]);
  const [year, setYear] = useState(() => String(getISTDateString(0)).slice(0, 4));
  const yearSum = useMemo(() => summariseYear(state.items, year, today), [state.items, year, today]);
  const allTime = useMemo(() => expenseAllTimeSeries(state.items, today), [state.items, today]);
  const years = useMemo(() => expenseYears(state.items, today), [state.items, today]);
  const monthNames = useMemo(
    () => summariseByName(state.items.filter((e) => expenseMonthKey(e.d) === month), (c) => catOf(c).label),
    [state.items, month, catOf]
  );
  const yearNames = useMemo(
    () => summariseByName(yearSum.items, (c) => catOf(c).label),
    [yearSum.items, catOf]
  );
  const series = useMemo(() => expenseDailySeries(state.items, month), [state.items, month]);
  const days = useMemo(() => groupExpensesByDay(state.items, month), [state.items, month]);
  const vsPrev = useMemo(() => compareToPreviousMonth(state.items, month, today), [state.items, month, today]);

  const add = ({ amt, cat, note }) => {
    setState((s) => ({
      ...s,
      items: [...s.items, { id: makeId(), amt, cat, note, d: today, at: Date.now() }],
    }));
    setMonth(expenseMonthKey(today));
  };

  const repeat = (item) => {
    setState((s) => ({
      ...s,
      items: [...s.items, { id: makeId(), amt: item.amt, cat: item.cat, note: item.note, d: today, at: Date.now() }],
    }));
    setMonth(expenseMonthKey(today));
    sound.success();
  };

  const del = (id) => {
    setState((s) => ({ ...s, items: s.items.filter((e) => e.id !== id) }));
    sound.delete();
  };

  const exportCSV = () => {
    try {
      const blob = new Blob([expensesToCSV(state.items, state.cats)], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `expenses-${month}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      sound.success();
    } catch { sound.error(); }
  };

  const lastFew = useMemo(
    () => [...state.items].sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 4),
    [state.items]
  );

  const dayDetail = pickedDay ? (state.items || []).filter((e) => e.d === pickedDay) : null;

  return (
    <div className="xp">
      <div className="xp-month">
        <button onClick={() => { setMonth(shiftMonthKey(month, -1)); setPickedDay(null); sound.click(); }} aria-label="Previous month">‹</button>
        <div className="xp-month-mid">
          <span className="xp-month-label">{expenseMonthLabel(month)}</span>
          <span className="xp-month-total">{formatMoney(sum.total, state.currency)}</span>
        </div>
        <button
          disabled={month >= expenseMonthKey(today)}
          onClick={() => { setMonth(shiftMonthKey(month, 1)); setPickedDay(null); sound.click(); }}
          aria-label="Next month"
        >›</button>
      </div>

      <div className="xp-tabs">
        {[["add", "add"], ["report", "month"], ["year", "year"], ["list", "history"], ["rules", "auto"]].map(([k, l]) => (
          <button key={k} className={view === k ? "on" : ""} onClick={() => { setView(k); sound.whoosh(); }}>{l}</button>
        ))}
      </div>

      {view === "rules" && (
        <ExpenseRules
          state={state}
          setState={setState}
          today={today}
          showCats={showCats} setShowCats={setShowCats}
          catDraft={catDraft} setCatDraft={setCatDraft}
          catArmed={catArmed} setCatArmed={setCatArmed}
        />
      )}

      {view === "add" && (
        <>
          <ExpenseComposer
            cats={state.cats}
            currency={state.currency}
            onAdd={add}
            defaultCat={lastFew[0] ? lastFew[0].cat : undefined}
            nameIndex={nameIndex}
          />
          {lastFew.length > 0 && (
            <>
              <div className="xp-section"><span>AGAIN</span><span className="xp-section-note">one tap to log a repeat</span></div>
              <div className="xp-again">
                {lastFew.map((e) => (
                  <button key={e.id} className="xp-again-btn" style={{ "--cc": catOf(e.cat).color }} onClick={() => repeat(e)}>
                    <span className="xp-again-amt">{formatMoney(e.amt, state.currency)}</span>
                    <span className="xp-again-cat">{e.note || catOf(e.cat).label}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="xp-quickstats">
            <div><span className="xp-qs-n">{formatMoney(sum.today, state.currency, { compact: true })}</span><span className="xp-qs-l">today</span></div>
            <div><span className="xp-qs-n">{formatMoney(sum.perDay, state.currency, { compact: true })}</span><span className="xp-qs-l">a day</span></div>
            <div><span className="xp-qs-n">{sum.count}</span><span className="xp-qs-l">entries</span></div>
          </div>
        </>
      )}

      {view === "report" && (
        <>
          {sum.count === 0 ? (
            <div className="empty-state">
              <div className="glyph">{"{ }"}</div>
              <div className="msg">nothing logged in {expenseMonthLabel(month)}</div>
            </div>
          ) : (
            <>
              <div className="xp-section">
                <span>BY DAY</span>
                <span className="xp-section-note">
                  {sum.isCurrent ? `${sum.elapsed} of ${sum.span} days` : `${sum.span} days`}
                </span>
              </div>
              <DayBars
                series={series}
                currency={state.currency}
                today={today}
                picked={pickedDay}
                onPick={(d) => { setPickedDay(d); sound.click(); }}
              />
              {pickedDay && (
                <div className="xp-day-pop">
                  <div className="xp-day-head">
                    <span>{pickedDay}</span>
                    <span className="xp-day-total">{formatMoney(sum.byDay[pickedDay] || 0, state.currency)}</span>
                    <button className="axis-pop-close" onClick={() => setPickedDay(null)} aria-label="Close">×</button>
                  </div>
                  {dayDetail.length === 0 ? (
                    <div className="xp-day-empty">nothing spent</div>
                  ) : dayDetail.map((e) => (
                    <div key={e.id} className="xp-day-row">
                      <span className="xp-row-dot" style={{ background: catOf(e.cat).color }} />
                      <span className="xp-day-label">{e.note || catOf(e.cat).label}</span>
                      <span>{formatMoney(e.amt, state.currency)}</span>
                    </div>
                  ))}
                </div>
              )}

              <BudgetPanel sum={sum} state={state} setState={setState} catOf={catOf} />

              <div className="xp-section"><span>WHERE IT WENT</span></div>
              <div className="xp-donut-card">
                <DonutChart
                  size={126}
                  stroke={17}
                  segments={sum.cats.map((c) => ({ key: c.key, value: c.amt, color: catOf(c.key).color }))}
                  centerLabel={formatMoney(sum.total, state.currency, { compact: true })}
                  centerSublabel={expenseMonthLabel(month).split(" ")[0]}
                />
                <div className="xp-legend">
                  {sum.cats.map((c) => (
                    <div key={c.key} className="xp-legend-row">
                      <span className="xp-row-dot" style={{ background: catOf(c.key).color }} />
                      <span className="xp-legend-label">{catOf(c.key).label}</span>
                      <span className="xp-legend-pct">{Math.round(c.share * 100)}%</span>
                      <span className="xp-legend-amt">{formatMoney(c.amt, state.currency, { compact: true })}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="xp-section">
                <span>WHAT YOU BOUGHT</span>
                <span className="xp-section-note">{monthNames.length} named</span>
              </div>
              <ExpenseNameTable rows={monthNames} currency={state.currency} catOf={catOf} />

              <div className="xp-section"><span>THE NUMBERS</span></div>
              <div className="xp-rows">
                {[
                  ["spent", formatMoney(sum.total, state.currency)],
                  [sum.isCurrent ? "a day so far" : "a day", formatMoney(sum.perDay, state.currency)],
                  ["a day you spent", formatMoney(sum.perSpendDay, state.currency)],
                  ["days with spending", `${sum.daysWithSpend} of ${sum.elapsed}`],
                  ["biggest single", sum.biggest ? `${formatMoney(sum.biggest.amt, state.currency)} · ${sum.biggest.note || catOf(sum.biggest.cat).label}` : "—"],
                  ...(sum.isCurrent ? [["on track for", formatMoney(sum.projected, state.currency)]] : []),
                ].map(([k, v]) => (
                  <div key={k} className="xp-rowline"><span>{k}</span><span className="xp-rowline-v">{v}</span></div>
                ))}
              </div>

              {vsPrev && (
                <div className={`xp-compare ${vsPrev.delta > 0 ? "up" : "down"}`}>
                  {vsPrev.delta > 0 ? "▲" : "▼"} {formatMoney(Math.abs(vsPrev.delta), state.currency)}
                  {" "}({Math.abs(Math.round(vsPrev.pct * 100))}%) {vsPrev.delta > 0 ? "more" : "less"} than the
                  {" "}first {vsPrev.upTo} days of {expenseMonthLabel(shiftMonthKey(month, -1)).split(" ")[0]}
                </div>
              )}
            </>
          )}
        </>
      )}

      {view === "year" && (
        <>
          <div className="xp-years">
            {years.map((y) => (
              <button key={y} className={year === y ? "on" : ""}
                      onClick={() => { setYear(y); sound.click(); }}>{y}</button>
            ))}
          </div>

          {yearSum.count === 0 ? (
            <div className="empty-state">
              <div className="glyph">{"{ }"}</div>
              <div className="msg">nothing logged in {year}</div>
            </div>
          ) : (
            <>
              <div className="xp-year-head">
                <span className="xp-year-total">{formatMoney(yearSum.total, state.currency)}</span>
                <span className="xp-year-sub">
                  in {year} · {formatMoney(yearSum.perMonth, state.currency, { compact: true })} a month
                  {yearSum.isCurrent ? ` over ${yearSum.elapsed} month${yearSum.elapsed === 1 ? "" : "s"}` : ""}
                </span>
              </div>

              <div className="xp-section">
                <span>BY MONTH</span>
                <span className="xp-section-note">tap a bar to open it</span>
              </div>
              <ExpenseYearBars
                months={yearSum.months}
                currency={state.currency}
                current={month}
                onPick={(m) => {
                  if (!m.amt) { sound.error(); return; }
                  setMonth(m.key); setView("report"); setPickedDay(null); sound.whoosh();
                }}
              />

              <div className="xp-section"><span>WHERE IT WENT</span></div>
              <div className="xp-donut-card">
                <DonutChart
                  size={118}
                  stroke={16}
                  segments={yearSum.cats.map((c) => ({ key: c.key, value: c.amt, color: catOf(c.key).color }))}
                  centerLabel={formatMoney(yearSum.total, state.currency, { compact: true })}
                  centerSublabel={year}
                />
                <div className="xp-legend">
                  {yearSum.cats.map((c) => (
                    <div key={c.key} className="xp-legend-row">
                      <span className="xp-row-dot" style={{ background: catOf(c.key).color }} />
                      <span className="xp-legend-label">{catOf(c.key).label}</span>
                      <span className="xp-legend-pct">{Math.round(c.share * 100)}%</span>
                      <span className="xp-legend-amt">{formatMoney(c.amt, state.currency, { compact: true })}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="xp-section">
                <span>WHAT YOU BOUGHT</span>
                <span className="xp-section-note">all of {year}</span>
              </div>
              <ExpenseNameTable rows={yearNames} currency={state.currency} catOf={catOf} />

              <div className="xp-section"><span>THE NUMBERS</span></div>
              <div className="xp-rows">
                {[
                  ["spent in " + year, formatMoney(yearSum.total, state.currency)],
                  [yearSum.isCurrent ? "a month so far" : "a month", formatMoney(yearSum.perMonth, state.currency)],
                  ["months with spending", `${yearSum.activeMonths} of ${yearSum.elapsed}`],
                  ["biggest month", yearSum.biggest && yearSum.biggest.amt
                    ? `${yearSum.biggest.label} · ${formatMoney(yearSum.biggest.amt, state.currency)}` : "—"],
                  ["entries", String(yearSum.count)],
                  ...(yearSum.isCurrent ? [["on track for", formatMoney(yearSum.projected, state.currency)]] : []),
                ].map(([k, v]) => (
                  <div key={k} className="xp-rowline"><span>{k}</span><span className="xp-rowline-v">{v}</span></div>
                ))}
              </div>
            </>
          )}

          <div className="xp-section">
            <span>ALL TIME</span>
            <span className="xp-section-note">{allTime.length} month{allTime.length === 1 ? "" : "s"}</span>
          </div>
          <ExpenseLine series={allTime} currency={state.currency} />
        </>
      )}

      {view === "list" && (
        <>
          {days.length === 0 ? (
            <div className="empty-state">
              <div className="glyph">{"{ }"}</div>
              <div className="msg">nothing logged in {expenseMonthLabel(month)}</div>
            </div>
          ) : (
            <>
              <div className="xp-section">
                <span>{sum.count} ENTRIES</span>
                <span className="xp-section-note">swipe left to delete</span>
              </div>
              {days.map((g) => (
                <div key={g.d} className="xp-group">
                  <div className="xp-group-head">
                    <span>{g.d === today ? "today" : g.d.slice(5)}</span>
                    <span className="xp-group-total">{formatMoney(g.total, state.currency)}</span>
                  </div>
                  {g.items.map((e) => (
                    <ExpenseRow key={e.id} item={e} cat={catOf(e.cat)} currency={state.currency}
                                onDelete={del} onRepeat={repeat} />
                  ))}
                </div>
              ))}
            </>
          )}
          <div className="xp-foot">
            <button className="rngi-btn small ghost" onClick={exportCSV}>export csv</button>
            <div className="xp-cur-pick">
              {EXPENSE_CURRENCIES.map((c) => (
                <button key={c} className={state.currency === c ? "on" : ""}
                        onClick={() => { setState((s) => ({ ...s, currency: c })); sound.toggle(); }}>{c}</button>
              ))}
            </div>
          </div>
          <div className="xp-note-foot">
            kept on this device and in every backup. no bank link, no account,
            nothing leaves the phone.
          </div>
        </>
      )}
    </div>
  );
}

export { ExpensesTool, STORAGE_KEY_EXPENSES, addExpenseCat, aiAmountToMinor, expenseMonthKey, expenseStore, formatMoney, recurLabel, runRecurring, useExpenseStore };
