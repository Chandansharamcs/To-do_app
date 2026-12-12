// review.test.mjs -- src/lib/review.mjs
import assert from "node:assert/strict";
import { buildReview, lastNDays } from "./src/lib/review.mjs";
import { addDays } from "./src/lib/ist.mjs";
let pass = 0;
const t = (n, f) => { try { f(); pass++; console.log("  ✓", n); } catch (e) { console.log("  ✗", n, "\n     ", e.message); process.exitCode = 1; } };
const TODAY = "2026-12-11";
const d = (...o) => o.map((x) => addDays(TODAY, x));

t("lastNDays is oldest-first and ends today", () => { const w = lastNDays(TODAY, 7); assert.equal(w.length, 7); assert.equal(w[6], TODAY); assert.equal(w[0], "2026-12-05"); });
t("empty input says so instead of crashing", () => { const r = buildReview([], TODAY); assert.equal(r.total, 0); assert.match(r.headline, /nothing is being tracked/); });
t("counts check-ins per day and compares with the week before", () => {
  const items = [{ label: "gym", history: [...d(0, -1, -2), ...d(-8, -9)] }, { label: "read", history: d(0, -3) }];
  const r = buildReview(items, TODAY);
  assert.equal(r.total, 5); assert.equal(r.prevTotal, 2); assert.equal(r.delta, 3);
  assert.equal(r.week[6].count, 2); assert.equal(r.activeDays, 4);
  assert.match(r.headline, /3 more/);
});
t("best, slipped and streaks", () => {
  const items = [
    { label: "gym", history: d(0, -1, -2, -3, -4) },                 // 5 this week, streak 5
    { label: "yoga", history: d(-8, -9, -10) },                      // 3 last week, 0 now -> slipped
    { label: "read", history: d(-1) },
  ];
  const r = buildReview(items, TODAY);
  assert.equal(r.best[0].label, "gym");
  assert.deepEqual(r.slipped.map((s) => s.label), ["yoga"]);
  assert.deepEqual(r.streaks.map((s) => [s.label, s.streak]), [["gym", 5]]);
});
t("perfect days need every tracked item", () => {
  const items = [{ label: "a", history: d(0, -1) }, { label: "b", history: d(0) }];
  assert.equal(buildReview(items, TODAY).perfectDays, 1);
});
t("a quiet week is described kindly", () => {
  const r = buildReview([{ label: "a", history: d(-20) }], TODAY);
  assert.match(r.headline, /quiet week/);
});
t("protected days keep streaks in the review honest", () => {
  const items = [{ label: "a", history: d(0, -2, -3, -4) }];
  assert.equal(buildReview(items, TODAY, [addDays(TODAY, -1)]).streaks[0].streak, 4);
});
console.log(`  review.test.mjs — ${pass} passed`);
