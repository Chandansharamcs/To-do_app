import React, { useState, useRef, useEffect } from "react";
import { formatDuration, getISTDateString, minutesToLabel, timeToMinutes } from "./core.jsx";
import { sound } from "./sound.jsx";
import { areaPath, compact, heatLevels, linePath, monthMarks, niceScale, scaleLinear } from "./lib/chartmath.mjs";


// ============================================================
// ANIMATED COUNTER -- eases a number from its previous value to
// a new one whenever it changes, instead of snapping instantly.
// ============================================================
function useAnimatedNumber(value, duration = 550) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef(null);

  useEffect(() => {
    const from = fromRef.current;
    const to = value;
    if (from === to) return;
    const start = performance.now();
    const ease = (t) => 1 - Math.pow(1 - t, 3); // cubic ease-out

    const tick = (now) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const eased = ease(t);
      setDisplay(Math.round(from + (to - from) * eased));
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = to;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => rafRef.current && cancelAnimationFrame(rafRef.current);
  }, [value, duration]);

  return display;
}

function AnimatedNumber({ value, className, suffix = "" }) {
  const display = useAnimatedNumber(value);
  return (
    <span className={className}>
      {display}
      {suffix}
    </span>
  );
}

// ============================================================
// CHART PRIMITIVES -- lightweight, dependency-free inline SVG.
// Each animates in on mount/update and carries no external assets.
// ============================================================

