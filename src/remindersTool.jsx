import React, { useState, useMemo, useEffect } from "react";
import { sound } from "./sound.jsx";
import { useAlarmCfg, fireAlarm } from "./alarm.jsx";
import { MAX_MINUTES } from "./lib/alarm.mjs";
import { useReminders } from "./remindersState.jsx";
import { makeId } from "./core.jsx";
import { validate, makeReminder, describe, nextOccurrence, upcoming, SNOOZE_CHOICES, MAX_REMINDERS } from "./lib/reminders.mjs";
import { parseQuickReminder } from "./lib/nlparse.mjs";
import { istParts, istToMs, DOW_NAMES, fmt12 } from "./lib/ist.mjs";

// REMINDERS (v92): set a reminder for anything, at any time, once or repeating
// on the days you pick. Rings in the app, by web push when the app is closed,
// and as an Android alarm in the native shell.

const DAYS = [["m", 1], ["t", 2], ["w", 3], ["t", 4], ["f", 5], ["s", 6], ["s", 0]];
const DAY_LABELS = { 1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat", 0: "Sun" };

const blank = () => ({ title: "", note: "", time: "09:00", mode: "days", days: [1, 2, 3, 4, 5], date: istParts(Date.now()).date, dom: 1 });

function fmtWhen(ms, now) {
  const a = istParts(ms), b = istParts(now);
  const t = fmt12(`${String(a.h).padStart(2, "0")}:${String(a.m).padStart(2, "0")}`);
  if (a.date === b.date) return `today ${t}`;
  const tomorrow = istParts(now + 86400000).date;
  if (a.date === tomorrow) return `tomorrow ${t}`;
  return `${DOW_NAMES[a.dow]} ${a.date.slice(5)} ${t}`;
}

function Form({ initial, onSave, onCancel, title }) {
  const [d, setD] = useState(initial);
  const [errs, setErrs] = useState([]);
  const set = (patch) => setD((x) => ({ ...x, ...patch }));
  const toggleDay = (n) => set({ days: d.days.includes(n) ? d.days.filter((x) => x !== n) : [...d.days, n] });
  const save = () => { const e = validate(d); setErrs(e); if (!e.length) onSave(d); else sound.error(); };
  const preset = (days) => { set({ mode: "days", days }); sound.click(); };

  return (
    <div className="rem-form" role="group" aria-label={title}>
      <div className="rem-field">
        <label className="rem-label" htmlFor="rem-title">what</label>
        <input id="rem-title" className="rem-input" value={d.title} maxLength={80} placeholder="stretch, call mum, take vitamins…" onChange={(e) => set({ title: e.target.value })} autoFocus />
      </div>
      <div className="rem-field">
        <label className="rem-label" htmlFor="rem-note">note (optional)</label>
        <input id="rem-note" className="rem-input" value={d.note} maxLength={200} onChange={(e) => set({ note: e.target.value })} />
      </div>
      <div className="rem-field">
        <label className="rem-label" htmlFor="rem-time">time</label>
        <input id="rem-time" className="rem-input" type="time" value={d.time} onChange={(e) => set({ time: e.target.value })} />
      </div>
      <div className="rem-field">
        <span className="rem-label" id="rem-rep">repeat</span>
        <div className="rem-seg" role="group" aria-labelledby="rem-rep">
          {[["once", "once"], ["days", "on days"], ["monthly", "monthly"]].map(([m, label]) => (
            <button key={m} type="button" className={`rem-btn ${d.mode === m ? "" : "ghost"}`} aria-pressed={d.mode === m} onClick={() => { set({ mode: m }); sound.click(); }}>{label}</button>
          ))}
        </div>
      </div>
      {d.mode === "days" && (
        <div className="rem-field">
          <div className="rem-days" role="group" aria-label="days of the week">
            {DAYS.map(([l, n]) => (
              <button key={n} type="button" className="rem-day" aria-pressed={d.days.includes(n)} aria-label={DAY_LABELS[n]} onClick={() => toggleDay(n)}>{DAY_LABELS[n].slice(0, 2)}</button>
            ))}
          </div>
          <div className="rem-seg">
            <button type="button" className="rem-btn ghost" onClick={() => preset([0, 1, 2, 3, 4, 5, 6])}>every day</button>
            <button type="button" className="rem-btn ghost" onClick={() => preset([1, 2, 3, 4, 5])}>weekdays</button>
            <button type="button" className="rem-btn ghost" onClick={() => preset([0, 6])}>weekends</button>
          </div>
        </div>
      )}
      {d.mode === "once" && (
        <div className="rem-field">
          <label className="rem-label" htmlFor="rem-date">date</label>
          <input id="rem-date" className="rem-input" type="date" value={d.date} onChange={(e) => set({ date: e.target.value })} />
        </div>
      )}
      {d.mode === "monthly" && (
        <div className="rem-field">
          <label className="rem-label" htmlFor="rem-dom">day of the month (31 = last day)</label>
          <input id="rem-dom" className="rem-input" type="number" min="1" max="31" value={d.dom} onChange={(e) => set({ dom: Number(e.target.value) })} />
        </div>
      )}
      {errs.length > 0 && <div className="rem-errs" role="alert">{errs.join(" · ")}</div>}
      <div className="rem-seg">
        <button type="button" className="rem-btn" onClick={save}>save</button>
        <button type="button" className="rem-btn ghost" onClick={onCancel}>cancel</button>
      </div>
    </div>
  );
}

// v94: only shown inside the Android app. Says whether alarms can really ring and fixes it in one tap.
function NativeStatus({ count }) {
  const n = typeof window !== "undefined" ? window.taskshNative : null;
  const [st, setSt] = useState(null);
  const refresh = () => { if (n && n.reminderStatus) n.reminderStatus().then(setSt).catch(() => {}); };
  useEffect(() => { refresh(); }, [count]);
  if (!n || !n.isNative || !st) return null;
  const ok = st.permission === "granted" && st.exact !== "denied";
  return (
    <div className={`rem-native ${ok ? "ok" : "warn"}`} role="status">
      <span>{ok ? `android alarms on · ${st.pending} armed` : st.permission !== "granted" ? "notifications are off, alarms cannot ring" : "exact alarms are off, reminders may be late"}</span>
      {!ok && <button type="button" className="rem-btn" onClick={async () => { await n.fixReminderAccess(); refresh(); }}>fix</button>}
    </div>
  );
}

function AlarmSettings() {
  const [cfg, set] = useAlarmCfg();
  const sw = (k, label) => (
    <label key={k}><span>{label}</span><button type="button" role="switch" aria-checked={cfg[k]} aria-label={label} className="rem-toggle" onClick={() => set({ [k]: !cfg[k] })} /></label>
  );
  return (
    <div className="rem-alarmcfg" role="group" aria-label="alarm screen">
      {sw("takeover", "full-screen gradient alarm")}
      {sw("loop", "constant sound until you answer")}
      {sw("routines", "also ring when a routine starts")}
      {sw("vibrate", "vibrate while ringing")}
      <label><span>volume {cfg.level}%</span><input type="range" min="10" max="100" step="5" value={cfg.level} aria-label="alarm volume" onChange={(e) => set({ level: +e.target.value })} /></label>
      <label><span>stop on its own after</span>
        <select className="rem-input" value={cfg.maxMinutes} aria-label="stop ringing after" onChange={(e) => set({ maxMinutes: +e.target.value })}>{MAX_MINUTES.map((m) => <option key={m} value={m}>{m} min</option>)}</select>
      </label>
      <button type="button" className="rem-btn ghost" onClick={() => fireAlarm({ kind: "reminder", key: "test" + Date.now(), title: "test alarm", note: "this is how it looks and sounds" })}>test it</button>
    </div>
  );
}

function ReminderTool() {
  const [list, update] = useReminders();
  const [editing, setEditing] = useState(null);   // null | "new" | id
  const [quick, setQuick] = useState("");
  const [msg, setMsg] = useState("");
  const now = Date.now();

  const sorted = useMemo(() => {
    const keyOf = (r) => { const n = r.snoozeUntil > now ? r.snoozeUntil : nextOccurrence(r, now); return r.enabled || r.snoozeUntil > now ? (n || Infinity) : Infinity + 1; };
    return [...list].sort((a, b) => keyOf(a) - keyOf(b));
  }, [list, now]);

  const askPermission = async () => {
    try {
      const n = window.taskshNative;
      if (n && n.notifyPermission) await n.notifyPermission();
      else if (typeof Notification !== "undefined" && Notification.permission === "default") await Notification.requestPermission();
    } catch {}
  };

  const add = (draft) => {
    if (list.length >= MAX_REMINDERS) { setMsg(`that is the limit (${MAX_REMINDERS})`); return; }
    update((cur) => [...cur, makeReminder(draft, makeId(), Date.now())]);
    askPermission();
    sound.success(); setEditing(null); setMsg("reminder set");
  };
  const edit = (id, draft) => {
    update((cur) => cur.map((r) => (r.id === id ? { ...makeReminder(draft, id, r.createdAt), enabled: r.enabled, lastFired: "" } : r)));
    sound.success(); setEditing(null); setMsg("saved");
  };
  const remove = (id) => { update((cur) => cur.filter((r) => r.id !== id)); sound.delete(); setMsg("deleted"); };
  const toggle = (id) => { update((cur) => cur.map((r) => (r.id === id ? { ...r, enabled: !r.enabled, snoozeUntil: 0 } : r))); sound.toggle(); };

  const quickAdd = () => {
    if (!quick.trim()) return;
    const d = parseQuickReminder(quick, Date.now());
    const hasTime = /\d/.test(quick) && d.time;
    setEditing("new"); setQuick("");
    setDraft({ ...blank(), ...d, time: d.time || "09:00", note: "" });
    if (!hasTime) setMsg("no time found, check it below");
  };
  const [draft, setDraft] = useState(blank());

  const toForm = (r) => ({ title: r.title, note: r.note || "", time: r.time, mode: r.mode, days: r.days.length ? r.days : [1, 2, 3, 4, 5], date: r.date || istParts(Date.now()).date, dom: r.dom || 1 });
  const next = upcoming(list, now, 1)[0];

  return (
    <div className="rem-wrap" role="region" aria-label="reminders">
      <NativeStatus count={list.length} />
      <AlarmSettings />
      <div className="shop-hint">
        {next ? `next: “${next.r.title}” · ${fmtWhen(next.ms, now)}` : "nothing scheduled yet"}
        {" · "}rings in the app, by push when it is closed, and as an Android alarm.
      </div>

      {editing === null && (
        <>
          <div className="rem-quick">
            <input className="rem-input" value={quick} aria-label="quick add a reminder" placeholder="try: stretch every mon wed fri at 6pm" onChange={(e) => setQuick(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") quickAdd(); }} />
            <button type="button" className="rem-btn" onClick={quickAdd}>add</button>
          </div>
          <button type="button" className="rem-btn ghost" onClick={() => { setDraft(blank()); setEditing("new"); sound.click(); }}>+ new reminder (full form)</button>
        </>
      )}

      {editing === "new" && <Form title="new reminder" initial={draft} onSave={add} onCancel={() => setEditing(null)} />}

      <div className="rem-list">
        {sorted.map((r) => {
          if (editing === r.id) return <Form key={r.id} title="edit reminder" initial={toForm(r)} onSave={(d) => edit(r.id, d)} onCancel={() => setEditing(null)} />;
          const n = r.snoozeUntil > now ? r.snoozeUntil : nextOccurrence(r, now);
          return (
            <div key={r.id} className={`rem-item ${r.enabled ? "" : "off"}`}>
              <div className="rem-title">{r.title}</div>
              <div className="rem-meta">{describe(r)}</div>
              <div className="rem-next">{r.snoozeUntil > now ? `snoozed → ${fmtWhen(r.snoozeUntil, now)}` : r.enabled && n ? `next: ${fmtWhen(n, now)}` : r.mode === "once" && !r.enabled ? "done" : "off"}</div>
              <div className="rem-actions">
                <button type="button" role="switch" aria-checked={r.enabled} aria-label={`${r.title} on or off`} className="rem-toggle" onClick={() => toggle(r.id)} />
                <button type="button" className="rem-btn ghost" onClick={() => { setEditing(r.id); sound.click(); }}>edit</button>
                <button type="button" className="rem-btn danger" onClick={() => remove(r.id)} aria-label={`delete ${r.title}`}>×</button>
              </div>
            </div>
          );
        })}
        {list.length === 0 && editing === null && <div className="shop-hint">no reminders yet. type one above, like “vitamins daily at 8am”.</div>}
      </div>
      <div className="shop-msg" role="status" aria-live="polite">{msg}</div>
    </div>
  );
}

export { ReminderTool };
