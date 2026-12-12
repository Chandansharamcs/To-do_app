import assert from "node:assert/strict";
import { buildBrief, dayOf, runEndingAt } from "./src/lib/brief.mjs";
import { istToMs } from "./src/lib/ist.mjs";
let n = 0; const t = (name, fn) => { fn(); n++; console.log("  ✓", name); };
const NOW = istToMs("2026-12-11", "20:00");

t("day only turns over at 03:00", () => {
  assert.equal(dayOf(istToMs("2026-12-11", "02:59")), "2026-12-10");
  assert.equal(dayOf(istToMs("2026-12-11", "03:00")), "2026-12-11");
});
t("runEndingAt counts back through consecutive days", () => {
  assert.equal(runEndingAt(["2026-12-10", "2026-12-09", "2026-12-08", "2026-12-05"], "2026-12-10"), 3);
  assert.equal(runEndingAt([], "2026-12-10"), 0);
});
t("due buckets: overdue, today, next 3 days; sorted; done ones skipped", () => {
  const inv = [
    { id: 1, text: "a", due: "2026-12-09" }, { id: 2, text: "b", due: "2026-12-11", dueTime: "18:00" },
    { id: 3, text: "c", due: "2026-12-11", dueTime: "09:00" }, { id: 4, text: "d", due: "2026-12-14" },
    { id: 5, text: "e", due: "2026-12-15" }, { id: 6, text: "f", due: "2026-12-10", doneDue: true }, { id: 7, text: "no due" },
  ];
  const b = buildBrief({ inventory: inv, nowMs: NOW });
  assert.deepEqual(b.overdue.map((x) => x.id), [1]);
  assert.deepEqual(b.dueToday.map((x) => x.id), [3, 2]);
  assert.deepEqual(b.soon.map((x) => x.id), [4]);
});
t("streak at risk: needs >=3 run ending yesterday and not done today", () => {
  const h3 = ["2026-12-10", "2026-12-09", "2026-12-08"];
  const b = buildBrief({ routines: [{ id: 1, label: "run", history: h3 }, { id: 2, label: "read", history: [...h3, "2026-12-11"] }, { id: 3, label: "x", history: ["2026-12-10"] }], nowMs: NOW, freezes: 1 });
  assert.deepEqual(b.atRisk.map((r) => r.label), ["run"]);
  assert.equal(b.atRisk[0].streak, 3);
  assert.equal(b.atRisk[0].hoursLeft, 7);
  assert.equal(b.canFreeze, true);
  assert.equal(buildBrief({ routines: [{ id: 1, label: "run", history: h3 }], nowMs: NOW, freezes: 0 }).canFreeze, false);
});
t("next reminder picks the soonest, honouring snooze", () => {
  const mk = (id, time, extra = {}) => ({ id, title: id, time, mode: "days", days: [0, 1, 2, 3, 4, 5, 6], enabled: true, snoozeUntil: 0, ...extra });
  const b = buildBrief({ reminders: [mk("late", "23:00"), mk("soon", "21:00"), mk("off", "20:30", { enabled: false })], nowMs: NOW });
  assert.equal(b.nextReminder.id, "soon");
  const sn = buildBrief({ reminders: [mk("late", "23:00"), mk("soon", "21:00", { snoozeUntil: NOW + 60000 })], nowMs: NOW });
  assert.equal(sn.nextReminder.id, "soon");
  assert.equal(buildBrief({ nowMs: NOW }).nextReminder, null);
});
console.log(`briefview.test.mjs — ${n} passed`);