// radar/spider chart across N axes, e.g. life-areas by XP
//
// Scale: `maxValue` fixes the outer ring. Without it the chart self-normalises
// to its own largest axis, which makes the biggest area permanently touch the
// rim and every other axis shrink as that one grows -- so real progress reads
// as regression. Callers should pass a stable ceiling.
//
// Negatives: an axis can be net-negative (more XP lost to bad habits than
// earned). Those used to clamp to the same floor as zero, making "-280, your
// worst area" visually identical to "never started". They now render on a
// dedicated inner band and are marked, so a deficit reads as a deficit.
function RadarChart({ axes, size = 220, maxValue, onPick, picked }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(t);
  }, []);

  const n = axes.length;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - (axes.length > 6 ? 46 : 34);
  const max = maxValue ?? Math.max(1, ...axes.map((a) => a.value));
  const angleFor = (i) => (Math.PI * 2 * i) / n - Math.PI / 2;

  // Three bands, so sign is legible from the SHAPE and not only from the
  // label: deficits fall inside the zero ring, zero sits on it, gains grow
  // outward. Marking a negative axis red while still plotting it at the zero
  // radius would leave the polygon itself lying about the data.
  const ZERO_FRAC = 0.16;
  const worst = Math.min(0, ...axes.map((a) => a.value));
  const fracFor = (value) => {
    if (value > 0) return ZERO_FRAC + (1 - ZERO_FRAC) * Math.min(1, value / max);
    if (value === 0 || !worst) return ZERO_FRAC;
    // scale deficits across the inner disc, leaving a small floor so the
    // deepest one stays visible rather than collapsing onto the centre
    return ZERO_FRAC * (1 - 0.8 * Math.min(1, value / worst));
  };

  const pointFor = (i, frac) => {
    const a = angleFor(i);
    return [cx + Math.cos(a) * r * frac, cy + Math.sin(a) * r * frac];
  };

  // Side labels are anchored outward, so they extend past the nominal
  // square. Widen the viewBox horizontally rather than shrinking the chart,
  // so the polygon keeps its size and nothing gets clipped.
  const padX = Math.max(n > 6 ? 46 : 22, ...axes.map((a) => String(a.label || "").length * 6.5));
  const padY = 14;

  const rings = [0.25, 0.5, 0.75, 1];
  const dataPoints = axes.map((ax, i) => pointFor(i, mounted ? fracFor(ax.value) : 0.02));
  const dataPath = dataPoints.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ") + "Z";

  return (
    <svg
      viewBox={`${-padX} ${-padY} ${size + padX * 2} ${size + padY * 2}`}
      width="100%"
      height={size}
      className="radar-chart"
      preserveAspectRatio="xMidYMid meet"
    >
      {rings.map((frac, ri) => {
        const pts = axes.map((_, i) => pointFor(i, ZERO_FRAC + (1 - ZERO_FRAC) * frac));
        const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ") + "Z";
        return <path key={ri} d={d} className="radar-ring" />;
      })}
      {/* the zero line: anything inside it is a net deficit */}
      <path
        d={axes.map((_, i) => {
          const p = pointFor(i, ZERO_FRAC);
          return `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`;
        }).join(" ") + "Z"}
        className="radar-zero"
      />
      {axes.map((_, i) => {
        const p = pointFor(i, 1);
        return <line key={i} x1={cx} y1={cy} x2={p[0]} y2={p[1]} className="radar-spoke" />;
      })}
      <path
        d={dataPath}
        className="radar-fill"
        style={{ transition: "d 700ms cubic-bezier(0.22, 1, 0.36, 1)" }}
      />
      {axes.map((ax, i) => {
        const labelPt = pointFor(i, 1.19);
        const dotPt = pointFor(i, mounted ? fracFor(ax.value) : 0.02);
        const negative = ax.value < 0;
        // With many axes, centre-anchoring every label makes the left and
        // right sides collide with the chart. Anchor by which side of the
        // circle the vertex sits on so labels grow outward instead.
        const cosA = Math.cos(angleFor(i));
        const anchor = cosA > 0.25 ? "start" : cosA < -0.25 ? "end" : "middle";
        const isPicked = picked === (ax.key || i);
        return (
          <g key={ax.key || i}>
            <circle
              cx={dotPt[0]}
              cy={dotPt[1]}
              r={isPicked ? (n > 6 ? 5 : 6) : (n > 6 ? 2.8 : 3.5)}
              fill={negative ? "none" : (ax.color || "#5EEAD4")}
              stroke={negative ? "var(--danger)" : "none"}
              strokeWidth={negative ? 1.4 : 0}
              style={{ transition: "cx 700ms cubic-bezier(0.22,1,0.36,1), cy 700ms cubic-bezier(0.22,1,0.36,1), r 140ms ease" }}
            />

            <text
              x={labelPt[0]}
              y={labelPt[1]}
              textAnchor={anchor}
              dominantBaseline="middle"
              className={`radar-label ${negative ? "radar-label-neg" : ""} ${isPicked ? "on" : ""}`}
              style={onPick ? { cursor: "pointer" } : undefined}
              onClick={onPick ? () => onPick(ax) : undefined}
            >
              {negative ? `${ax.label} ↓` : ax.label}
            </text>
          </g>
        );
      })}

      {/* Tap targets are WEDGES, not circles on the dots.
          A dot sits at a radius proportional to its value, so on a new save
          -- or any save with several empty axes -- all ten collapse into a
          26px huddle at the centre and their round hit areas overlap. Tapping
          "Mind" reliably opened "Creative". A wedge owns a direction instead
          of a point, so every axis has an unambiguous region however small
          its value, and the region is finger-sized by construction. */}
      {onPick && axes.map((ax, i) => {
        const half = Math.PI / n;
        const a0 = angleFor(i) - half, a1 = angleFor(i) + half;
        const R = r * 1.42;
        const x0 = cx + Math.cos(a0) * R, y0 = cy + Math.sin(a0) * R;
        const x1 = cx + Math.cos(a1) * R, y1 = cy + Math.sin(a1) * R;
        const sweep = 2 * half > Math.PI ? 1 : 0;
        return (
          <path
            key={`hit-${ax.key || i}`}
            className="radar-hit"
            d={`M${cx},${cy} L${x0.toFixed(1)},${y0.toFixed(1)} A${R.toFixed(1)},${R.toFixed(1)} 0 ${sweep} 1 ${x1.toFixed(1)},${y1.toFixed(1)} Z`}
            fill="transparent"
            style={{ cursor: "pointer" }}
            onClick={() => onPick(ax)}
            role="button"
            tabIndex={0}
            aria-label={`${ax.label}: ${ax.value} XP`}
          />
        );
      })}
    </svg>
  );
}

// circular radial progress ring with center label, draws in on mount
function RadialProgress({ pct, size = 108, stroke = 9, color = "#5EEAD4", trackColor = "#1E2228", label, sublabel }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const r = size / 2 - stroke;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = c - (mounted ? clamped / 100 : 0) * c;
  const labelFontSize = Math.max(8, Math.round(size * 0.135));
  const sublabelFontSize = Math.max(6.5, Math.round(size * 0.075));

  return (
    <div className="radial-progress-wrap" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={trackColor} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset 900ms cubic-bezier(0.22, 1, 0.36, 1)" }}
        />
      </svg>
      <div className="radial-progress-center">
        {label && <span className="radial-progress-label" style={{ fontSize: labelFontSize }}>{label}</span>}
        {sublabel && <span className="radial-progress-sublabel" style={{ fontSize: sublabelFontSize }}>{sublabel}</span>}
      </div>
    </div>
  );
}

