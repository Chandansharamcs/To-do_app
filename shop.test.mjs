// shop.test.mjs -- src/lib/shop.mjs
import assert from "node:assert/strict";
import * as S from "./src/lib/shop.mjs";
import { addDays } from "./src/lib/ist.mjs";
import { streakInfo } from "./src/lib/streak.mjs";
let pass = 0;
const t = (n, f) => { try { f(); pass++; console.log("  ✓", n); } catch (e) { console.log("  ✗", n, "\n     ", e.message); process.exitCode = 1; } };
const item = (id) => S.catalog().find((c) => c.id === id);
const TODAY = "2026-12-11";
const run = (n) => Array.from({ length: n }, (_, i) => addDays(TODAY, -2 - i));      // done every day up to the day before yesterday

t("catalog ids are unique and every theme is complete", () => {
  const ids = S.catalog().map((c) => c.id); assert.equal(new Set(ids).size, ids.length);
  for (const th of S.SHOP_THEMES) {
    for (const k of ["bg", "panel", "track", "border", "text", "muted", "accent", "accent2", "danger", "glow"]) assert.ok(th.colors[k], th.id + "." + k);
    assert.ok(th.type.mono && th.type.ui && th.shape && th.ramp && th.price > 0);
    assert.ok(S.BUTTON_STYLES.some((b) => b.id === th.btn), th.id + " names a real button style");
  }
});
t("text stays readable on every theme's background", () => {
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const th of S.SHOP_THEMES) {
    assert.ok(ratio(th.colors.text, th.colors.bg) >= 7, th.id + " text/bg");
    assert.ok(ratio(th.colors.accent, th.colors.bg) >= 4.5, th.id + " accent/bg");
    assert.ok(ratio(th.colors.muted, th.colors.bg) >= 3, th.id + " muted/bg");
  }
});
t("normalizeShop survives garbage", () => {
  assert.deepEqual(S.normalizeShop(null), S.defaultShop());
  const s = S.normalizeShop({ freezes: 99, owned: ["theme:a", 4, "theme:a"], protectedDays: ["x", "2026-01-01"] });
  assert.deepEqual([s.freezes, s.owned, s.protectedDays], [S.MAX_FREEZES, ["theme:a"], ["2026-01-01"]]);
});
t("buying checks coins and ownership, and never mutates", () => {
  const shop = S.defaultShop(); const frozen = JSON.stringify(shop);
  assert.match(S.buy(shop, 10, item("synthwave")).error, /need 490/);
  const r = S.buy(shop, 500, item("synthwave"));
  assert.equal(r.cost, 500); assert.ok(S.ownsTheme(r.shop, "synthwave"));
  assert.equal(JSON.stringify(shop), frozen);
  assert.equal(S.buy(r.shop, 999, item("synthwave")).error, "already yours");
});
t("freezes stack up to the cap", () => {
  let shop = S.defaultShop();
  shop = S.buy(shop, 999, item("freeze3")).shop; assert.equal(shop.freezes, 3);
  shop = S.buy(shop, 999, item("freeze1")).shop; shop = S.buy(shop, 999, item("freeze1")).shop;
  assert.equal(shop.freezes, 5);
  assert.match(S.buy(shop, 999, item("freeze1")).error, /at most/);
});
t("button styles: flat is free, others are bought", () => {
  const shop = S.defaultShop();
  assert.ok(S.ownsButton(shop, "flat")); assert.ok(!S.ownsButton(shop, "pill"));
  assert.ok(S.ownsButton(S.buy(shop, 999, item("pill")).shop, "pill"));
});
t("settleFreeze spends one freeze to save a real streak", () => {
  const shop = { ...S.defaultShop(), freezes: 2 };
  const r = S.settleFreeze(shop, [{ label: "gym", history: run(10) }], TODAY);
  assert.ok(r.spent); assert.equal(r.shop.freezes, 1); assert.deepEqual(r.shop.protectedDays, [addDays(TODAY, -1)]);
  assert.deepEqual(r.saved, ["gym"]);
  assert.equal(streakInfo(run(10), TODAY, r.shop.protectedDays).streak, 10);       // and the streak really survives
});
t("it does not fire twice for the same day, nor with no freezes", () => {
  const shop = { ...S.defaultShop(), freezes: 2 };
  const once = S.settleFreeze(shop, [{ history: run(10) }], TODAY).shop;
  assert.equal(S.settleFreeze(once, [{ history: run(10) }], TODAY).spent, false);
  assert.equal(S.settleFreeze(S.defaultShop(), [{ history: run(10) }], TODAY).spent, false);
});
t("it ignores short streaks, finished days and streaks that were already dead", () => {
  const shop = { ...S.defaultShop(), freezes: 1 };
  assert.equal(S.settleFreeze(shop, [{ history: run(2) }], TODAY).spent, false);                       // streak of 2
  assert.equal(S.settleFreeze(shop, [{ history: [addDays(TODAY, -1), ...run(10)] }], TODAY).spent, false); // yesterday was done
  assert.equal(S.settleFreeze(shop, [{ history: run(10).slice(3) }], TODAY).spent, false);               // already broken before yesterday
});
console.log(`  shop.test.mjs — ${pass} passed`);
