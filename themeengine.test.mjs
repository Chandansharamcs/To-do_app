import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { contrastRatio, mix, validateTheme, resolveTheme, availableThemes, themeVars, chartPalette, REQUIRED_COLORS } from "./src/lib/themeEngine.mjs";
import { SHOP_THEMES } from "./src/lib/shop.mjs";

let n = 0; const t = (name, fn) => { fn(); n++; console.log("  ✓", name); };

// the level-unlock table lives in themes.jsx; evaluate just that array literal
const src = readFileSync(new URL("./src/themes.jsx", import.meta.url), "utf8");
const a = src.indexOf("const THEMES = ["), b = src.indexOf("\n];", a);
const THEMES = vm.runInNewContext(src.slice(a + "const THEMES = ".length, b + 2));
const SHOP = SHOP_THEMES.map((x) => ({ ...x, unlockLevel: 0, shop: true }));
const ALL = [...THEMES, ...SHOP];

t("contrast maths matches known values", () => {
  assert.equal(Math.round(contrastRatio("#000000", "#ffffff")), 21);
  assert.equal(contrastRatio("#777777", "#777777"), 1);
  assert.equal(mix("#000000", "#ffffff", 0.5), "#808080");
  assert.equal(mix("not-a-colour", "#ffffff", 0.5), "not-a-colour");
});
t("every theme (level + shop) is complete and readable", () => {
  assert.ok(ALL.length >= 12);
  for (const th of ALL) {
    const v = validateTheme(th);
    assert.ok(v.ok, `${th.id}: ${v.problems.join("; ")}`);
  }
});
t("validateTheme reports what is wrong", () => {
  const bad = { id: "x", colors: { bg: "#111111", text: "#222222" } };
  const v = validateTheme(bad);
  assert.equal(v.ok, false);
  assert.ok(v.problems.some((p) => p.includes("missing colour: accent")));
  assert.ok(v.problems.some((p) => p.includes("text on bg")));
});
t("resolveTheme: ok, unknown, locked, not-owned", () => {
  const top = THEMES.find((x) => x.unlockLevel > 5);
  assert.equal(resolveTheme({ requestedId: "terminal", level: 1, all: ALL }).reason, "ok");
  assert.equal(resolveTheme({ requestedId: "nope", level: 1, all: ALL }).theme.id, "terminal");
  const locked = resolveTheme({ requestedId: top.id, level: 1, all: ALL });
  assert.equal(locked.reason, "locked"); assert.equal(locked.theme.id, "terminal");
  assert.equal(resolveTheme({ requestedId: top.id, level: top.unlockLevel, all: ALL }).theme.id, top.id);
  assert.equal(resolveTheme({ requestedId: "synthwave", level: 99, ownedShopIds: [], all: ALL }).reason, "not-owned");
  assert.equal(resolveTheme({ requestedId: "synthwave", level: 1, ownedShopIds: ["synthwave"], all: ALL }).theme.id, "synthwave");
});
t("availableThemes gates by level and ownership", () => {
  const l1 = availableThemes({ level: 1, all: ALL }).map((x) => x.id);
  assert.ok(l1.includes("terminal") && !l1.includes("synthwave"));
  assert.ok(availableThemes({ level: 1, ownedShopIds: ["synthwave"], all: ALL }).some((x) => x.id === "synthwave"));
});
t("themeVars covers palette, shape and derived chart colours", () => {
  const v = themeVars(THEMES[0]);
  for (const k of REQUIRED_COLORS) assert.ok(v["--" + k], k);
  for (let i = 1; i <= 6; i++) assert.match(v["--chart-" + i], /^#[0-9a-f]{6}$/i);
  for (let i = 0; i <= 4; i++) assert.match(v["--heat-" + i], /^#[0-9a-f]{6}$/i);
  assert.match(v["--r-card"], /px$/);
});
t("heat ramp gets brighter toward the accent for every theme", () => {
  for (const th of ALL) {
    const h = chartPalette(th.colors).heat;
    const l = h.map((c) => contrastRatio(c, th.colors.bg));
    assert.ok(l[4] > l[0], th.id);
  }
});
console.log(`themeengine.test.mjs — ${n} passed`);