// donut chart with animated arc draw-in; segments = [{label, value, color}]
function DonutChart({ segments, size = 132, stroke = 18, centerLabel, centerSublabel }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const r = size / 2 - stroke / 2;
  const c = 2 * Math.PI * r;
  const total = Math.max(1e-6, segments.reduce((s, seg) => s + Math.max(0, seg.value), 0));

  let cursor = 0;
  const arcs = segments.map((seg) => {
    const val = Math.max(0, seg.value);
    const frac = val / total;
    const dash = mounted ? frac * c : 0;
    const gap = c - dash;
    const rotation = (cursor / total) * 360;
    cursor += val;
    return { ...seg, dash, gap, rotation, frac };
  });

  return (
    <div className="donut-wrap" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1E2228" strokeWidth={stroke} />
        {arcs.map((a, i) => (
          <circle
            key={a.key || i}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={a.color}
            strokeWidth={stroke}
            strokeDasharray={`${a.dash} ${a.gap}`}
            strokeDashoffset={0}
            transform={`rotate(${a.rotation - 90} ${size / 2} ${size / 2})`}
            style={{ transition: "stroke-dasharray 800ms cubic-bezier(0.22, 1, 0.36, 1)" }}
            strokeLinecap={arcs.length > 1 ? "butt" : "round"}
          />
        ))}
      </svg>
      <div className="donut-center">
        {centerLabel !== undefined && <span className="donut-center-label">{centerLabel}</span>}
        {centerSublabel && <span className="donut-center-sublabel">{centerSublabel}</span>}
      </div>
    </div>
  );
}

