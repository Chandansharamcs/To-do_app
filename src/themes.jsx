import { availableThemes, resolveTheme, themeVars } from "./lib/themeEngine.mjs";
import { useState, useMemo, useEffect } from "react";
import { getISTParts } from "./core.jsx";
import { setThemeRamp } from "./quest.jsx";
import { SHOP_THEMES, STORAGE_KEY_SHOP, normalizeShop, ownsButton } from "./lib/shop.mjs";
import { readJSON } from "./lib/store.mjs";


// ============================================================
// THEME ENGINE (v22)
//
// Every colour, glow and ambient parameter in the app resolves through this
// one table. Adding a theme means adding an entry here -- no component needs
// to change, because everything reads CSS custom properties that this engine
// writes onto :root.
//
// Design constraint carried over from DESIGN.md: this app is flat terminal /
// Conky, NOT glassmorphism. Themes vary hue and glow only; they never
// introduce frosted panels or card shadows.
//
// Unlock levels are tuned against the v22 XP curve (level 20 ~= 103 days of
// steady use), so every theme here is realistically reachable.
// ============================================================

const THEMES = [
  {
    id: "terminal",
    name: "Terminal",
    blurb: "where it all started",
    unlockLevel: 1,
    colors: {
      bg: "#0B0D10", panel: "#14171C", track: "#1E2228", border: "#23272E",
      text: "#E7EAEE", muted: "#6B7280",
      accent: "#5EEAD4", accent2: "#F5A623", danger: "#F0576B",
      glow: "rgba(94,234,212,0.35)",
    },
    type: { mono: "'JetBrains Mono', ui-monospace, monospace", ui: "'Inter', system-ui, sans-serif" },
    shape: { card: 10, btn: 8, chip: 999, border: 1, glow: 0 },
    ramp: [352, 171],
  },
  {
    id: "moss",
    name: "Moss",
    blurb: "quiet green, like a forest floor",
    unlockLevel: 10,
    colors: {
      bg: "#080D0A", panel: "#111814", track: "#19231D", border: "#1F2C25",
      text: "#E4EDE7", muted: "#67796F",
      accent: "#7EE787", accent2: "#D9C36B", danger: "#E8737A",
      glow: "rgba(126,231,135,0.32)",
    },
    type: { mono: "'JetBrains Mono', ui-monospace, monospace", ui: "'Inter', system-ui, sans-serif" },
    shape: { card: 12, btn: 10, chip: 999, border: 1, glow: 0 },
    ramp: [28, 150],
  },
  {
    id: "dusk",
    name: "Dusk",
    blurb: "the hour after sunset",
    unlockLevel: 15,
    colors: {
      bg: "#0D0912", panel: "#171122", track: "#20182E", border: "#2A2038",
      text: "#EDE7F2", muted: "#7A6E88",
      accent: "#C79BFF", accent2: "#FF9E6B", danger: "#FF6B8A",
      glow: "rgba(199,155,255,0.38)",
    },
    type: { mono: "'JetBrains Mono', ui-monospace, monospace", ui: "Georgia, 'Times New Roman', serif" },
    shape: { card: 14, btn: 12, chip: 999, border: 1, glow: 1 },
    ramp: [330, 255],
  },
  {
    id: "abyss",
    name: "Abyss",
    blurb: "deep water, far from the surface",
    unlockLevel: 25,
    colors: {
      bg: "#050A12", panel: "#0D1520", track: "#141F2C", border: "#1B2938",
      text: "#DFEAF5", muted: "#5F7286",
      accent: "#4FC3F7", accent2: "#5EEAD4", danger: "#FF7A93",
      glow: "rgba(79,195,247,0.4)",
    },
    type: { mono: "'JetBrains Mono', ui-monospace, monospace", ui: "'Inter', system-ui, sans-serif" },
    shape: { card: 10, btn: 8, chip: 999, border: 1, glow: 2 },
    ramp: [275, 186],
  },
  {
    id: "ember",
    name: "Ember",
    blurb: "banked coals at midnight",
    unlockLevel: 30,
    colors: {
      bg: "#0F0906", panel: "#1A110C", track: "#241812", border: "#2F2118",
      text: "#F5E9E0", muted: "#8A7264",
      accent: "#FF9F45", accent2: "#FFD166", danger: "#FF6B5B",
      glow: "rgba(255,159,69,0.4)",
    },
    type: { mono: "'JetBrains Mono', ui-monospace, monospace", ui: "'Inter', system-ui, sans-serif" },
    shape: { card: 14, btn: 12, chip: 999, border: 1, glow: 2 },
    ramp: [8, 48],
  },
  {
    id: "aurora",
    name: "Aurora",
    blurb: "light over a frozen sky",
    unlockLevel: 40,
    colors: {
      bg: "#060A10", panel: "#0F1720", track: "#16212C", border: "#1E2B39",
      text: "#E8F4F2", muted: "#63808A",
      accent: "#6EE7C8", accent2: "#A78BFA", danger: "#FB7185",
      glow: "rgba(110,231,200,0.45)",
    },
    type: { mono: "'JetBrains Mono', ui-monospace, monospace", ui: "'Inter', system-ui, sans-serif" },
    shape: { card: 16, btn: 12, chip: 999, border: 1, glow: 2 },
    ramp: [192, 300],
  },
  {
    id: "bone",
    name: "Bone",
    blurb: "warm paper, low light",
    unlockLevel: 5,
    colors: {
      bg: "#100E0C", panel: "#1A1714", track: "#241F1A", border: "#2E2822",
      text: "#EDE4D8", muted: "#8A7C6C",
      accent: "#E0B080", accent2: "#C98A5B", danger: "#D2695E",
      glow: "rgba(224,176,128,0.32)",
    },
    type: { mono: "'JetBrains Mono', ui-monospace, monospace", ui: "Georgia, 'Times New Roman', serif" },
    shape: { card: 12, btn: 10, chip: 999, border: 1, glow: 0 },
    ramp: [18, 96],
  },
  {
    id: "neon",
    name: "Neon",
    blurb: "signage after rain",
    unlockLevel: 20,
    colors: {
      bg: "#07070C", panel: "#0E0E18", track: "#181826", border: "#242438",
      text: "#EDEDFF", muted: "#6E6E94",
      accent: "#FF4FD8", accent2: "#4FE3FF", danger: "#FF5470",
      glow: "rgba(255,79,216,0.45)",
    },
    // everything square and mono: the theme is a CRT, not a card deck
    type: { mono: "'JetBrains Mono', ui-monospace, monospace", ui: "'JetBrains Mono', ui-monospace, monospace" },
    shape: { card: 4, btn: 3, chip: 4, border: 1, glow: 3 },
    ramp: [316, 196],
  },
  {
    id: "sakura",
    name: "Sakura",
    blurb: "petals on dark water",
    unlockLevel: 35,
    colors: {
      bg: "#0D0910", panel: "#171020", track: "#211829", border: "#2C2136",
      text: "#F2E6F0", muted: "#8A7594",
      accent: "#F7A8C4", accent2: "#C58BE8", danger: "#E8607F",
      glow: "rgba(247,168,196,0.34)",
    },
    type: { mono: "'JetBrains Mono', ui-monospace, monospace", ui: "'Inter', system-ui, sans-serif" },
    shape: { card: 18, btn: 14, chip: 999, border: 1, glow: 1 },
    ramp: [338, 278],
  },
];

