// Turns the synced reminder list into Android alarm jobs (pure; unit-tested).
//  * "days"  -> ONE repeating weekday alarm per day (never expires; device-local clock)
//  * "once" / "monthly" -> one-shot alarms at exact IST instants (monthly: next 6 months,
//    31 = last day of short months). Timezone-safe, no day-28 clamp.
//  * a pending snooze is its own one-shot.
// Each reminder owns a 16-id block: 0-6 weekdays (sun=0), 8 snooze, 9-15 one-shots.
import { nextOccurrence } from "./reminders.mjs";

export const REMINDER_ID_BASE = 1000000;
export const BLOCK = 16, SLOT_SNOOZE = 8, SLOT_ONESHOT = 9;
export const MONTHS_AHEAD = 6;
export const isReminderId = (id) => id >= REMINDER_ID_BASE;

export function baseHash(rid) {
  let h = 0; for (const c of String(rid)) h = (h * 31 + c.charCodeAt(0)) % 90000;
  return h;
}

export function buildReminderJobs(list, nowMs) {
  const jobs = []; const taken = new Set(); const owner = new Map();
  const block = (rid) => {                       // linear probe: two reminders never share a block
    if (owner.has(rid)) return owner.get(rid);
    let h = baseHash(rid);
    while (taken.has(h)) h = (h + 1) % 90000;
    taken.add(h); owner.set(rid, h); return h;
  };
  const add = (rid, slot, job) => { const base = REMINDER_ID_BASE + block(rid) * BLOCK; jobs.push({ id: base + slot, base, reminderId: rid, ...job }); };

  for (const r of Array.isArray(list) ? list : []) {
    const m = /^(\d\d):(\d\d)$/.exec(String(r && r.time));
    if (!m || !r.id) continue;
    const hour = +m[1], minute = +m[2];
    const title = r.t || "reminder", body = r.n || "reminder";
    if (r.s && r.s > nowMs) add(r.id, SLOT_SNOOZE, { title, body, at: r.s });
    if (r.mode === "days") {
      for (const d of r.days || []) add(r.id, d, { title, body, on: { weekday: d + 1, hour, minute }, repeats: true });
    } else if (r.mode === "once" || r.mode === "monthly") {
      const pseudo = { enabled: true, mode: r.mode, date: r.date, dom: r.dom, time: r.time, days: [] };
      let from = nowMs;
      const n = r.mode === "once" ? 1 : MONTHS_AHEAD;
      for (let i = 0; i < n; i++) {
        const at = nextOccurrence(pseudo, from);
        if (!at) break;
        add(r.id, SLOT_ONESHOT + i, { title, body, at });
        from = at + 60000;
      }
    }
  }
  return jobs;
}