// calendar heatmap (GitHub-contributions style): `weeks` columns of 7-day
// cells, intensity 0-4 driven by count relative to the observed max
// v93 heatmap: theme-derived colours (--heat-0..4), quantile levels, month and
// weekday labels, a summary for screen readers, and a keyboard-reachable readout.
const HEAT_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
function CalendarHeatmap({ counts, weeksBack = 12, colorSteps }) {
  const [pick, setPick] = useState(null);
  const totalDays = weeksBack * 7;
  const dates = Array.from({ length: totalDays }, (_, i) => getISTDateString(-(totalDays - 1 - i)));
  const values = dates.map((d) => counts[d] || 0);
  const levels = heatLevels(values);
  const cols = [];
  for (let w = 0; w < weeksBack; w++) cols.push(dates.slice(w * 7, w * 7 + 7));
  const marks = monthMarks(cols, HEAT_MONTHS);
  const total = values.reduce((a, b) => a + b, 0);
  const active = values.filter((v) => v > 0).length;
  const colour = (lv) => (colorSteps ? colorSteps[lv] : `var(--heat-${lv})`);
  const shown = pick != null ? `${dates[pick]}: ${values[pick]} completed` : `${total} completed over ${active} active days`;

  return (
    <div className="heatmap-wrap" role="group" aria-label={`activity, last ${weeksBack} weeks. ${total} completed over ${active} active days`}>
      <div className="hm-months" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${weeksBack}, 1fr)` }}>
        {marks.map((m) => <span key={m.col} style={{ gridColumn: m.col + 1 }}>{m.label}</span>)}
      </div>
      <div className="hm-body">
        <div className="hm-dow" aria-hidden="true"><span>m</span><span /><span>w</span><span /><span>f</span><span /><span /></div>
        <div className="heatmap-grid">
          {cols.map((col, ci) => (
            <div className="heatmap-col" key={ci}>
              {col.map((ds, ri) => {
                const i = ci * 7 + ri;
                return (
                  <span
                    key={ds}
                    className={`heatmap-cell ${ds === dates[totalDays - 1] ? "today" : ""} ${pick === i ? "picked" : ""}`}
                    style={{ background: colour(levels[i]) }}
                    title={`${ds}: ${values[i]} completed`}
                    onMouseEnter={() => setPick(i)} onMouseLeave={() => setPick(null)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="hm-foot">
        <span className="hm-read" role="status" aria-live="polite">{shown}</span>
        <span className="heatmap-legend">
          <span>less</span>
          {[0, 1, 2, 3, 4].map((i) => <span key={i} className="heatmap-legend-cell" style={{ background: colour(i) }} />)}
          <span>more</span>
        </span>
      </div>
    </div>
  );
}

// v93 BarChart: labelled bars, nice y-axis with gridlines, average line, hover/focus readout.
// data: [{ label, value, hot? }]   hot = highlighted bar (today)
function BarChart({ data, height = 150, unit = "", avg, ariaLabel }) {
  const [pick, setPick] = useState(null);
  const W = 320, padL = 26, padR = 8, padT = 12, padB = 22;
  const { max, ticks } = niceScale(Math.max(1, ...data.map((d) => d.value)), 3);
  const y = scaleLinear(0, max, height - padB, padT);
  const slot = (W - padL - padR) / Math.max(1, data.length);
  const bw = Math.min(30, slot * 0.62);
  const sel = pick != null ? data[pick] : null;
  return (
    <figure className="chart-fig">
      <svg className="chart-svg" viewBox={`0 0 ${W} ${height}`} role="img" aria-label={ariaLabel || `bar chart: ${data.map((d) => `${d.label} ${d.value}`).join(", ")}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="chart-grid" x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} />
            <text className="chart-tick" x={padL - 5} y={y(t) + 3} textAnchor="end">{compact(t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = padL + slot * i + (slot - bw) / 2;
          const h = Math.max(d.value > 0 ? 2 : 0, y(0) - y(d.value));
          return (
            <g key={d.label + i} tabIndex={0} className={`chart-bar ${d.hot ? "hot" : ""} ${pick === i ? "sel" : ""}`}
               onMouseEnter={() => setPick(i)} onMouseLeave={() => setPick(null)} onFocus={() => setPick(i)} onBlur={() => setPick(null)}
               aria-label={`${d.label}: ${d.value}${unit}`}>
              <rect x={padL + slot * i} y={padT} width={slot} height={height - padT - padB} fill="transparent" />
              <rect className="chart-bar-fill" x={x} y={y(d.value)} width={bw} height={h} rx="2" />
              <text className="chart-tick" x={x + bw / 2} y={height - 7} textAnchor="middle">{d.label}</text>
            </g>
          );
        })}
        {avg != null && avg > 0 && <line className="chart-avg" x1={padL} x2={W - padR} y1={y(avg)} y2={y(avg)} />}
      </svg>
      <figcaption className="chart-cap" role="status" aria-live="polite">
        {sel ? `${sel.label}: ${sel.value}${unit}` : avg != null ? `average ${avg}${unit} / day` : " "}
      </figcaption>
    </figure>
  );
}