// ---- time-of-day phase ------------------------------------------------
// Layered *on top of* the active theme rather than replacing it: the theme
// owns hue and identity, the time of day owns warmth and light level. That
// way "Ember at night" still looks like Ember.

const TIME_PHASES = [
  { id: "night",     from: 22, to: 5,  label: "night",     warm: "rgba(40,70,140,0.055)",  light: 0.86, stars: true  },
  { id: "morning",   from: 5,  to: 11, label: "morning",   warm: "rgba(255,190,120,0.055)", light: 1.04, stars: false },
  { id: "afternoon", from: 11, to: 17, label: "afternoon", warm: "rgba(210,225,255,0.035)", light: 1.0,  stars: false },
  { id: "evening",   from: 17, to: 22, label: "evening",   warm: "rgba(255,130,90,0.055)",  light: 0.94, stars: false },
];

function phaseForHour(h) {
  for (const p of TIME_PHASES) {
    if (p.from < p.to ? h >= p.from && h < p.to : h >= p.from || h < p.to) return p;
  }
  return TIME_PHASES[2];
}

function applyTimePhase(phase) {
  const r = document.documentElement;
  r.dataset.phase = phase.id;
}

const STORAGE_KEY_CALM = "tasksh.calm.v1";

/**
 * Owns the active theme, the time-of-day phase and calm mode, and pushes all
 * three into the DOM. Returns everything the settings UI needs.
 */
