// The shop: what ◉ coins can buy. Pure logic + catalog; no React, no storage
// calls except through the tiny `store` argument, so it is all unit-tested.
//
// Currency is the existing wallet (achCtl.coins). The shop never mints coins;
// it only asks `spend(n)` and records what it bought.
import { streakInfo } from "./streak.mjs";
import { addDays } from "./ist.mjs";
import { BUNDLES, SKINS, bundleEntries, cleanEquip, ownsSkin, skinKey } from "./skins.mjs";

export const STORAGE_KEY_SHOP = "tasksh.shop.v1";
export const MAX_FREEZES = 5;
export const FREEZE_MIN_STREAK = 3; // a freeze is only spent to save a streak of at least this many days

const SANS = "'Inter', system-ui, sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, monospace";
const ROUND = "ui-rounded, 'SF Pro Rounded', 'Nunito', 'Inter', system-ui, sans-serif";

// ---- button styles: sold separately, work on top of ANY theme -------------
export const BUTTON_STYLES = [
  { id: "flat",    name: "Flat",     blurb: "the default: plain and quiet", price: 0 },
  { id: "pill",    name: "Pill",     blurb: "fully rounded, soft fill",      price: 120 },
  { id: "outline", name: "Outline",  blurb: "thin ring, fills on press",     price: 120 },
  { id: "bevel",   name: "Bevel",    blurb: "hard offset edge that sinks when pressed", price: 180 },
  { id: "glow",    name: "Glow",     blurb: "accent halo that wakes on hover", price: 180 },
  { id: "tab",     name: "Underline", blurb: "no box, just a line that grows", price: 150 },
];

