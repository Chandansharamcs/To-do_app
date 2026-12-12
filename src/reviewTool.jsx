import React, { useMemo, useState } from "react";
import { readJSON } from "./lib/store.mjs";
import { buildReview } from "./lib/review.mjs";
import { getISTDateString } from "./core.jsx";
import { BarChart, TrendChart } from "./charts.jsx";
import { readShopProtected } from "./reviewData.mjs";
import { ensureRepeating } from "./remindersState.jsx";
import { sound } from "./sound.jsx";
import { readFocus, focusDays } from "./lib/focus.mjs";
import { MAX_GOALS, readGoals, saveGoals, setGoals, stampReview, toggleGoal, weekStart } from "./lib/goals.mjs";
import { addDays } from "./lib/ist.mjs";
import { CARD_H, CARD_W, drawShareCard } from "./lib/shareCard.mjs";

// WEEKLY REVIEW (v92): built from the day-marks the app already keeps.
// Nothing is stored; opening it recomputes from your routines, dailies and habits.

const SOURCES = [["tasksh.routines.v1", "routine"], ["tasksh.inventory.v1", "daily"], ["tasksh.habits.v1", "habit"], ["tasksh.vaulthabits.v1", "habit"]];

function collect() {
  const items = [];
  const days = (h) => h.map((e) => (typeof e === "string" ? e : e && e.t === "done" ? e.d : null)).filter(Boolean);
  for (const [key, kind] of SOURCES) {
    const list = readJSON(key, []);
    if (!Array.isArray(list)) continue;
    for (const it of list) if (it && Array.isArray(it.history)) items.push({ label: String(it.title || it.label || it.name || it.text || "untitled"), kind, history: days(it.history) });
  }
  return items;
}

function Delta({ n }) {
  if (n === 0) return <div className="rv-delta flat">same as last week</div>;
  return <div className={`rv-delta ${n > 0 ? "up" : "down"}`}>{n > 0 ? "▲" : "▼"} {Math.abs(n)} vs last week</div>;
}

// image of the week, drawn with the active theme's colours; shared if the phone can, downloaded if not
async function shareCard(r, focusMin, today) {
  const cv = document.createElement("canvas"); cv.width = CARD_W; cv.height = CARD_H;
  const cs = getComputedStyle(document.documentElement), v = (k, d) => (cs.getPropertyValue(k).trim() || d);
  const top = r.streaks[0];
  drawShareCard(cv.getContext("2d"), {
    range: `${addDays(today, -6).slice(5)} to ${today.slice(5)}`, total: r.total, delta: r.delta, activeDays: r.activeDays, perfectDays: r.perfectDays,
    bars: r.week.map((d, i) => ({ label: d.dow.slice(0, 2), value: d.count, hot: i === 6 })), streak: top ? { label: top.label, days: top.streak } : null, focusMin,
  }, { bg: v("--bg", "#0b0f10"), border: v("--border", "#2a3236"), text: v("--text", "#e6edf0"), muted: v("--muted", "#8a979c"), accent: v("--accent", "#34d399"), accent2: v("--accent2", "#60a5fa"), danger: v("--danger", "#fb7185") });
  const blob = await new Promise((res) => cv.toBlob(res, "image/png"));
  if (!blob) return "could not draw it";
  const file = new File([blob], `tasksh-week-${today}.png`, { type: "image/png" });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: "my week" }); return "shared"; } } catch { return "cancelled"; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return "saved as image";
}