function useTheme(level) {
  const [themeId, setThemeId] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY_THEME) || DEFAULT_THEME_ID; }
    catch { return DEFAULT_THEME_ID; }
  });
  const [calm, setCalm] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY_CALM) === "1"; } catch { return false; }
  });
  const [phase, setPhase] = useState(() => phaseForHour(getISTParts().hour));
  const [shop, setShop] = useState(readShop);

  // the shop tool buys/equips from elsewhere in the tree; it talks to us by event
  useEffect(() => {
    const onShop = () => setShop(readShop());
    const onSet = (e) => { if (e && e.detail) setThemeId(String(e.detail)); };
    window.addEventListener("tasksh-shop", onShop);
    window.addEventListener("tasksh-set-theme", onSet);
    return () => { window.removeEventListener("tasksh-shop", onShop); window.removeEventListener("tasksh-set-theme", onSet); };
  }, []);

  const ownedIds = useMemo(() => shop.owned.filter((k) => k.startsWith("theme:")).map((k) => k.slice(6)), [shop]);
  const owned = useMemo(() => ownedShopThemes(shop), [shop]);
  const allThemes = useMemo(() => [...THEMES, ...SHOP_AS_THEMES], []);

  // One decision (src/lib/themeEngine.mjs): unknown, locked by level, or a shop set never bought
  // all resolve to the default, so a restored save or hand edit can never show an unearned theme.
  const { theme, reason } = useMemo(
    () => resolveTheme({ requestedId: themeId, level, ownedShopIds: ownedIds, all: allThemes }),
    [themeId, level, ownedIds, allThemes]
  );
  useEffect(() => { if (reason !== "ok") setThemeId(theme.id); }, [reason, theme.id]);

  useEffect(() => {
    // an equipped button style the shop no longer says you own is ignored
    const btn = shop.btn && ownsButton(shop, shop.btn) ? shop.btn : (theme.btn || "flat");
    applyTheme(theme, btn);
    try { localStorage.setItem(STORAGE_KEY_THEME, theme.id); } catch {}
    window.dispatchEvent(new Event("tasksh-theme-applied"));
  }, [theme, shop]);

  useEffect(() => { applyTimePhase(phase); }, [phase]);

  // re-check the phase every few minutes rather than every tick
  useEffect(() => {
    const t = setInterval(() => {
      const next = phaseForHour(getISTParts().hour);
      setPhase((cur) => (cur.id === next.id ? cur : next));
    }, 120000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const r = document.documentElement;
    r.style.setProperty("--calm", calm ? "1" : "0");
    r.style.setProperty("--motion-scale", calm ? "1.9" : "1");
    r.classList.toggle("calm-mode", calm);
    try { localStorage.setItem(STORAGE_KEY_CALM, calm ? "1" : "0"); } catch {}
  }, [calm]);

  const unlocked = useMemo(
    () => availableThemes({ level, ownedShopIds: ownedIds, all: allThemes }),
    [level, ownedIds, allThemes]
  );
  const themes = useMemo(() => [...THEMES, ...owned], [owned]);

  return { theme, themeId, setThemeId, themes, unlocked, phase, calm, setCalm };
}

// Listed in unlock order, not the order they were written. v41 appended
// three themes to the table and the picker started reading 1,10,20,30,40,
// 50,5,25,45 -- which makes the ladder look broken.
THEMES.sort((a, b) => a.unlockLevel - b.unlockLevel || a.id.localeCompare(b.id));

const DEFAULT_THEME_ID = "terminal";
const STORAGE_KEY_THEME = "tasksh.theme.v1";

// Shop sets are themes with `unlockLevel: 0`, a `shop` flag and a button style.
const SHOP_AS_THEMES = SHOP_THEMES.map((t) => ({ ...t, unlockLevel: 0, shop: true }));

function themeById(id) {
  return THEMES.find((t) => t.id === id) || SHOP_AS_THEMES.find((t) => t.id === id) || THEMES[0];
}

const readShop = () => normalizeShop(readJSON(STORAGE_KEY_SHOP, null));
const ownedShopThemes = (shop) => SHOP_AS_THEMES.filter((t) => shop.owned.includes("theme:" + t.id));

function isThemeUnlocked(theme, level) {
  return level >= theme.unlockLevel;
}

/**
 * Applies a theme by writing CSS custom properties onto :root.
 * Every component reads var(--accent) etc, so nothing needs re-rendering --
 * the browser repaints and the CSS transition on :root handles the fade.
 */
function applyTheme(theme, btn = "flat") {
  const r = document.documentElement;
  r.setAttribute("data-btn", btn);
  r.setAttribute("data-deco", theme.deco || "none");
  const vars = themeVars(theme);                       // palette, type, shape and derived chart colours
  for (const k in vars) r.style.setProperty(k, vars[k]);
  setThemeRamp(theme.ramp);

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme.colors.bg);
}

export { THEMES, SHOP_AS_THEMES, isThemeUnlocked, useTheme };