// ---- theme sets: palette + type + shape + button style + a surface finish --
// `deco` is a data-deco attribute on <html>; styles/shop.css draws it.
export const SHOP_THEMES = [
  { id: "synthwave", name: "Synthwave", blurb: "magenta sun, violet night, scanlines", price: 500, btn: "bevel", deco: "scan",
    colors: { bg: "#0C0716", panel: "#150E26", track: "#1F1636", border: "#33224F", text: "#F3E8FF", muted: "#8B76B0", accent: "#FF5FD2", accent2: "#38E8FF", danger: "#FF4D6D", glow: "rgba(255,95,210,0.42)" },
    type: { mono: MONO, ui: MONO }, shape: { card: 2, btn: 2, chip: 2, border: 1, glow: 3 }, ramp: [318, 190] },
  { id: "inkwell", name: "Inkwell", blurb: "bookish serif, warm ink on dark paper", price: 400, btn: "outline", deco: "grain",
    colors: { bg: "#12100D", panel: "#1B1814", track: "#26211B", border: "#3A3228", text: "#F1E9DB", muted: "#9A8C77", accent: "#E8C27A", accent2: "#B5835A", danger: "#D9695F", glow: "rgba(232,194,122,0.28)" },
    type: { mono: MONO, ui: "Georgia, 'Times New Roman', serif" }, shape: { card: 6, btn: 6, chip: 999, border: 1, glow: 0 }, ramp: [38, 24] },
  { id: "arcade", name: "Arcade", blurb: "square pixels, primary colours, no curves", price: 650, btn: "bevel", deco: "pixel",
    colors: { bg: "#08090F", panel: "#10131F", track: "#1A1F33", border: "#2B3358", text: "#EAF0FF", muted: "#7783AD", accent: "#FFD23F", accent2: "#3EC1FF", danger: "#FF4B4B", glow: "rgba(255,210,63,0.40)" },
    type: { mono: MONO, ui: MONO }, shape: { card: 0, btn: 0, chip: 0, border: 2, glow: 2 }, ramp: [48, 200] },
  { id: "glacier", name: "Glacier", blurb: "pale blue, rounded and calm", price: 400, btn: "pill", deco: "none",
    colors: { bg: "#070D14", panel: "#0F1A26", track: "#172636", border: "#223A52", text: "#E6F3FF", muted: "#6E8AA6", accent: "#7CC4FF", accent2: "#B6E3FF", danger: "#FF7B8A", glow: "rgba(124,196,255,0.34)" },
    type: { mono: MONO, ui: SANS }, shape: { card: 18, btn: 999, chip: 999, border: 1, glow: 1 }, ramp: [205, 190] },
  { id: "forge", name: "Forge", blurb: "ember orange on blackened steel", price: 450, btn: "glow", deco: "none",
    colors: { bg: "#0D0907", panel: "#171009", track: "#241910", border: "#3A2616", text: "#F7E9DD", muted: "#9B7B62", accent: "#FF7A2F", accent2: "#FFC15A", danger: "#FF4F4F", glow: "rgba(255,122,47,0.42)" },
    type: { mono: MONO, ui: SANS }, shape: { card: 8, btn: 6, chip: 999, border: 1, glow: 3 }, ramp: [22, 44] },
  { id: "mono", name: "Monochrome", blurb: "greyscale, one thin line under everything", price: 300, btn: "tab", deco: "none",
    colors: { bg: "#0A0A0A", panel: "#141414", track: "#1F1F1F", border: "#2E2E2E", text: "#F2F2F2", muted: "#7A7A7A", accent: "#FFFFFF", accent2: "#BDBDBD", danger: "#E5E5E5", glow: "rgba(255,255,255,0.18)" },
    type: { mono: MONO, ui: MONO }, shape: { card: 0, btn: 0, chip: 0, border: 1, glow: 0 }, ramp: [0, 0] },
  // v95 cosy sets (each passes the contrast rules in themeEngine.mjs)
  { id: "cocoa", name: "Cocoa", blurb: "warm browns, soft cream text, rounded everything", price: 450, btn: "pill", deco: "grain",
    colors: { bg: "#1A120D", panel: "#241913", track: "#30231B", border: "#4A3629", text: "#F4E6D4", muted: "#A58E78", accent: "#E9A66B", accent2: "#D98F7E", danger: "#E57373", glow: "rgba(233,166,107,0.25)" },
    type: { mono: MONO, ui: ROUND }, shape: { card: 16, btn: 14, chip: 999, border: 1, glow: 1 }, ramp: [28, 12] },
  { id: "hollow", name: "Mossy Hollow", blurb: "forest green and lantern yellow", price: 450, btn: "outline", deco: "grain",
    colors: { bg: "#0E1511", panel: "#15201A", track: "#1D2B23", border: "#2F4538", text: "#E3F0E4", muted: "#8AA38F", accent: "#8FD19E", accent2: "#D9C27A", danger: "#E58A8A", glow: "rgba(143,209,158,0.22)" },
    type: { mono: MONO, ui: ROUND }, shape: { card: 14, btn: 12, chip: 999, border: 1, glow: 1 }, ramp: [140, 48] },
  { id: "cherry", name: "Cherry Dusk", blurb: "pink dusk over a violet night", price: 500, btn: "pill", deco: "none",
    colors: { bg: "#140E16", panel: "#1D1520", track: "#291D2D", border: "#43304A", text: "#F7E9F3", muted: "#A98CA3", accent: "#F4A6C8", accent2: "#B9A3F0", danger: "#F28B9B", glow: "rgba(244,166,200,0.22)" },
    type: { mono: MONO, ui: ROUND }, shape: { card: 18, btn: 999, chip: 999, border: 1, glow: 1 }, ramp: [335, 260] },
  { id: "rainy", name: "Rainy Window", blurb: "blue-grey evening, lavender light", price: 450, btn: "outline", deco: "none",
    colors: { bg: "#0D1217", panel: "#151C23", track: "#1E2830", border: "#31404C", text: "#E4EDF3", muted: "#8195A5", accent: "#9CC3D9", accent2: "#C7B6E8", danger: "#E58A94", glow: "rgba(156,195,217,0.2)" },
    type: { mono: MONO, ui: SANS }, shape: { card: 14, btn: 10, chip: 999, border: 1, glow: 1 }, ramp: [200, 265] },
  { id: "fireside", name: "Fireside", blurb: "fireside orange on charred wood", price: 500, btn: "glow", deco: "grain",
    colors: { bg: "#150D0A", panel: "#1F130E", track: "#2B1B14", border: "#4A2E22", text: "#F6E4D6", muted: "#A68672", accent: "#FF9A55", accent2: "#F2C14E", danger: "#F06B5B", glow: "rgba(255,154,85,0.28)" },
    type: { mono: MONO, ui: ROUND }, shape: { card: 12, btn: 10, chip: 999, border: 1, glow: 2 }, ramp: [24, 44] },
];

export const FREEZE_PACKS = [
  { id: "freeze1", name: "Streak freeze", blurb: "buys back one missed day for every streak you have", count: 1, price: 150 },
  { id: "freeze3", name: "Freeze ×3", blurb: "three, a little cheaper", count: 3, price: 400 },
];

export const shopThemeById = (id) => SHOP_THEMES.find((t) => t.id === id) || null;

export function defaultShop() {
  return { v: 1, freezes: 0, owned: [], btn: "", equip: {}, protectedDays: [], log: [] };
}

