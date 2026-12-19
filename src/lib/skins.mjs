// Skins (v95): the parts of the app's chrome you can swap, each bought separately.
// Pure data + rules; styles/skins.css draws them from <html data-card/nav/head/scene/boot>.
//
// Slots: card (every panel), nav (the tab bar), head (the title bar),
//        scene (animated SVG ambience over the app), boot (launch animation).
// Every slot has a free default, so nothing is ever "unset".

export const SLOTS = ["card", "nav", "head", "scene", "boot", "widget"];
export const SLOT_LABEL = { card: "cards", nav: "nav bars", head: "headers", scene: "scenes", boot: "boot screens", widget: "widgets" };
export const DEFAULT_EQUIP = { card: "fresh", nav: "fresh", head: "fresh", scene: "none", boot: "off", widget: "terminal" };

export const SKINS = [
  { slot: "widget", id: "terminal", name: "Pixel terminal", blurb: "dark screen, square frame and mint pixels", price: 0 },
  { slot: "widget", id: "amber", name: "Amber monitor", blurb: "warm amber on a dark pixel display", price: 180 },
  { slot: "widget", id: "violet", name: "Violet arcade", blurb: "violet pixel frame on midnight", price: 220 },
  { slot: "widget", id: "phosphor", name: "Monochrome", blurb: "white phosphor and charcoal pixels", price: 160 },
  // cards
  { slot: "card", id: "fresh",    name: "Fresh",     blurb: "the new default: soft corners, hairline glow", price: 0 },
  { slot: "card", id: "classic",  name: "Classic",   blurb: "the original flat look", price: 0 },
  { slot: "card", id: "paper",    name: "Paper",     blurb: "warm, lifted, a little soft shadow", price: 160 },
  { slot: "card", id: "glass",    name: "Glass",     blurb: "frosted panes over the background", price: 220 },
  { slot: "card", id: "stitched", name: "Stitched",  blurb: "dashed stitching, like a patch of cloth", price: 200 },
  { slot: "card", id: "bracket",  name: "Brackets",  blurb: "terminal corner brackets, no box", price: 200 },
  { slot: "card", id: "pixel",    name: "Pixel frame", blurb: "chunky stepped corners", price: 240 },
  // nav bars
  { slot: "nav", id: "fresh",   name: "Fresh dock", blurb: "the new default: frosted dock", price: 0 },
  { slot: "nav", id: "classic", name: "Classic",    blurb: "the original tab bar", price: 0 },
  { slot: "nav", id: "pebble",  name: "Pebble",     blurb: "round, cosy buttons that float", price: 180 },
  { slot: "nav", id: "tmux",    name: "Statusline", blurb: "flat tmux-style bar, active tab inverted", price: 200 },
  { slot: "nav", id: "led",     name: "LED",        blurb: "icons only, a glowing pip under the active one", price: 180 },
  { slot: "nav", id: "ticket",  name: "Ticket",     blurb: "tabs like torn ticket stubs", price: 220 },
  // headers
  { slot: "head", id: "fresh",   name: "Prompt",     blurb: "the new default: a shell prompt with a live caret", price: 0 },
  { slot: "head", id: "classic", name: "Classic",    blurb: "the original title bar", price: 0 },
  { slot: "head", id: "ribbon",  name: "Ribbon",     blurb: "a stitched ribbon banner across the top", price: 180 },
  { slot: "head", id: "banner",  name: "Box banner", blurb: "double-line box-drawing frame", price: 200 },
  { slot: "head", id: "status",  name: "Status bar", blurb: "tmux-style accent strip", price: 160 },
  { slot: "head", id: "marquee", name: "Marquee",    blurb: "the title scrolls past like a terminal ticker", price: 240 },
  // scenes (animated SVG over the app)
  { slot: "scene", id: "none",      name: "None",       blurb: "nothing moving", price: 0 },
  { slot: "scene", id: "rain",      name: "Rain",       blurb: "rain on a window at night", price: 220 },
  { slot: "scene", id: "fireflies", name: "Fireflies",  blurb: "slow golden lights drifting up", price: 220 },
  { slot: "scene", id: "embers",    name: "Fireplace",  blurb: "embers rising, a warm glow below", price: 260 },
  { slot: "scene", id: "stars",     name: "Night sky",  blurb: "twinkling stars, now and then a shooting one", price: 200 },
  { slot: "scene", id: "petals",    name: "Petals",     blurb: "cherry petals tumbling past", price: 240 },
  { slot: "scene", id: "matrix",    name: "Code rain",  blurb: "green characters falling in columns", price: 260 },
  { slot: "scene", id: "aurora",    name: "Aurora",     blurb: "slow colour curtains behind everything", price: 300 },
  // boot screens
  { slot: "boot", id: "off",   name: "Off",        blurb: "straight into the app", price: 0 },
  { slot: "boot", id: "quick", name: "Quick",      blurb: "one typed line, under a second", price: 80 },
  { slot: "boot", id: "bios",  name: "BIOS",       blurb: "power-on self test, line by line", price: 150 },
  { slot: "boot", id: "cozy",  name: "Tea time",   blurb: "kettle on, plants watered, ready", price: 150 },
  { slot: "boot", id: "login", name: "Login",      blurb: "last login, welcome back", price: 150 },
];

