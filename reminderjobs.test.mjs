import assert from "node:assert/strict";
import { buildReminderJobs, isReminderId, REMINDER_ID_BASE, BLOCK, SLOT_SNOOZE, baseHash } from "./src/lib/reminderJobs.mjs";
import { istToMs } from "./src/lib/ist.mjs";
let n = 0; const t = (name, fn) => { fn(); n++; console.log("  ✓", name); };
const NOW = istToMs("2026-12-11", "10:00");

t("weekday reminder -> one repeating alarm per day, sunday=weekday 1", () => {
  const j = buildReminderJobs([{ id: "a", t: "gym", n: "", time: "06:30", mode: "days", days: [0, 1, 5], date: "", dom: 0, s: 0 }], NOW);
  assert.equal(j.length, 3);
  assert.deepEqual(j.map((x) => x.on.weekday).sort(), [1, 2, 6]);
  assert.ok(j.every((x) => x.repeats && x.on.hour === 6 && x.on.minute === 30 && isReminderId(x.id)));
});
t("one-off: future fires once at the IST instant, past is dropped", () => {
  const f = buildReminderJobs([{ id: "o", time: "09:15", mode: "once", date: "2026-12-20" }], NOW);
  assert.equal(f.length, 1); assert.equal(f[0].at, istToMs("2026-12-20", "09:15"));
  assert.equal(buildReminderJobs([{ id: "o", time: "09:15", mode: "once", date: "2026-12-01" }], NOW).length, 0);
});
t("monthly: six real occurrences, day 31 = last day, no day-28 clamp", () => {
  const j = buildReminderJobs([{ id: "m", time: "08:00", mode: "monthly", dom: 31 }], NOW);
  assert.equal(j.length, 6);
  assert.equal(j[0].at, istToMs("2026-12-31", "08:00"));
  assert.equal(j[2].at, istToMs("2027-02-28", "08:00"));
  assert.equal(new Set(j.map((x) => x.id)).size, 6);
  const j2 = buildReminderJobs([{ id: "m2", time: "08:00", mode: "monthly", dom: 29 }], NOW);
  assert.equal(j2[2].at, istToMs("2027-02-28", "08:00"));
  assert.equal(buildReminderJobs([{ id: "m3", time: "08:00", mode: "monthly", dom: 15 }], NOW)[0].at, istToMs("2026-12-15", "08:00"));
});
t("snooze is its own alarm and does not clobber the schedule", () => {
  const j = buildReminderJobs([{ id: "s", time: "09:00", mode: "days", days: [5], s: NOW + 600000 }], NOW);
  const sn = j.find((x) => x.id === j[0].base + SLOT_SNOOZE);
  assert.ok(sn && sn.at === NOW + 600000);
  assert.equal(j.length, 2);
});
t("ids are unique across many reminders, even on a hash collision", () => {
  const list = Array.from({ length: 200 }, (_, i) => ({ id: "r" + i, time: "07:00", mode: "days", days: [0, 1, 2, 3, 4, 5, 6] }));
  const ids = buildReminderJobs(list, NOW).map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  // force a collision: find two ids with the same baseHash
  const seen = new Map(); let pair = null;
  for (let i = 0; i < 400000 && !pair; i++) { const k = "x" + i, h = baseHash(k); if (seen.has(h)) pair = [seen.get(h), k]; else seen.set(h, k); }
  const j = buildReminderJobs(pair.map((id) => ({ id, time: "07:00", mode: "days", days: [1] })), NOW);
  assert.notEqual(j[0].id, j[1].id);
  assert.ok(j.every((x) => x.id >= REMINDER_ID_BASE && x.id < 2 ** 31));
});
t("bad input is skipped, not thrown", () => {
  assert.deepEqual(buildReminderJobs([{ id: "z", time: "nope", mode: "days", days: [1] }, null, { time: "07:00" }], NOW), []);
  assert.deepEqual(buildReminderJobs(undefined, NOW), []);
});
console.log(`reminderjobs.test.mjs — ${n} passed`);