// v93 TrendChart: line + soft area over time, last point emphasised, hover/focus readout.
// data: [{ label, value }]
function TrendChart({ data, height = 120, unit = "", ariaLabel }) {
  const [pick, setPick] = useState(null);
  const W = 320, padL = 26, padR = 10, padT = 12, padB = 20;
  const { max, ticks } = niceScale(Math.max(1, ...data.map((d) => d.value)), 3);
  const y = scaleLinear(0, max, height - padB, padT);
  const x = scaleLinear(0, Math.max(1, data.length - 1), padL, W - padR);
  const pts = data.map((d, i) => [x(i), y(d.value)]);
  const last = data.length - 1;
  const sel = pick != null ? data[pick] : null;
  return (
    <figure className="chart-fig">
      <svg className="chart-svg" viewBox={`0 0 ${W} ${height}`} role="img" aria-label={ariaLabel || `trend: ${data.map((d) => `${d.label} ${d.value}`).join(", ")}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="chart-grid" x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} />
            <text className="chart-tick" x={padL - 5} y={y(t) + 3} textAnchor="end">{compact(t)}</text>
          </g>
        ))}
        {pts.length > 1 && <path className="chart-area" d={areaPath(pts, y(0))} />}
        {pts.length > 1 && <path className="chart-line" d={linePath(pts)} />}
        {data.map((d, i) => (
          <g key={d.label + i} tabIndex={0} aria-label={`${d.label}: ${d.value}${unit}`}
             onMouseEnter={() => setPick(i)} onMouseLeave={() => setPick(null)} onFocus={() => setPick(i)} onBlur={() => setPick(null)}>
            <circle cx={pts[i][0]} cy={pts[i][1]} r="12" fill="transparent" />
            <circle className={`chart-dot ${i === last ? "last" : ""} ${pick === i ? "sel" : ""}`} cx={pts[i][0]} cy={pts[i][1]} r={i === last || pick === i ? 4 : 2.5} />
            {(i === 0 || i === last || i === Math.floor(last / 2)) && <text className="chart-tick" x={pts[i][0]} y={height - 6} textAnchor="middle">{d.label}</text>}
          </g>
        ))}
      </svg>
      <figcaption className="chart-cap" role="status" aria-live="polite">{sel ? `${sel.label}: ${sel.value}${unit}` : " "}</figcaption>
    </figure>
  );
}

// horizontal 24h timeline strip -- draws each routine as a positioned,
// width-proportional block instead of a plain list
// Greedy interval-partitioning: assigns each routine to the first lane whose
// last-placed item ends at or before this one's start. Sorted-by-start input
// + "first free lane" is optimal for minimum lane count (classic interval
// scheduling result), so overlapping/back-to-back routines stack into rows
// instead of colliding on one strip.
function packTimelineLanes(items) {
  const laneEnds = [];
  const placed = [];
  for (const item of items) {
    let lane = laneEnds.findIndex((end) => item.start >= end);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(item.end);
    } else {
      laneEnds[lane] = item.end;
    }
    placed.push({ ...item, lane });
  }
  return { placed, laneCount: Math.max(1, laneEnds.length) };
}

function DayTimeline({ routines, nowMinutes, doneToday = 0, onToggleToday }) {
  const [mounted, setMounted] = useState(false);
  const [viewportW, setViewportW] = useState(0);
  const [scrollX, setScrollX] = useState(0);
  const scrollRef = useRef(null);
  const didAutoScroll = useRef(false);

  // ---- double-tap to complete -------------------------------------------
  //
  // Hand-rolled rather than using ondblclick, for two reasons:
  //   * the track scrolls horizontally, so a swipe that starts on a block
  //     must NOT count as a tap. We record the pointer position on down and
  //     reject the tap if it moved more than a few pixels.
  //   * ondblclick does not fire reliably on touch in every mobile browser.
  //
  // Single taps are deliberately inert -- the blocks are small and sit on a
  // scrolling surface, so one stray finger should never flip a routine.
  const tapRef = useRef({ id: null, at: 0, x: 0, y: 0, moved: false });
  const [pulseId, setPulseId] = useState(null);
  const pulseTimer = useRef(null);

  useEffect(() => () => { if (pulseTimer.current) clearTimeout(pulseTimer.current); }, []);

  const fireToggle = (id) => {
    onToggleToday?.(id);
    setPulseId(id);
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
    pulseTimer.current = setTimeout(() => { setPulseId(null); pulseTimer.current = null; }, 420);
  };

  const beginTap = (e, id) => {
    tapRef.current.x = e.clientX;
    tapRef.current.y = e.clientY;
    tapRef.current.moved = false;
  };

  const cancelTap = () => { tapRef.current.moved = true; };

  const endTap = (e, id) => {
    const t = tapRef.current;
    // treat anything with real travel as a scroll, not a tap
    if (Math.abs(e.clientX - t.x) > 8 || Math.abs(e.clientY - t.y) > 8) {
      t.id = null;
      return;
    }
    const now = Date.now();
    if (t.id === id && now - t.at < 400) {
      fireToggle(id);
      t.id = null;            // consume, so a third tap starts fresh
      t.at = 0;
    } else {
      t.id = id;
      t.at = now;
    }
  };

  useEffect(() => {
    const t = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(t);
  }, []);

  // Measure the visible scroll window (NOT the track, which is now wider
  // than the screen) so we can decide how much to zoom the day.
  useEffect(() => {
    if (!scrollRef.current) return;
    const el = scrollRef.current;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) setViewportW(entry.contentRect.width);
    });
    ro.observe(el);
    setViewportW(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, []);

  const DAY = 24 * 60;
  const todayStr = getISTDateString(0);

  const items = routines.map((r) => {
    const start = timeToMinutes(r.time);
    return { r, start, end: start + Math.max(1, r.duration) };
  });
  const { placed, laneCount } = packTimelineLanes(items);

  // ---- horizontal scale -------------------------------------------------
  // The old version squeezed 24h into ~310px, so a 30-minute routine got
  // ~6px and no label could ever render. Instead we give the day a minimum
  // pixels-per-hour and let the track overflow into a horizontal scroller.
  // MIN_PX_PER_HOUR is chosen so a 30-min block is ~24px (visible) and a
  // 1-hour block is ~48px (fits a short label).
  const MIN_PX_PER_HOUR = 82;
  const trackW = Math.max(viewportW, 24 * MIN_PX_PER_HOUR);
  const pxPerMin = trackW / DAY;
  const isScrollable = trackW > viewportW + 1;

  const nowX = nowMinutes * pxPerMin;

  // Centre "now" on first paint so the user lands on the relevant part of
  // the day instead of at midnight. Only once -- re-centring on every tick
  // would fight the user's own scrolling.
  useEffect(() => {
    if (!scrollRef.current || !viewportW || didAutoScroll.current) return;
    if (!isScrollable) { didAutoScroll.current = true; return; }
    const el = scrollRef.current;
    const target = Math.max(0, Math.min(nowX - viewportW / 2, trackW - viewportW));
    el.scrollTo({ left: target, behavior: "auto" });
    didAutoScroll.current = true;
  }, [viewportW, nowX, trackW, isScrollable]);

  // Track horizontal scroll so a block that begins left of the visible
  // window can still show its label, pinned at the edge, instead of the
  // current routine appearing as an anonymous coloured bar.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { setScrollX(el.scrollLeft); raf = 0; });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    setScrollX(el.scrollLeft);
    return () => { el.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, [viewportW]);

  const scrollToNow = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({
      left: Math.max(0, Math.min(nowX - viewportW / 2, trackW - viewportW)),
      behavior: "smooth",
    });
    sound.click();
  };

  const LANE_H = 38;
  const LANE_GAP = 6;
  const TOP_PAD = 8;
  const trackHeight = TOP_PAD * 2 + laneCount * LANE_H + (laneCount - 1) * LANE_GAP;

  // Hour ticks: every hour when zoomed in, every 3 when the whole day fits.
  const hourStep = pxPerMin * 60 >= 40 ? 1 : 3;
  const hourMarks = [];
  for (let h = 0; h <= 24; h += hourStep) hourMarks.push(h);
  const hourLabel = (h) => {
    const hh = h % 24;
    if (hh === 0) return "12a";
    if (hh === 12) return "12p";
    return hh > 12 ? `${hh - 12}p` : `${hh}a`;
  };

  const total = routines.length;
  const pct = total ? Math.round((doneToday / total) * 100) : 0;

  return (
    <div className="timeline-wrap">
      <div className="timeline-head">
        <div className="timeline-head-left">
          <span className="timeline-title">today&apos;s schedule</span>
          {total > 0 && (
            <span className="timeline-count">{doneToday}/{total} done</span>
          )}
        </div>
        {isScrollable && (
          <button className="timeline-jump" onClick={scrollToNow} title="Jump to now">
            now
          </button>
        )}
      </div>

      {total > 0 && (
        <div className="timeline-progress">
          <div
            className="timeline-progress-fill"
            style={{ width: mounted ? `${pct}%` : "0%" }}
          />
        </div>
      )}

      <div className="timeline-scroll" ref={scrollRef}>
        <div className="timeline-inner" style={{ width: trackW }}>
          <div className="timeline-hours">
            {hourMarks.map((h) => (
              <div key={h} className="timeline-hour" style={{ left: h * 60 * pxPerMin }}>
                <span>{hourLabel(h)}</span>
              </div>
            ))}
          </div>

          <div className="timeline-track" style={{ height: trackHeight }}>
            {/* dim the overnight stretch (10pm-6am) */}
            <div className="timeline-night" style={{ left: 0, width: 6 * 60 * pxPerMin }} />
            <div className="timeline-night" style={{ left: 22 * 60 * pxPerMin, width: 2 * 60 * pxPerMin }} />

            {hourMarks.map((h) => (
              <div
                key={h}
                className={`timeline-gridline ${h % 6 === 0 ? "major" : ""}`}
                style={{ left: h * 60 * pxPerMin }}
              />
            ))}

            <div
              className="timeline-elapsed"
              style={{ width: mounted ? nowX : 0 }}
            />

            {placed.map(({ r, start, lane }, i) => {
              const left = start * pxPerMin;
              const rawW = Math.max(1, r.duration) * pxPerMin;
              // clamp so a routine running past midnight ends at the edge
              const width = Math.max(4, Math.min(rawW, trackW - left));
              const done = (r.history || []).includes(todayStr);
              const isNow = nowMinutes >= start && nowMinutes < start + r.duration;
              // v43: three states, not a spectrum -- the day is not a rainbow
              const color = done ? "#39D7BE" : isNow ? "var(--accent2)" : "#38414D";
              // visible slice of this block within the scroll window
              const visL = Math.max(left, scrollX);
              const visR = Math.min(left + width, scrollX + viewportW);
              const visW = Math.max(0, visR - visL);
              const showLabel = visW > 38;
              // nudge the label right when the block starts off-screen
              const labelInset = Math.max(0, Math.min(scrollX - left, width - 46));
              return (
                <div
                  key={r.id}
                  role={onToggleToday ? "button" : undefined}
                  tabIndex={onToggleToday ? 0 : undefined}
                  aria-pressed={onToggleToday ? done : undefined}
                  aria-label={onToggleToday
                    ? `${r.label}, ${minutesToLabel(start)}${done ? ", done" : ""}. Double-tap to toggle.`
                    : undefined}
                  onPointerDown={onToggleToday ? (e) => beginTap(e, r.id) : undefined}
                  onPointerUp={onToggleToday ? (e) => endTap(e, r.id) : undefined}
                  onPointerCancel={onToggleToday ? cancelTap : undefined}
                  onKeyDown={onToggleToday ? (e) => {
                    // keyboard has no "double press" convention -- Enter/Space
                    // toggles directly, which is what a screen reader expects
                    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fireToggle(r.id); }
                  } : undefined}
                  className={`timeline-block ${done ? "done" : ""} ${isNow ? "active" : ""} ${onToggleToday ? "tappable" : ""} ${pulseId === r.id ? "pulse" : ""}`}
                  style={{
                    left,
                    top: TOP_PAD + lane * (LANE_H + LANE_GAP),
                    width: mounted ? width : 0,
                    height: LANE_H,
                    transitionDelay: `${Math.min(i * 18, 260)}ms`,
                    background: color,
                    opacity: done ? 0.75 : 1,
                  }}
                  title={`${r.label} · ${minutesToLabel(start)} · ${formatDuration(r.duration)}${done ? " · done" : ""}`}
                >
                  {showLabel && (
                    <span
                      className="timeline-block-label"
                      style={labelInset > 0 ? { paddingLeft: labelInset + 8 } : undefined}
                    >
                      {done && <span className="timeline-block-tick">✓</span>}
                      {r.label}
                    </span>
                  )}
                </div>
              );
            })}

            {/* The line now carries its own clock. Position was measured
                accurate to the minute at 05:30 / 14:20 / 23:10, but a bare
                line can only be checked against hour ticks by eye -- so if
                it ever disagrees with the titlebar, the screenshot proves
                it instead of inviting a guess. */}
            <div className="timeline-now" style={{ left: nowX }}>
              <span className="timeline-now-time">{minutesToLabel(nowMinutes)}</span>
            </div>
          </div>
        </div>
      </div>

      {isScrollable && <div className="timeline-hint">scroll sideways to see the full day</div>}
    </div>
  );
}

const seedRoutines = [
  { id: 1, time: "06:30", label: "Wake + hydrate", duration: 30, history: [getISTDateString(-1), getISTDateString(-2), getISTDateString(-3)] },
  { id: 2, time: "07:00", label: "Workout", duration: 60, history: [getISTDateString(-1), getISTDateString(-2)] },
  { id: 3, time: "09:00", label: "Deep work block", duration: 180, history: [getISTDateString(0), getISTDateString(-1), getISTDateString(-2), getISTDateString(-3), getISTDateString(-4)] },
  { id: 4, time: "13:00", label: "Lunch break", duration: 45, history: [] },
  { id: 5, time: "14:00", label: "Admin / errands", duration: 120, history: [] },
  { id: 6, time: "18:00", label: "Rice / creative projects", duration: 90, history: [getISTDateString(-1)] },
  { id: 7, time: "20:00", label: "Dinner", duration: 45, history: [] },
  { id: 8, time: "21:30", label: "Anime / wind down", duration: 90, history: [] },
  { id: 9, time: "23:00", label: "Sleep", duration: 450, history: [] },
];

export { AnimatedNumber, BarChart, CalendarHeatmap, TrendChart, DayTimeline, DonutChart, RadarChart, RadialProgress, seedRoutines };