// cosy sets: a theme + parts, cheaper than buying each. `theme` ids live in shop.mjs.
export const BUNDLES = [
  { id: "cabin", name: "Cosy Cabin", blurb: "cocoa browns, a stitched patchwork, a fireplace", price: 900,
    theme: "cocoa", parts: { card: "stitched", nav: "pebble", head: "ribbon", scene: "embers", boot: "cozy" } },
  { id: "rainynight", name: "Rainy Night", blurb: "blue-grey glass, rain on the window, statusline", price: 850,
    theme: "rainy", parts: { card: "glass", nav: "tmux", head: "status", scene: "rain", boot: "bios" } },
  { id: "garden", name: "Sakura Garden", blurb: "pink dusk, paper cards, falling petals", price: 900,
    theme: "cherry", parts: { card: "paper", nav: "led", head: "ribbon", scene: "petals", boot: "login" } },
  { id: "hearth", name: "Hearth & Moss", blurb: "forest green, brackets, fireflies", price: 850,
    theme: "hollow", parts: { card: "bracket", nav: "ticket", head: "banner", scene: "fireflies", boot: "cozy" } },
];

export const skinOf = (slot, id) => SKINS.find((s) => s.slot === slot && s.id === id) || null;
export const bundleOf = (id) => BUNDLES.find((b) => b.id === id) || null;
export const skinKey = (slot, id) => `skin:${slot}:${id}`;
export const ownsSkin = (shop, slot, id) => { const s = skinOf(slot, id); return !!s && (s.price === 0 || shop.owned.includes(skinKey(slot, id))); };

/** keep only slot -> known id pairs. Ownership is decided by resolveSkins(),
 *  which is the only thing the app reads -- this just drops junk. */
export function cleanEquip(raw) {
  const out = {};
  if (raw && typeof raw === "object") for (const slot of SLOTS) if (skinOf(slot, raw[slot])) out[slot] = raw[slot];
  return out;
}

/** what the app should actually show: equipped AND owned, else the slot's default */
export function resolveSkins(shop) {
  const eq = (shop && shop.equip) || {};
  const out = {};
  for (const slot of SLOTS) out[slot] = eq[slot] && ownsSkin(shop, slot, eq[slot]) ? eq[slot] : DEFAULT_EQUIP[slot];
  return out;
}

/** the entries a bundle adds to `owned` (theme + each part), skipping what is already owned */
export function bundleEntries(shop, bundle) {
  const all = [`theme:${bundle.theme}`, ...Object.entries(bundle.parts).map(([slot, id]) => skinKey(slot, id))];
  return all.filter((k) => !shop.owned.includes(k));
}
/** what you would pay for the parts one by one (to show the saving) */
export function bundleValue(bundle, themePrice) {
  return themePrice + Object.entries(bundle.parts).reduce((n, [slot, id]) => n + ((skinOf(slot, id) || {}).price || 0), 0);
}
