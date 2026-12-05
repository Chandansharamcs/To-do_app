import React, { useState } from "react";
import { weeklySummary } from "./weekly-review.mjs";

const KEY = "tasksh.weekly-review.v1";

export default function WeeklyReview({ dates, inventory, routines, onExport, onImport }) {
  const [plan, setPlan] = useState(() => {
    try { const value = JSON.parse(localStorage.getItem(KEY)); return typeof value === "string" ? value : ""; }
    catch { return ""; }
  });
  const [status, setStatus] = useState("");
  const summary = weeklySummary(dates, inventory, routines);
  function save(value) {
    setPlan(value);
    try { localStorage.setItem(KEY, JSON.stringify(value)); setStatus("saved on this device"); }
    catch { setStatus("could not save — check device storage"); }
  }
  return <section className="weekly-review" aria-labelledby="weekly-review-title">
    <div className="filters today-section-header"><span id="weekly-review-title">WEEKLY REVIEW</span><span>last 7 days · IST, 3am rollover</span></div>
    <div className="today-card">
      <div className="weekly-stats">
        <div><strong>{summary.tasks}</strong><span>quest completions</span></div>
        <div><strong>{summary.consistency === null ? "—" : `${summary.consistency}%`}</strong><span>routine consistency</span></div>
      </div>
      <p className="weekly-detail">{summary.possible ? `${summary.routineMarks} of ${summary.possible} routine days marked` : "add a routine to track consistency"} · counts use current items and their saved history</p>
      <label className="weekly-label" htmlFor="weekly-plan">next week’s plan</label>
      <textarea id="weekly-plan" className="weekly-plan" value={plan} onChange={e => save(e.target.value)} placeholder="What matters most next week?" maxLength={2000} rows={3} />
      <div className="weekly-detail" role="status">{status || "saved locally · included in backups"}</div>
      <div className="weekly-backup"><span>Keep your data safe:</span> <button type="button" className="note-btn" onClick={onExport}>export backup</button> <button type="button" className="note-btn" onClick={onImport}>restore backup</button></div>
    </div>
  </section>;
}
