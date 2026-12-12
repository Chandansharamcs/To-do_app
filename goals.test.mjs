import assert from "node:assert/strict";
import { weekStart, setGoals, toggleGoal, stampReview, cleanGoals, MAX_GOALS } from "./src/lib/goals.mjs";
let n = 0; const t = (name, fn) => { fn(); n++; console.log("  ✓", name); };
t("weeks start on monday", () => {
  assert.equal(weekStart("2026-12-14"), "2026-12-14");   // monday
  assert.equal(weekStart("2026-12-13"), "2026-12-07");   // sunday belongs to the week before
  assert.equal(weekStart("2026-12-11"), "2026-12-07");
});
t("goals: max 3, trimmed, blanks dropped; toggling done", () => {
  let s = setGoals({}, "2026-12-11", ["  gym 3x ", "", "read", "save 5k", "fourth"]);
  assert.deepEqual(s["2026-12-07"].goals, ["gym 3x", "read", "save 5k"]);
  assert.equal(MAX_GOALS, 3);
  s = toggleGoal(s, "2026-12-12", 1); assert.deepEqual(s["2026-12-07"].done, [1]);
  s = toggleGoal(s, "2026-12-12", 1); assert.deepEqual(s["2026-12-07"].done, []);
  assert.deepEqual(toggleGoal(s, "2026-12-12", 9), s);
});
t("shrinking the list drops stale done marks", () => {
  let s = setGoals({}, "2026-12-11", ["a", "b", "c"]); s = toggleGoal(s, "2026-12-11", 2);
  s = setGoals(s, "2026-12-11", ["a"]);
  assert.deepEqual(s["2026-12-07"].done, []);
});
t("stampReview keeps goals and adds the result", () => {
  let s = setGoals({}, "2026-12-11", ["a"]); s = stampReview(s, "2026-12-07", { total: 12, activeDays: 5, extra: 1 });
  assert.deepEqual(s["2026-12-07"].review, { total: 12, activeDays: 5 }); assert.deepEqual(s["2026-12-07"].goals, ["a"]);
});
t("cleanGoals survives junk", () => { assert.deepEqual(cleanGoals(null), {}); assert.deepEqual(cleanGoals({ bad: 1, "2026-12-07": null }), { "2026-12-07": { goals: [], done: [], review: null } }); });
console.log(`goals.test.mjs — ${n} passed`);
