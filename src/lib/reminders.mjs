// Reminder engine: pure logic, no DOM, no storage. The same rules run in three
// places (the app while open, the Cloudflare worker while it is closed, and the
// Android alarm scheduler), so they live here, are tested here, and the worker
// carries a tiny copy that worker/reminders.test.mjs checks for parity.
//
// A reminder:
//   { id, title, note, time:"HH:MM",
//     mode: "once" | "days" | "monthly",
//     days:[0..6]  (sun=0)   -- mode "days"; all seven = every day
//     date:"YYYY-MM-DD"      -- mode "once"
//     dom: 1..31             -- mode "monthly" (31 means "last day" in short months)
//     enabled, lastFired, snoozeUntil, createdAt }
import { istParts, addDays, dowOf, parseDate, daysInMonth, istToMs, fmt12, DOW_NAMES } from "./ist.mjs";

export const STORAGE_KEY_REMINDERS = "tasksh.reminders.v1";
export const MAX_REMINDERS = 200;
export const CATCHUP_MS = 2 * 60 * 60 * 1000; // a reminder missed by <2h still fires when the app wakes
export const SNOOZE_CHOICES = [5, 10, 30, 60];

export function validate(r) {
  const errs = [];
  if (!r || !String(r.title || "").trim()) errs.push("give it a name");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(r && r.time))) errs.push("pick a time");
  if (r && r.mode === "once" && !parseDate(r.date)) errs.push("pick a date");
  if (r && r.mode === "days" && !(Array.isArray(r.days) && r.days.length)) errs.push("pick at least one day");
  if (r && r.mode === "monthly" && !(r.dom >= 1 && r.dom <= 31)) errs.push("pick a day of the month");
  if (r && !["once", "days", "monthly"].includes(r.mode)) errs.push("pick how it repeats");
  return errs;
}

export function makeReminder(p, id, nowMs) {
  const days = Array.isArray(p.days) ? [...new Set(p.days.map(Number).filter((d) => d >= 0 && d <= 6))].sort() : [];
  return {
    id, title: String(p.title || "").trim().slice(0, 80), note: String(p.note || "").trim().slice(0, 200),
    time: p.time, mode: p.mode || "once", days, date: p.date || "", dom: Number(p.dom) || 0,
    enabled: p.enabled !== false, lastFired: "", snoozeUntil: 0, createdAt: nowMs,
  };
}

/** Does this reminder fall on that IST date? */
export function occursOn(r, dateStr) {
  if (!r || !r.enabled) return false;
  if (r.mode === "once") return r.date === dateStr;
  if (r.mode === "days") return Array.isArray(r.days) && r.days.includes(dowOf(dateStr));
  if (r.mode === "monthly") {
    const p = parseDate(dateStr);
    const last = daysInMonth(p.y, p.mo);
    return p.d === Math.min(r.dom, last);
  }
  return false;
}

export const occurrenceMs = (r, dateStr) => istToMs(dateStr, r.time);

/** First scheduled time strictly after `fromMs`, ignoring snooze. null if none (a past one-off). */
export function nextOccurrence(r, fromMs) {
  if (!r || !r.enabled) return null;
  const start = istParts(fromMs).date;
  const span = r.mode === "monthly" ? 62 : r.mode === "once" ? 1 : 8;
  for (let i = 0; i <= (r.mode === "once" ? 366 * 5 : span); i++) {
    const d = addDays(start, i);
    if (r.mode === "once" && r.date && d > r.date) return null;
    if (!occursOn(r, d)) continue;
    const ms = occurrenceMs(r, d);
    if (ms > fromMs) return ms;
  }
  return null;
}

export const fireKey = (ms) => String(ms);

/** The occurrence (epoch ms) that should fire right now, or null.
 *  Looks back CATCHUP_MS so a reminder missed while the phone slept still rings,
 *  once: `lastFired` remembers the key. */
export function dueNow(r, nowMs) {
  if (!r) return null;
  // snooze first, and regardless of `enabled`: a spent one-off can still be snoozed
  if (r.snoozeUntil && r.snoozeUntil > nowMs) return null;
  if (r.snoozeUntil && r.snoozeUntil <= nowMs && nowMs - r.snoozeUntil <= CATCHUP_MS) {
    return { ms: r.snoozeUntil, key: "s" + r.snoozeUntil, snoozed: true };
  }
  if (!r.enabled) return null;
  const today = istParts(nowMs).date;
  for (const d of [today, addDays(today, -1)]) {
    if (!occursOn(r, d)) continue;
    const ms = occurrenceMs(r, d);
    if (ms <= nowMs && nowMs - ms <= CATCHUP_MS && r.lastFired !== fireKey(ms)) return { ms, key: fireKey(ms), snoozed: false };
  }
  return null;
}

export function markFired(r, key) {
  // a snooze ringing must not overwrite the key of the real occurrence, or the
  // original would look un-fired again and ring a third time
  if (String(key).startsWith("s")) return { ...r, snoozeUntil: 0 };
  const next = { ...r, lastFired: key, snoozeUntil: 0 };
  if (r.mode === "once") next.enabled = false; // a one-off is spent
  return next;
}

export function snooze(r, nowMs, minutes) {
  return { ...r, snoozeUntil: nowMs + Math.max(1, minutes) * 60000 };
}

export function describeRepeat(r) {
  if (r.mode === "once") return `once · ${r.date}`;
  if (r.mode === "monthly") return `monthly · day ${r.dom >= 31 ? "31 (or last)" : r.dom}`;
  const d = [...(r.days || [])].sort();
  if (d.length === 7) return "every day";
  if (d.length === 5 && [1, 2, 3, 4, 5].every((x) => d.includes(x))) return "weekdays";
  if (d.length === 2 && d.includes(0) && d.includes(6)) return "weekends";
  return d.map((x) => DOW_NAMES[x]).join(" ");
}

export const describe = (r) => `${fmt12(r.time)} · ${describeRepeat(r)}`;

/** Next n firings across all reminders, soonest first. */
export function upcoming(list, nowMs, n = 5) {
  const out = [];
  for (const r of list || []) {
    let ms = null;
    if (r.snoozeUntil > nowMs) ms = r.snoozeUntil; else ms = nextOccurrence(r, nowMs);
    if (ms) out.push({ r, ms });
  }
  return out.sort((a, b) => a.ms - b.ms).slice(0, n);
}

/** The compact shape sent to the worker and to the Android scheduler. */
export function toSyncShape(list) {
  return (list || []).filter((r) => r.enabled || r.snoozeUntil > 0).slice(0, MAX_REMINDERS).map((r) => ({
    id: r.id, t: String(r.title).slice(0, 80), n: String(r.note || "").slice(0, 120), time: r.time,
    mode: r.mode, days: r.days || [], date: r.date || "", dom: r.dom || 0, s: r.snoozeUntil || 0,
  }));
}
