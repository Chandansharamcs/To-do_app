import assert from "node:assert/strict";
import { niceScale, scaleLinear, linePath, areaPath, heatLevels, monthMarks, compact } from "./src/lib/chartmath.mjs";
import { buildReview } from "./src/lib/review.mjs";

let n = 0; const t = (name, fn) => { fn(); n++; console.log("  ✓", name); };

t("niceScale gives round steps that cover the max", () => {
  for (const m of [0, 1, 3, 7, 13, 47, 120, 999, 1234]) {
    const s = niceScale(m, 4);
    assert.ok(s.max >= Math.max(1, m), `${m}`);
    assert.equal(s.ticks[0], 0); assert.equal(s.ticks[s.ticks.length - 1], s.max);
    assert.ok(s.ticks.length <= 8, `${m}: ${s.ticks}`);
  }
  assert.deepEqual(niceScale(7, 3).ticks, [0, 5, 10]);
});
t("scaleLinear maps and survives a flat domain", () => {
  const f = scaleLinear(0, 10, 100, 0);
  assert.equal(f(0), 100); assert.equal(f(10), 0); assert.equal(f(5), 50);
  assert.equal(scaleLinear(3, 3, 7, 9)(3), 7);
});
t("paths", () => {
  assert.equal(linePath([[0, 1], [2, 3]]), "M0.0 1.0 L2.0 3.0");
  assert.match(areaPath([[0, 1], [2, 3]], 10), /Z$/);
  assert.equal(areaPath([], 10), "");
});
t("heatLevels: zero stays zero, one outlier cannot flatten the rest", () => {
  const lv = heatLevels([0, 1, 2, 3, 4, 5, 6, 7, 100]);
  assert.equal(lv[0], 0);
  assert.ok(lv[8] === 4 && lv[1] >= 1);
  assert.ok(new Set(lv.slice(1, 8)).size >= 3);          // fraction-of-max would give them all level 1
  assert.deepEqual(heatLevels([0, 0]), [0, 0]);
});
t("monthMarks labels month starts without crowding", () => {
  const cols = []; let d = new Date(Date.UTC(2026, 0, 5));
  for (let w = 0; w < 12; w++) { const col = []; for (let i = 0; i < 7; i++) { col.push(d.toISOString().slice(0, 10)); d = new Date(d.getTime() + 864e5); } cols.push(col); }
  const m = monthMarks(cols, ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]);
  assert.equal(m[0].label, "jan"); assert.ok(m.length >= 3);
  for (let i = 1; i < m.length; i++) assert.ok(m[i].col - m[i - 1].col >= 3);
});
t("compact", () => { assert.equal(compact(950), "950"); assert.equal(compact(1200), "1.2k"); });
t("review trend: 8 weeks, oldest first, last = this week", () => {
  const today = "2026-12-10";
  const hist = ["2026-12-10", "2026-12-09", "2026-12-02", "2026-10-20"];
  const r = buildReview([{ label: "x", history: hist }], today);
  assert.equal(r.trend.length, 8);
  assert.equal(r.trend[7].count, r.total);
  assert.equal(r.trend[6].count, 1);
  assert.equal(r.trend.reduce((a, w) => a + w.count, 0), 4);   // 10-20 is exactly 51 days back, inside 8 weeks (56d)
  assert.equal(r.avgPerDay, Math.round((r.total / 7) * 10) / 10);
});
console.log(`chartmath.test.mjs — ${n} passed`);
