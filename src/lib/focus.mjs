// Focus log (v94): minutes of finished pomodoro work blocks per day.
import { readJSON, writeJSON } from "./store.mjs";
import { addDays } from "./ist.mjs";

export const STORAGE_KEY_FOCUS = "tasksh.focus.v1";
const KEEP_DAYS = 120;

export function cleanFocus(raw) {
  const out = {};
  if (raw && typeof raw === "object") for (const d of Object.keys(raw)) { const m = Math.round(Number(raw[d])); if (/^\d{4}-\d\d-\d\d$/.test(d) && m > 0 && m < 1440) out[d] = m; }
  return out;
}
/** pure: returns a new log with `minutes` added to `date`, pruned to the last KEEP_DAYS */
export function addFocus(log, date, minutes) {
  const m = Math.round(Number(minutes));
  const next = { ...cleanFocus(log) };
  if (m > 0) next[date] = Math.min(1439, (next[date] || 0) + m);
  const keep = Object.keys(next).sort().slice(-KEEP_DAYS);
  return Object.fromEntries(keep.map((d) => [d, next[d]]));
}
/** last n days ending at `today`, oldest first: [{date, minutes}] */
export function focusDays(log, today, n = 7) {
  const l = cleanFocus(log);
  return Array.from({ length: n }, (_, i) => { const date = addDays(today, -(n - 1 - i)); return { date, minutes: l[date] || 0 }; });
}
export const logFocus = (date, minutes) => writeJSON(STORAGE_KEY_FOCUS, addFocus(readJSON(STORAGE_KEY_FOCUS, {}), date, minutes), "tasksh-focus");
export const readFocus = () => cleanFocus(readJSON(STORAGE_KEY_FOCUS, {}));
