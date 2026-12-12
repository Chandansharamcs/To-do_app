import assert from "node:assert/strict";
import { addFocus, focusDays, cleanFocus } from "./src/lib/focus.mjs";
let n = 0; const t = (name, fn) => { fn(); n++; console.log("  ✓", name); };
t("addFocus accumulates per day and ignores junk", () => {
  let l = addFocus({}, "2026-12-11", 25); l = addFocus(l, "2026-12-11", 25); l = addFocus(l, "2026-12-10", 0); l = addFocus(l, "2026-12-10", NaN);
  assert.deepEqual(l, { "2026-12-11": 50 });
});
t("cleanFocus drops bad keys and values", () => {
  assert.deepEqual(cleanFocus({ "2026-12-11": "30", x: 5, "2026-12-10": -4, "2026-12-09": 99999 }), { "2026-12-11": 30 });
});
t("focusDays is oldest-first and zero-filled", () => {
  const d = focusDays({ "2026-12-11": 50, "2026-12-09": 25 }, "2026-12-11", 4);
  assert.deepEqual(d.map((x) => x.minutes), [0, 25, 0, 50]);
  assert.equal(d[0].date, "2026-12-08");
});
t("prunes to 120 days", () => {
  let l = {}; for (let i = 0; i < 130; i++) l = addFocus(l, `2026-${String(1 + Math.floor(i / 28)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`, 10);
  assert.equal(Object.keys(l).length, 120);
});
console.log(`focus.test.mjs — ${n} passed`);
