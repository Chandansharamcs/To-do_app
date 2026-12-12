// nlparse.test.mjs -- quick add for tasks and reminders (src/lib/nlparse.mjs).
import assert from "node:assert/strict";
import { istToMs } from "./src/lib/ist.mjs";
import { parseQuickAdd as P, parseQuickReminder as PR, extractTime, extractDays } from "./src/lib/nlparse.mjs";
let pass = 0;
const t = (n, f) => { try { f(); pass++; console.log("  ✓", n); } catch (e) { console.log("  ✗", n, "\n     ", e.message); process.exitCode = 1; } };
const NOW = istToMs("2026-12-11", "10:00");   // a Friday

t("plain text is left alone", () => { const r = P("buy milk", NOW); assert.deepEqual([r.text, r.due, r.time, r.priority], ["buy milk", null, null, null]); });
t("tomorrow + time + priority", () => {
  const r = P("gym tomorrow 6pm !high", NOW);
  assert.deepEqual([r.text, r.due, r.time, r.priority], ["gym", "2026-12-12", "18:00", "high"]);
});
t("weekday names point at the coming one, never today", () => {
  assert.equal(P("call mum on friday", NOW).due, "2026-12-18");
  assert.equal(P("review monday", NOW).due, "2026-12-14");
});
t("in N days / weeks", () => { assert.equal(P("water plants in 3 days", NOW).due, "2026-12-14"); assert.equal(P("report in 2 weeks", NOW).due, "2026-12-25"); });
t("calendar dates, rolling to next year when past", () => {
  assert.equal(P("pay rent 25 dec", NOW).due, "2026-12-25");
  assert.equal(P("birthday jan 5", NOW).due, "2027-01-05");
});
t("a time alone means today", () => { const r = P("standup 9:30am", NOW); assert.deepEqual([r.due, r.time], ["2026-12-11", "09:30"]); });
t("24-hour times and noon", () => { assert.equal(extractTime("lunch at 13:15").time, "13:15"); assert.equal(extractTime("meet at noon").time, "12:00"); });
t("'at 5' reads as the afternoon", () => assert.equal(extractTime("call at 5").time, "17:00"));
t("'in 3 days' is not mistaken for a time", () => assert.equal(extractTime("do it in 3 days"), null));
t("tags are lifted out", () => { const r = P("fix bike #home #weekend", NOW); assert.deepEqual(r.tags, ["home", "weekend"]); assert.equal(r.text, "fix bike"); });
t("priority shorthands", () => { assert.equal(P("a !!", NOW).priority, "mid"); assert.equal(P("a p3", NOW).priority, "low"); assert.equal(P("urgent tax", NOW).priority, "high"); });
t("never returns empty text", () => assert.equal(P("tomorrow", NOW).text, "tomorrow"));
t("day lists", () => { assert.deepEqual(extractDays("gym every mon wed fri").days, [1, 3, 5]); assert.deepEqual(extractDays("weekdays 7am").days, [1, 2, 3, 4, 5]); assert.deepEqual(extractDays("daily").days, [0,1,2,3,4,5,6]); });
t("reminder quick add: repeating", () => {
  const r = PR("stretch every mon wed fri at 6pm", NOW);
  assert.deepEqual([r.title, r.mode, r.days, r.time], ["stretch", "days", [1, 3, 5], "18:00"]);
});
t("reminder quick add: one-off defaults to today", () => {
  const r = PR("remind me to call bank at 3pm", NOW);
  assert.deepEqual([r.title, r.mode, r.date, r.time], ["call bank", "once", "2026-12-11", "15:00"]);
});
t("reminder quick add: monthly", () => {
  const r = PR("pay rent on the 1st of every month 9am", NOW);
  assert.deepEqual([r.mode, r.dom, r.time, r.title], ["monthly", 1, "09:00", "pay rent"]);
});
console.log(`  nlparse.test.mjs — ${pass} passed`);
