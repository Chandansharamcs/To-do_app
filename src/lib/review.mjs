// Weekly review: pure maths over the day-marks the app already keeps.
// items: [{ label, kind, history: ["YYYY-MM-DD", ...] }]  (done days only)
import { addDays, dowOf, DOW_NAMES } from "./ist.mjs";
import { streakInfo } from "./streak.mjs";

export function lastNDays(today, n) {
  return Array.from({ length: n }, (_, i) => addDays(today, -(n - 1 - i)));
}

export function buildReview(items, today, protectedDays = []) {
  const list = (items || []).filter((it) => it && Array.isArray(it.history) && it.label);
  const week = lastNDays(today, 7);
  const prev = lastNDays(addDays(today, -7), 7);
  const inSet = (it) => new Set(it.history);
  const sets = list.map(inSet);

  const days = week.map((date) => ({ date, dow: DOW_NAMES[dowOf(date)], count: sets.reduce((n, s) => n + (s.has(date) ? 1 : 0), 0) }));
  const total = days.reduce((n, d) => n + d.count, 0);
  const prevTotal = prev.reduce((n, date) => n + sets.reduce((m, s) => m + (s.has(date) ? 1 : 0), 0), 0);

  const per = list.map((it, i) => ({
    label: it.label, kind: it.kind || "",
    count: week.filter((d) => sets[i].has(d)).length,
    prev: prev.filter((d) => sets[i].has(d)).length,
    streak: streakInfo(it.history, today, protectedDays).streak,
  }));

  const best = [...per].filter((p) => p.count > 0).sort((a, b) => b.count - a.count || b.streak - a.streak).slice(0, 3);
  const slipped = per.filter((p) => p.prev >= 3 && p.count === 0).sort((a, b) => b.prev - a.prev).slice(0, 4);
  const streaks = [...per].filter((p) => p.streak >= 3).sort((a, b) => b.streak - a.streak).slice(0, 3);
  const perfectDays = list.length ? days.filter((d) => d.count >= list.length).length : 0;
  const activeDays = days.filter((d) => d.count > 0).length;
  const busiest = [...days].sort((a, b) => b.count - a.count)[0];

  // eight-week trend (oldest first); the last point is the current 7 days
  const trend = Array.from({ length: 8 }, (_, w) => {
    const end = addDays(today, -7 * (7 - w));
    const n = lastNDays(end, 7).reduce((acc, date) => acc + sets.reduce((m, s) => m + (s.has(date) ? 1 : 0), 0), 0);
    return { end, count: n };
  });
  const avgPerDay = Math.round((total / 7) * 10) / 10;
  const delta = total - prevTotal;
  let headline;
  if (!list.length) headline = "nothing is being tracked yet. add a routine, daily or habit and your week appears here.";
  else if (total === 0) headline = "a quiet week. one small tick tomorrow restarts it.";
  else if (delta > 0) headline = `${total} check-ins, ${delta} more than the week before.`;
  else if (delta < 0) headline = `${total} check-ins, ${-delta} fewer than the week before. nothing a good Monday can't fix.`;
  else headline = `${total} check-ins, level with last week.`;

  return { trend, avgPerDay, week: days, total, prevTotal, delta, per, best, slipped, streaks, perfectDays, activeDays, busiest: busiest && busiest.count ? busiest : null, headline, tracked: list.length };
}
