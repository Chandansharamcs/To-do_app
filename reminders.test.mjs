// reminders.test.mjs -- the reminder engine (src/lib/reminders.mjs + ist.mjs).
import assert from "node:assert/strict";
import { istToMs, istParts, addDays, dowOf } from "./src/lib/ist.mjs";
import * as R from "./src/lib/reminders.mjs";

let pass = 0;
const t = (n, f) => { try { f(); pass++; console.log("  ✓", n); } catch (e) { console.log("  ✗", n, "\n     ", e.message); process.exitCode = 1; } };
const mk = (p) => R.makeReminder({ title: "x", time: "07:30", mode: "days", days: [1, 3, 5], ...p }, 1, 0);

t("IST helpers round-trip", () => {
  const ms = istToMs("2026-12-11", "05:50");
  assert.deepEqual([istParts(ms).date, istParts(ms).h, istParts(ms).m], ["2026-12-11", 5, 50]);
  assert.equal(dowOf("2026-12-11"), 5);            // a Friday
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});

t("validation catches the obvious", () => {
  assert.ok(R.validate({ title: "", time: "07:30", mode: "days", days: [1] }).length);
  assert.ok(R.validate({ title: "a", time: "7:30", mode: "days", days: [1] }).length);
  assert.ok(R.validate({ title: "a", time: "07:30", mode: "days", days: [] }).length);
  assert.ok(R.validate({ title: "a", time: "07:30", mode: "once", date: "2026-02-30" }).length);
  assert.equal(R.validate({ title: "a", time: "07:30", mode: "once", date: "2026-12-11" }).length, 0);
});

t("weekday repeat fires only on chosen days", () => {
  const r = mk({});
  assert.ok(R.occursOn(r, "2026-12-11"));   // fri
  assert.ok(!R.occursOn(r, "2026-12-12"));  // sat
  assert.ok(R.occursOn(r, "2026-12-14"));   // mon
});

t("monthly 31 means the last day in short months", () => {
  const r = mk({ mode: "monthly", dom: 31, days: [] });
  assert.ok(R.occursOn(r, "2026-02-28"));
  assert.ok(R.occursOn(r, "2026-04-30"));
  assert.ok(!R.occursOn(r, "2026-04-29"));
  assert.ok(R.occursOn(r, "2026-12-31"));
});

t("nextOccurrence is strictly in the future and crosses the week", () => {
  const r = mk({});
  const now = istToMs("2026-12-11", "07:30");                 // exactly at fire time
  assert.equal(R.nextOccurrence(r, now), istToMs("2026-12-14", "07:30"));
  assert.equal(R.nextOccurrence(r, now - 60000), now);
});

t("a one-off in the past has no next occurrence", () => {
  const r = mk({ mode: "once", date: "2026-12-01", days: [] });
  assert.equal(R.nextOccurrence(r, istToMs("2026-12-11", "00:00")), null);
});

t("due fires once, even if checked many times", () => {
  let r = mk({});
  const at = istToMs("2026-12-11", "07:30");
  const d = R.dueNow(r, at + 20000);
  assert.ok(d && d.ms === at);
  r = R.markFired(r, d.key);
  assert.equal(R.dueNow(r, at + 40000), null);
  assert.equal(R.dueNow(r, at + 3600000), null);
});

t("a reminder missed while asleep still rings (within 2h), but not after", () => {
  const r = mk({});
  const at = istToMs("2026-12-11", "07:30");
  assert.ok(R.dueNow(r, at + 90 * 60000));
  assert.equal(R.dueNow(r, at + 3 * 3600000), null);
});

t("catch-up works across midnight", () => {
  const r = mk({ time: "23:50", days: [5] });
  assert.ok(R.dueNow(r, istToMs("2026-12-12", "00:20")));      // fri 23:50 seen on sat 00:20
});

t("one-offs switch themselves off after firing", () => {
  let r = mk({ mode: "once", date: "2026-12-11", days: [] });
  const d = R.dueNow(r, istToMs("2026-12-11", "07:31"));
  r = R.markFired(r, d.key);
  assert.equal(r.enabled, false);
});

t("snooze defers, then fires once", () => {
  let r = mk({});
  const at = istToMs("2026-12-11", "07:30");
  let d = R.dueNow(r, at + 1000);
  r = R.markFired(r, d.key);
  r = R.snooze(r, at + 1000, 10);
  assert.equal(R.dueNow(r, at + 5 * 60000), null);
  d = R.dueNow(r, at + 11 * 60000);
  assert.ok(d && d.snoozed);
  r = R.markFired(r, d.key);
  assert.equal(R.dueNow(r, at + 12 * 60000), null);
  assert.equal(r.enabled, true);                                // a snoozed repeat stays on
});

t("a one-off can be snoozed after it has fired", () => {
  let r = mk({ mode: "once", date: "2026-12-11", days: [] });
  const at = istToMs("2026-12-11", "07:30");
  r = R.markFired(r, R.dueNow(r, at + 1000).key);
  r = R.snooze(r, at + 1000, 5);
  assert.ok(R.dueNow(r, at + 7 * 60000));
  assert.equal(R.dueNow(R.markFired(r, "s" + r.snoozeUntil), at + 8 * 60000), null);
});

t("disabled reminders never fire or schedule", () => {
  const r = mk({ enabled: false });
  assert.equal(R.dueNow(r, istToMs("2026-12-11", "07:31")), null);
  assert.equal(R.nextOccurrence(r, 0), null);
  assert.deepEqual(R.toSyncShape([r]), []);
});

t("descriptions read like a person wrote them", () => {
  assert.equal(R.describeRepeat(mk({ days: [0, 1, 2, 3, 4, 5, 6] })), "every day");
  assert.equal(R.describeRepeat(mk({ days: [1, 2, 3, 4, 5] })), "weekdays");
  assert.equal(R.describeRepeat(mk({ days: [6, 0] })), "weekends");
  assert.equal(R.describe(mk({ days: [1, 3, 5] })), "7:30 AM · mon wed fri");
});

t("upcoming is sorted soonest first", () => {
  const a = R.makeReminder({ title: "a", time: "09:00", mode: "days", days: [0,1,2,3,4,5,6] }, 1, 0);
  const b = R.makeReminder({ title: "b", time: "08:00", mode: "days", days: [0,1,2,3,4,5,6] }, 2, 0);
  const u = R.upcoming([a, b], istToMs("2026-12-11", "07:00"), 5);
  assert.deepEqual(u.map((x) => x.r.title), ["b", "a"]);
});

console.log(`  reminders.test.mjs — ${pass} passed`);
