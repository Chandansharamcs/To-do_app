// Theme engine (v93): every theme decision lives here as pure functions.
//   validateTheme  - is the palette complete and readable (WCAG contrast)?
//   resolveTheme   - which theme is actually allowed to show, and why?
//   themeVars      - theme -> { "--css-var": value }, the only thing applyTheme writes
//   chartPalette   - series + heat colours DERIVED from the theme, so charts always match it
// themes.jsx wires these to React and the DOM; nothing here touches either.

export const REQUIRED_COLORS = ["bg", "panel", "track", "border", "text", "muted", "accent", "accent2", "danger", "glow"];
export const DEFAULT_THEME_ID = "terminal";

// ---- colour maths ---------------------------------------------------------
export function parseHex(h) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(h || "").trim());
  if (!m) return null;
  let s = m[1];
  if (s.length === 3) s = s.split("").map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}
const toHex = (rgb) => "#" + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

/** blend a -> b by t (0..1); non-hex input returns `a` untouched */
export function mix(a, b, t) {
  const A = parseHex(a), B = parseHex(b);
  if (!A || !B) return a;
  return toHex(A.map((v, i) => v + (B[i] - v) * t));
}
export function luminance(hex) {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// ---- validation -----------------------------------------------------------
// text on bg needs AA (4.5). muted is secondary copy, accent drives chips and
// charts: both need 3 (the WCAG floor for large text / graphics).
export const CONTRAST_RULES = [["text", "bg", 4.5], ["text", "panel", 4.5], ["muted", "bg", 3], ["accent", "bg", 3], ["accent2", "bg", 3]];

export function validateTheme(theme) {
  const problems = [];
  if (!theme || typeof theme !== "object") return { ok: false, problems: ["not a theme"], contrast: {} };
  if (!theme.id) problems.push("missing id");
  const c = theme.colors || {};
  for (const k of REQUIRED_COLORS) if (!c[k]) problems.push(`missing colour: ${k}`);
  const contrast = {};
  for (const [fg, bg, min] of CONTRAST_RULES) {
    if (!parseHex(c[fg]) || !parseHex(c[bg])) { if (c[fg] && c[bg]) problems.push(`${fg}/${bg} is not a hex colour`); continue; }
    const r = contrastRatio(c[fg], c[bg]);
    contrast[`${fg}/${bg}`] = Math.round(r * 100) / 100;
    if (r < min) problems.push(`${fg} on ${bg} is ${r.toFixed(2)}:1, needs ${min}:1`);
  }
  return { ok: problems.length === 0, problems, contrast };
}

// ---- which theme may show -------------------------------------------------
/**
 * One decision, one place. Returns { theme, reason } where reason is one of
 *   "ok" | "unknown" | "locked" | "not-owned"
 * `all` = every theme (level + shop). Shop themes carry `shop:true`.
 */
export function resolveTheme({ requestedId, level = 1, ownedShopIds = [], all = [], defaultId = DEFAULT_THEME_ID }) {
  const fallback = all.find((t) => t.id === defaultId) || all[0];
  const want = all.find((t) => t.id === requestedId);
  if (!want) return { theme: fallback, reason: "unknown" };
  if (want.shop) return ownedShopIds.includes(want.id) ? { theme: want, reason: "ok" } : { theme: fallback, reason: "not-owned" };
  if (want.id !== defaultId && level < (want.unlockLevel || 0)) return { theme: fallback, reason: "locked" };
  return { theme: want, reason: "ok" };
}

/** themes the picker should list: level-gated base themes + owned shop sets */
export function availableThemes({ level = 1, ownedShopIds = [], all = [] }) {
  return all.filter((t) => (t.shop ? ownedShopIds.includes(t.id) : level >= (t.unlockLevel || 0)));
}

// ---- derived chart colours ------------------------------------------------
export function chartPalette(colors) {
  const c = colors || {};
  const series = [c.accent, c.accent2, mix(c.accent, c.accent2, 0.5), c.danger, mix(c.accent, c.text, 0.55), mix(c.accent2, c.text, 0.55)];
  const base = mix(c.panel, c.track, 0.55);
  const heat = [base, mix(c.track, c.accent, 0.28), mix(c.track, c.accent, 0.52), mix(c.track, c.accent, 0.78), c.accent];
  return { series, heat, grid: mix(c.border, c.bg, 0.4), axis: c.muted, ink: c.text };
}

// ---- theme -> CSS variables ----------------------------------------------
export function themeVars(theme) {
  const c = theme.colors, t = theme.type || {}, sh = theme.shape || {};
  const px = (v, d) => `${v == null ? d : v}px`;
  const v = {
    "--bg": c.bg, "--panel": c.panel, "--track": c.track, "--border": c.border, "--text": c.text, "--muted": c.muted,
    "--accent": c.accent, "--accent2": c.accent2, "--danger": c.danger, "--glow": c.glow,
    "--font-mono": t.mono || "'JetBrains Mono', ui-monospace, monospace",
    "--font-ui": t.ui || "'Inter', system-ui, sans-serif",
    "--r-card": px(sh.card, 3), "--r-btn": px(sh.btn, 3), "--r-chip": px(sh.chip, 3),
    "--border-w": px(sh.border, 1), "--glow-w": px(sh.glow, 0),
  };
  const p = chartPalette(c);
  p.series.forEach((col, i) => { v[`--chart-${i + 1}`] = col; });
  p.heat.forEach((col, i) => { v[`--heat-${i}`] = col; });
  v["--chart-grid"] = p.grid; v["--chart-axis"] = p.axis; v["--chart-ink"] = p.ink;
  return v;
}