function ReviewTool() {
  const [tick, setTick] = useState(0);
  const r = useMemo(() => buildReview(collect(), getISTDateString(0), readShopProtected()), [tick]);
  const today = getISTDateString(0), wk = weekStart(today);
  const [goals, setGoalsState] = useState(readGoals);
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState("");
  const focus = useMemo(() => focusDays(readFocus(), today, 7), [tick, today]);
  const focusMin = focus.reduce((a, d) => a + d.minutes, 0);
  const mine = goals[wk] || { goals: [], done: [], review: null };
  const commit = (next) => { setGoalsState(next); saveGoals(next); };
  const addGoal = () => { const g = draft.trim(); if (!g || mine.goals.length >= MAX_GOALS) return; commit(setGoals(goals, today, [...mine.goals, g])); setDraft(""); sound.success(); };
  const past = Object.keys(goals).filter((k) => k < wk).sort().reverse().slice(0, 6);
  return (
    <div className="rv" role="region" aria-label="weekly review">
      <div className="rv-note">{r.headline}</div>
      <div className="rv-stats">
        <div className="rv-stat"><div className="rv-num">{r.total}</div><div className="rv-cap">check-ins</div><Delta n={r.delta} /></div>
        <div className="rv-stat"><div className="rv-num">{r.activeDays}/7</div><div className="rv-cap">active days</div></div>
        <div className="rv-stat"><div className="rv-num">{r.perfectDays}</div><div className="rv-cap">perfect days</div></div>
      </div>
      <div className="rv-card"><h4>this week</h4>
        <BarChart data={r.week.map((d, i) => ({ label: d.dow.slice(0, 2), value: d.count, hot: i === 6 }))} avg={r.avgPerDay} unit=" check-ins" ariaLabel={`check-ins per day: ${r.week.map((d) => `${d.dow} ${d.count}`).join(", ")}`} />
      </div>
      <div className="rv-card"><h4>last 8 weeks</h4>
        <TrendChart data={r.trend.map((w, i) => ({ label: i === 7 ? "now" : `${7 - i}w`, value: w.count }))} unit=" check-ins" />
      </div>
      {focusMin > 0 && (
        <div className="rv-card"><h4>focus · {Math.floor(focusMin / 60)}h {focusMin % 60}m this week</h4>
          <BarChart data={focus.map((d, i) => ({ label: d.date.slice(8), value: d.minutes, hot: i === 6 }))} unit=" min" ariaLabel={`focus minutes per day: ${focus.map((d) => `${d.date} ${d.minutes}`).join(", ")}`} />
        </div>
      )}
      <div className="rv-card"><h4>next week · pick up to {MAX_GOALS}</h4>
        <ul className="rv-list goals">
          {mine.goals.map((g, i) => (
            <li key={i}><label><input type="checkbox" checked={mine.done.includes(i)} onChange={() => commit(toggleGoal(goals, today, i))} /> {g}</label>
              <button type="button" className="rem-btn ghost" aria-label={`remove goal ${g}`} onClick={() => commit(setGoals(goals, today, mine.goals.filter((_, j) => j !== i)))}>×</button></li>
          ))}
        </ul>
        {mine.goals.length < MAX_GOALS && (
          <div className="goal-add"><input value={draft} maxLength={80} placeholder="a goal for this week" aria-label="new weekly goal" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addGoal()} />
            <button type="button" className="rem-btn" onClick={addGoal}>add</button></div>
        )}
        <div className="goal-actions">
          <button type="button" className="rem-btn" onClick={() => { commit(stampReview(goals, wk, r)); sound.success(); setNote("week saved to history"); }}>save this week</button>
          <button type="button" className="rem-btn" onClick={() => { const x = ensureRepeating("weekly review", [0], "19:00"); setNote(x === "added" ? "sunday 7pm reminder set" : x === "exists" ? "you already have it" : "could not add"); }}>remind me sundays</button>
          <button type="button" className="rem-btn" onClick={async () => setNote(await shareCard(r, focusMin, today))}>share card</button>
        </div>
        {note && <div className="shop-hint" role="status">{note}</div>}
      </div>
      {past.length > 0 && (
        <div className="rv-card"><h4>past weeks</h4>
          <ul className="rv-list">{past.map((k) => { const e = goals[k]; return <li key={k}>{k.slice(5)} · {e.review ? `${e.review.total} check-ins, ${e.review.activeDays}/7 days` : "no stats saved"}{e.goals.length ? ` · goals ${e.done.length}/${e.goals.length}` : ""}</li>; })}</ul>
        </div>
      )}
      {r.best.length > 0 && (<><div className="shop-hint">most consistent</div><ul className="rv-list">{r.best.map((b) => <li key={b.label}>{b.label}<small>{b.count}/7 days</small></li>)}</ul></>)}
      {r.streaks.length > 0 && (<><div className="shop-hint">longest streaks</div><ul className="rv-list">{r.streaks.map((b) => <li key={b.label}>{b.label}<small>{b.streak} days</small></li>)}</ul></>)}
      {r.slipped.length > 0 && (<><div className="shop-hint">worth picking back up</div><ul className="rv-list">{r.slipped.map((b) => <li key={b.label}>{b.label}<small>{b.prev} days → 0</small></li>)}</ul></>)}
      <button type="button" className="rem-btn ghost" onClick={() => setTick((n) => n + 1)}>refresh</button>
    </div>
  );
}

export { ReviewTool };
