// Chart maths (v93): scales, paths and bucketing, with no DOM so it is unit-tested.

/** "nice" axis: returns { max, ticks } with round steps (1/2/5 x 10^n) */
export function niceScale(rawMax, target = 4) {
  const m = Math.max(1, Number(rawMax) || 0);
  const rough = m / target;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const f = rough / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
  const max = Math.ceil(m / step) * step;
  const ticks = [];
  for (let v = 0; v <= max + 1e-9; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { max, step, ticks };
}

export const scaleLinear = (d0, d1, r0, r1) => (v) => (d1 === d0 ? r0 : r0 + ((v - d0) / (d1 - d0)) * (r1 - r0));

/** points: [[x,y],...] -> "M x y L x y ..." (1 decimal keeps the DOM light) */
export function linePath(points) {
  return points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
}
export function areaPath(points, baseY) {
  if (!points.length) return "";
  const [fx] = points[0], [lx] = points[points.length - 1];
  return `${linePath(points)} L${lx.toFixed(1)} ${baseY.toFixed(1)} L${fx.toFixed(1)} ${baseY.toFixed(1)} Z`;
}

/**
 * Heat level 0..4 per count. Quantile based, so one huge day cannot flatten the
 * whole map the way "fraction of max" does. 0 is always "nothing".
 */
export function heatLevels(counts) {
  const vals = counts.filter((n) => n > 0).sort((a, b) => a - b);
  const q = (p) => (vals.length ? vals[Math.min(vals.length - 1, Math.floor(p * vals.length))] : 0);
  const [t1, t2, t3] = [q(0.25), q(0.5), q(0.75)];
  return counts.map((n) => (n <= 0 ? 0 : n <= t1 ? 1 : n <= t2 ? 2 : n <= t3 ? 3 : 4));
}

/** columns (weeks) where the month changes -> [{col, label}] for the heatmap header */
export function monthMarks(columns, monthNames) {
  const out = []; let last = -1;
  columns.forEach((col, i) => {
    const first = col[0];
    if (!first) return;
    const m = Number(first.slice(5, 7)) - 1;
    if (m !== last) { if (i === 0 || i - (out.length ? out[out.length - 1].col : -9) >= 3) out.push({ col: i, label: monthNames[m] }); last = m; }
  });
  return out;
}

/** compact number: 1200 -> 1.2k */
export const compact = (n) => (Math.abs(n) >= 1000 ? `${Math.round(n / 100) / 10}k` : String(Math.round(n * 10) / 10));
