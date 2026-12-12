import assert from "node:assert/strict";
import { appendLog, cleanLog, summarise, MAX_LOG } from "./src/lib/coinlog.mjs";
let n = 0; const t = (name, fn) => { fn(); n++; console.log("  ✓", name); };
t("append ignores zero/NaN and caps length", () => {
  let l = appendLog([], { t: 1, n: 0 }); l = appendLog(l, { t: 2, n: NaN });
  assert.equal(l.length, 0);
  for (let i = 1; i <= MAX_LOG + 20; i++) l = appendLog(l, { t: i, n: 1 });
  assert.equal(l.length, MAX_LOG); assert.equal(l[l.length - 1].t, MAX_LOG + 20);
});
t("cleanLog drops junk and trims text", () => {
  assert.deepEqual(cleanLog([null, { t: 1, n: 5, why: "x".repeat(99) }, { t: "a", n: 1 }]).map((e) => e.why.length), [40]);
});
t("summarise splits earned and spent since a cutoff", () => {
  const l = [{ t: 1, n: 50 }, { t: 5, n: 20 }, { t: 6, n: -150 }];
  assert.deepEqual(summarise(l, 5), { earned: 20, spent: 150 });
});
console.log(`coinlog.test.mjs — ${n} passed`);
