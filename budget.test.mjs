import assert from "node:assert/strict";
import { budgetStatus, cleanBudgets, ALL_KEY } from "./src/lib/budget.mjs";
let n = 0; const t = (name, fn) => { fn(); n++; console.log("  ✓", name); };
const sum = (o) => ({ total: 0, byCat: {}, elapsed: 10, span: 30, isCurrent: true, ...o });

t("cleanBudgets keeps only positive numbers", () => {
  assert.deepEqual(cleanBudgets({ food: "5000", bad: -1, x: "abc", y: 0, z: 12.6 }), { food: 5000, z: 13 });
  assert.deepEqual(cleanBudgets(null), {});
});
t("states: ok, warn, pace, over", () => {
  const s = sum({ total: 0, byCat: { a: 1000, b: 8500, c: 4000, d: 12000 } });
  const r = Object.fromEntries(budgetStatus(s, { a: 10000, b: 10000, c: 10000, d: 10000 }).map((x) => [x.key, x]));
  assert.equal(r.a.state, "ok");        // 10% spent, projected 3000
  assert.equal(r.b.state, "pace");
  assert.equal(r.c.state, "pace");      // 40% in a third of the month -> projected 12000 > 10000
  assert.equal(r.d.state, "over");
  assert.equal(r.c.projected, 12000);
  assert.equal(r.d.left, -2000);
});
t("past months have no projection", () => {
  const r = budgetStatus(sum({ isCurrent: false, span: 30, elapsed: 30, byCat: { a: 9000 } }), { a: 10000 })[0];
  assert.equal(r.projected, 9000); assert.equal(r.state, "warn");
});
t("overall budget is listed first", () => {
  const r = budgetStatus(sum({ total: 500, byCat: { a: 500 } }), { a: 1000, [ALL_KEY]: 5000 });
  assert.equal(r[0].key, ALL_KEY); assert.equal(r.length, 2);
});
console.log(`budget.test.mjs — ${n} passed`);
