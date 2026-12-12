# v93 (5.39.0) — what changed (on top of v92, see CHANGES-v92.md)

## Theme logic, restructured
- New `src/lib/themeEngine.mjs` (pure, unit-tested) is now the single source of theme decisions:
  - `resolveTheme` — one function decides which theme may show (`ok` / `unknown` / `locked` / `not-owned`). It replaces two overlapping effects in `useTheme`.
  - `availableThemes` — what the picker lists (level-gated base themes + owned shop sets).
  - `themeVars` — theme → CSS variables; `applyTheme` now just writes them (no more 30 hand-written `setProperty` lines).
  - `validateTheme` — completeness + WCAG contrast (text 4.5:1, muted/accent 3:1). All 12+ built-in and shop themes pass; a test fails if a new theme is unreadable.
  - `chartPalette` — chart series and heatmap colours are derived from each theme, so every chart matches the active theme automatically (`--chart-1..6`, `--heat-0..4`, `--chart-grid/axis/ink`).

## Graphs
- New `src/lib/chartmath.mjs` (pure, tested): nice axis scales, line/area paths, quantile heat levels, month marks.
- **Heatmap** rebuilt: theme colours, quantile levels (one huge day no longer flattens the map), month + weekday labels, live readout, screen-reader summary.
- **BarChart** (new): y-axis with gridlines, average line, today highlighted, hover/keyboard readout.
- **TrendChart** (new): line + area, last point emphasised, hover/keyboard readout.
- Weekly review now shows "this week" bars and an 8-week trend (`buildReview` returns `trend` and `avgPerDay`).

## Interface
- `src/styles/charts.css`: spacing/elevation/easing tokens, chart styles, review cards, reduced-motion support.
- Review stats in a clean 3-column row.

## Tests
- New `themeengine.test.mjs` and `chartmath.test.mjs`; 35 files / 911 checks pass (`SKIP_TESTS=native.test.mjs npm test`), browser suite `v92.spec.mjs` 11/11.

## Still true from v92
- Bundle built with the mediabunny stub (captions video export disabled) — run `npm install && npm run build` before deploying. APK not rebuilt. See AGENTS.md.