/** Defensive read: a hand-edited or older value must not crash the shop. */
export function normalizeShop(raw) {
  const d = defaultShop();
  if (!raw || typeof raw !== "object") return d;
  return {
    v: 1,
    freezes: Math.max(0, Math.min(MAX_FREEZES, Math.floor(Number(raw.freezes) || 0))),
    owned: Array.isArray(raw.owned) ? [...new Set(raw.owned.filter((x) => typeof x === "string"))] : [],
    btn: typeof raw.btn === "string" ? raw.btn : "",
    equip: cleanEquip(raw.equip),
    protectedDays: Array.isArray(raw.protectedDays) ? raw.protectedDays.filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).slice(-120) : [],
    log: Array.isArray(raw.log) ? raw.log.slice(-40) : [],
  };
}

export const ownsTheme = (shop, id) => shop.owned.includes("theme:" + id);
export const ownsButton = (shop, id) => id === "flat" || shop.owned.includes("btn:" + id);

/** What would buying this do? { ok, reason?, cost } -- never mutates. */
export function canBuy(shop, coins, item) {
  if (!item) return { ok: false, reason: "no such item", cost: 0 };
  const cost = item.price;
  if (item.kind === "freeze") {
    if (shop.freezes + item.count > MAX_FREEZES) return { ok: false, reason: `you can hold ${MAX_FREEZES} at most`, cost };
  } else if (item.kind === "theme") {
    if (ownsTheme(shop, item.id)) return { ok: false, reason: "already yours", cost };
  } else if (item.kind === "btn") {
    if (ownsButton(shop, item.id)) return { ok: false, reason: "already yours", cost };
  } else if (item.kind === "skin") {
    if (ownsSkin(shop, item.slot, item.id)) return { ok: false, reason: "already yours", cost };
  } else if (item.kind === "bundle") {
    if (!bundleEntries(shop, item).length) return { ok: false, reason: "you own all of it", cost };
  }
  if (coins < cost) return { ok: false, reason: `need ${cost - coins} more ◉`, cost };
  return { ok: true, cost };
}

/** Returns { shop, cost } after buying, or { error }. The caller spends the coins. */
export function buy(shop, coins, item, nowMs = Date.now()) {
  const chk = canBuy(shop, coins, item);
  if (!chk.ok) return { error: chk.reason };
  const next = { ...shop, owned: [...shop.owned], log: [...shop.log, { at: nowMs, id: item.id, cost: item.price }].slice(-40) };
  if (item.kind === "freeze") next.freezes = shop.freezes + item.count;
  else if (item.kind === "theme") next.owned.push("theme:" + item.id);
  else if (item.kind === "btn") { next.owned.push("btn:" + item.id); }
  else if (item.kind === "skin") { next.owned.push(skinKey(item.slot, item.id)); next.equip = { ...shop.equip, [item.slot]: item.id }; }
  else if (item.kind === "bundle") {
    next.owned.push(...bundleEntries(shop, item));
    next.equip = { ...shop.equip, ...item.parts };      // wear the whole set straight away
  }
  return { shop: next, cost: item.price };
}

export function catalog() {
  return [
    ...FREEZE_PACKS.map((p) => ({ ...p, kind: "freeze" })),
    ...SHOP_THEMES.map((t) => ({ ...t, kind: "theme" })),
    ...BUTTON_STYLES.filter((b) => b.price > 0).map((b) => ({ ...b, kind: "btn" })),
    ...SKINS.filter((x) => x.price > 0).map((x) => ({ ...x, kind: "skin" })),
    ...BUNDLES.map((b) => ({ ...b, kind: "bundle" })),
  ];
}

/** The morning-after rule. Called once per day-rollover (and at boot).
 *
 *  If yesterday was missed by an item whose streak stood at >= FREEZE_MIN_STREAK
 *  on the day before, and a freeze is in the bag, spend one to protect that day
 *  for every streak at once. Returns { shop, spent: bool, saved: [labels] }.
 *  `items` = [{ label, history }]; `today` is the app's own day (03:00 rollover). */
export function settleFreeze(shop, items, today) {
  const y = addDays(today, -1);
  if (shop.freezes <= 0 || shop.protectedDays.includes(y)) return { shop, spent: false, saved: [] };
  const dayBefore = addDays(today, -2);
  const saved = [];
  for (const it of items || []) {
    const h = it && it.history;
    if (!Array.isArray(h) || h.includes(y) || h.includes(today)) continue;   // done anyway
    if (!h.includes(dayBefore)) continue;                                      // streak was already over
    // streak as it stood the morning of `y`, i.e. anchored at the day before
    const s = streakInfo(h, y, shop.protectedDays).streak;
    if (s >= FREEZE_MIN_STREAK) saved.push(it.label || "a streak");
  }
  if (!saved.length) return { shop, spent: false, saved: [] };
  return {
    shop: { ...shop, freezes: shop.freezes - 1, protectedDays: [...shop.protectedDays, y].slice(-120), log: [...shop.log, { at: Date.now(), id: "freeze-used", day: y }].slice(-40) },
    spent: true, saved,
  };
}
