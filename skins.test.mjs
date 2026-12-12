import assert from "node:assert/strict";
import { SKINS, SLOTS, BUNDLES, DEFAULT_EQUIP, resolveSkins, cleanEquip, bundleEntries, bundleValue, skinOf, ownsSkin, skinKey } from "./src/lib/skins.mjs";
import { SHOP_THEMES, defaultShop, normalizeShop, canBuy, buy, catalog } from "./src/lib/shop.mjs";
import { readFileSync } from "node:fs";
import { validateTheme } from "./src/lib/themeEngine.mjs";
let n = 0; const t = (name, fn) => { fn(); n++; console.log("  ✓", name); };

t("every slot has exactly one free default and it matches DEFAULT_EQUIP", () => {
  for (const slot of SLOTS) {
    const def = skinOf(slot, DEFAULT_EQUIP[slot]);
    assert.ok(def && def.price === 0, slot);
    assert.ok(SKINS.filter((s) => s.slot === slot).length >= 4, `${slot} has too few options`);
  }
  assert.equal(new Set(SKINS.map((s) => s.slot + ":" + s.id)).size, SKINS.length, "duplicate skin id");
});
t("the cosy themes are complete and readable", () => {
  for (const id of ["cocoa", "hollow", "cherry", "rainy", "fireside"]) {
    const th = SHOP_THEMES.find((x) => x.id === id);
    assert.ok(th, id);
    const v = validateTheme({ ...th });
    assert.ok(v.ok, `${id}: ${v.problems.join("; ")}`);
  }
});
t("shop theme ids never collide with the level-unlock themes (a collision silently falls back to the default)", () => {
  const src = readFileSync(new URL("./src/themes.jsx", import.meta.url), "utf8");
  const a = src.indexOf("const THEMES = ["), b = src.indexOf("\n];", a);
  const levelIds = [...src.slice(a, b).matchAll(/\n    id: "([a-z0-9-]+)"/g)].map((m) => m[1]);
  assert.ok(levelIds.length >= 9);
  for (const t of SHOP_THEMES) assert.ok(!levelIds.includes(t.id), `shop theme "${t.id}" collides with a level theme`);
});
t("buying a skin takes coins once, equips it and cannot be repeated", () => {
  const item = catalog().find((x) => x.kind === "skin" && x.slot === "scene" && x.id === "rain");
  assert.equal(canBuy(defaultShop(), 10, item).ok, false);
  const r = buy(defaultShop(), 500, item, 1);
  assert.equal(r.shop.equip.scene, "rain");
  assert.ok(r.shop.owned.includes(skinKey("scene", "rain")));
  assert.equal(canBuy(r.shop, 500, item).ok, false);
});
t("free skins need no purchase and resolve", () => {
  assert.deepEqual(resolveSkins(defaultShop()), DEFAULT_EQUIP);
  assert.ok(ownsSkin(defaultShop(), "card", "classic"));
});
t("an equipped skin that is not owned falls back to the default", () => {
  const s = normalizeShop({ equip: { scene: "aurora", card: "classic", nav: "nope", bogus: "x" } });
  const r = resolveSkins(s);
  assert.equal(r.scene, "none");      // not owned
  assert.equal(r.card, "classic");    // free, so allowed
  assert.equal(r.nav, DEFAULT_EQUIP.nav);
  assert.deepEqual(Object.keys(s.equip).sort(), ["card", "scene"]);
});
t("bundles: cheaper than the parts, grant everything, equip everything, skip what you own", () => {
  const themePrice = (b) => SHOP_THEMES.find((x) => x.id === b.theme).price;
  for (const b of BUNDLES) {
    assert.ok(SHOP_THEMES.some((x) => x.id === b.theme), `${b.id}: unknown theme`);
    for (const [slot, id] of Object.entries(b.parts)) assert.ok(skinOf(slot, id), `${b.id}: ${slot}:${id}`);
    assert.ok(b.price < bundleValue(b, themePrice(b)), `${b.id} is not a saving`);
  }
  const b = catalog().find((x) => x.kind === "bundle" && x.id === "cabin");
  const r = buy(defaultShop(), 5000, b, 1);
  assert.ok(r.shop.owned.includes("theme:cocoa") && r.shop.owned.includes(skinKey("card", "stitched")));
  assert.equal(r.shop.equip.scene, "embers");
  assert.equal(bundleEntries(r.shop, b).length, 0);
  assert.equal(canBuy(r.shop, 5000, b).ok, false);
});
t("catalog has every priced skin and every bundle", () => {
  const c = catalog();
  assert.equal(c.filter((x) => x.kind === "skin").length, SKINS.filter((s) => s.price > 0).length);
  assert.equal(c.filter((x) => x.kind === "bundle").length, BUNDLES.length);
});
t("cleanEquip survives junk", () => { assert.deepEqual(cleanEquip(null), {}); assert.deepEqual(cleanEquip({ card: 5 }), {}); });
console.log(`skins.test.mjs — ${n} passed`);
