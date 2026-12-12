// Weekly goals + review history (v94). A "week" starts on Monday (IST dates).
import { dowOf, addDays } from "./ist.mjs";
import { readJSON, writeJSON } from "./store.mjs";
export const STORAGE_KEY_GOALS = "tasksh.goals.v1";
export const MAX_GOALS = 3, KEEP_WEEKS = 26;

export const weekStart = (date) => addDays(date, -((dowOf(date) + 6) % 7));

export function cleanGoals(raw) {
  const out = {};
  if (raw && typeof raw === "object") for (const k of Object.keys(raw)) {
    if (!/^\d{4}-\d\d-\d\d$/.test(k)) continue;
    const e = raw[k] || {};
    const goals = (Array.isArray(e.goals) ? e.goals : []).map((g) => String(g).trim().slice(0, 80)).filter(Boolean).slice(0, MAX_GOALS);
    out[k] = { goals, done: (Array.isArray(e.done) ? e.done : []).map(Number).filter((i) => i >= 0 && i < goals.length), review: e.review && Number.isFinite(e.review.total) ? { total: e.review.total, activeDays: e.review.activeDays | 0 } : null };
  }
  const keys = Object.keys(out).sort().slice(-KEEP_WEEKS);
  return Object.fromEntries(keys.map((k) => [k, out[k]]));
}
export function setGoals(store, today, goals) {
  const k = weekStart(today), s = cleanGoals(store);
  const cur = s[k] || { goals: [], done: [], review: null };
  return cleanGoals({ ...s, [k]: { ...cur, goals, done: cur.done.filter((i) => i < goals.length) } });
}
export function toggleGoal(store, today, i) {
  const k = weekStart(today), s = cleanGoals(store), cur = s[k];
  if (!cur || i < 0 || i >= cur.goals.length) return s;
  const done = cur.done.includes(i) ? cur.done.filter((x) => x !== i) : [...cur.done, i];
  return cleanGoals({ ...s, [k]: { ...cur, done } });
}
/** remember how a finished week went, next to the goals that were set for it */
export function stampReview(store, weekKey, review) {
  const s = cleanGoals(store);
  const cur = s[weekKey] || { goals: [], done: [], review: null };
  return cleanGoals({ ...s, [weekKey]: { ...cur, review: { total: review.total, activeDays: review.activeDays } } });
}
export const readGoals = () => cleanGoals(readJSON(STORAGE_KEY_GOALS, {}));
export const saveGoals = (s) => writeJSON(STORAGE_KEY_GOALS, s, "tasksh-goals");
