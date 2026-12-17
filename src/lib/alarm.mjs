// Full-screen alarm: settings, the looping ring pattern, and "which routines just started". Pure.
import { istParts, istToMs, addDays } from "./ist.mjs";

export const ALARM_KEY = "tasksh.alarm.v1";
export const ALARM_DEFAULTS = { takeover: true, loop: true, routines: true, vibrate: true, level: 70, maxMinutes: 10 };
export const MAX_MINUTES = [1, 3, 10, 30];

export function cleanAlarmCfg(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const b = (k) => (typeof r[k] === "boolean" ? r[k] : ALARM_DEFAULTS[k]);
  const level = Number.isFinite(r.level) ? Math.max(10, Math.min(100, Math.round(r.level))) : ALARM_DEFAULTS.level;
  return { takeover: b("takeover"), loop: b("loop"), routines: b("routines"), vibrate: b("vibrate"), level,
    maxMinutes: MAX_MINUTES.includes(r.maxMinutes) ? r.maxMinutes : ALARM_DEFAULTS.maxMinutes };
}

/** One 1.2s cycle of the constant ring. `round` (0-based) makes it climb for the first
 *  ~8 rounds then hold, so a ring you ignore is steady, never distorted. */
export function ringCycle(round = 0, level = 70) {
  const ceil = 0.05 + 0.13 * (Math.max(10, Math.min(100, level)) / 100);   // 0.063 .. 0.18
  const g = Math.min(ceil, ceil * (0.55 + 0.06 * Math.max(0, round)));
  const base = round % 2 ? 1.122 : 1;                                       // alternate a whole tone up: stays noticeable
  const notes = [[784, 0], [988, 0.2], [1175, 0.4], [988, 0.6], [1175, 0.8]];
  return notes.map(([f, s]) => ({ freq: Math.round(f * base), start: s, dur: 0.17, type: "triangle", gain: g }));
}
export const RING_CYCLE_S = 1.2;

/** Routines whose start time passed within `windowMs` and which are not done / not already rung today. */
export function routinesDueNow(routines, nowMs, fired = {}, windowMs = 120000) {
  const p = istParts(nowMs);
  const dayKey = istParts(nowMs - 3 * 3600 * 1000).date;          // same 03:00 rollover the app's history uses
  const out = [];
  for (const r of Array.isArray(routines) ? routines : []) {
    if (!r || !r.id || !/^\d\d:\d\d$/.test(String(r.time))) continue;
    if ((r.history || []).includes(dayKey)) continue;
    for (const d of [p.date, addDays(p.date, -1)]) {
      const at = istToMs(d, r.time);
      if (at <= nowMs && nowMs - at <= windowMs) {
        const key = `${r.id}@${d} ${r.time}`;
        if (!fired[key]) out.push({ key, id: r.id, title: r.label || "routine", at, minutes: r.duration || 0 });
        break;
      }
    }
  }
  return out;
}
