// Today brief (v94): everything "what needs me right now" in one pure function.
import { istParts, addDays, istToMs } from "./ist.mjs";
import { nextOccurrence } from "./reminders.mjs";

export const ROLLOVER_HOUR = 3;
/** the app's "today": the day only turns over at 03:00 IST */
export const dayOf = (ms) => istParts(ms - ROLLOVER_HOUR * 3600e3).date;

/** consecutive days ending at `endDate` (inclusive) present in `hist` */
export function runEndingAt(hist, endDate) {
  const set = new Set(hist || []);
  let n = 0, d = endDate;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

export function buildBrief({ inventory = [], routines = [], reminders = [], freezes = 0, protectedDays = [], nowMs, minStreak = 3 }) {
  const today = dayOf(nowMs), yesterday = addDays(today, -1), soonEnd = addDays(today, 3);
  const withDue = inventory.filter((t) => t && t.due && !t.doneDue);
  const byDue = (a, b) => (a.due + (a.dueTime || "99:99")).localeCompare(b.due + (b.dueTime || "99:99"));
  const pick = (f) => withDue.filter(f).sort(byDue).map((t) => ({ id: t.id, text: t.text, due: t.due, time: t.dueTime || "" }));
  const overdue = pick((t) => t.due < today);
  const dueToday = pick((t) => t.due === today);
  const soon = pick((t) => t.due > today && t.due <= soonEnd);

  const hoursLeft = Math.max(0, (istToMs(addDays(today, 1), "0" + ROLLOVER_HOUR + ":00") - nowMs) / 3600e3);
  const prot = new Set(protectedDays);
  const atRisk = routines
    .filter((r) => r && !(r.history || []).includes(today) && !prot.has(yesterday))
    .map((r) => ({ id: r.id, label: r.label, streak: runEndingAt(r.history, yesterday) }))
    .filter((r) => r.streak >= minStreak)
    .sort((a, b) => b.streak - a.streak)
    .map((r) => ({ ...r, hoursLeft: Math.round(hoursLeft * 10) / 10 }));

  let nextReminder = null;
  for (const r of reminders) {
    const ms = r.snoozeUntil > nowMs ? r.snoozeUntil : nextOccurrence(r, nowMs);
    if (ms && (!nextReminder || ms < nextReminder.ms)) nextReminder = { id: r.id, title: r.title, ms };
  }
  return { today, overdue, dueToday, soon, atRisk, nextReminder, freezes, canFreeze: freezes > 0 && atRisk.length > 0 };
}
