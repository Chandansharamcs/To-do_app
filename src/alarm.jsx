// v95.1: the full-screen alarm. Anything that wants attention calls fireAlarm(); this component
// covers the screen with a moving gradient and rings until you answer it.
import React, { useState, useEffect, useRef, useCallback } from "react";
import { startRing, stopRing, sound } from "./sound.jsx";
import { readJSON, writeJSON } from "./lib/store.mjs";
import { ALARM_KEY, cleanAlarmCfg, routinesDueNow } from "./lib/alarm.mjs";

const EVT = "tasksh-alarm", CFG_EVT = "tasksh-alarm-cfg", FIRED_KEY = "tasksh.alarmfired.v1";

const loadAlarmCfg = () => cleanAlarmCfg(readJSON(ALARM_KEY, {}));
const saveAlarmCfg = (c) => writeJSON(ALARM_KEY, cleanAlarmCfg(c), CFG_EVT);

/** kind: "reminder" | "routine" | "message". snooze/done callbacks are optional. */
function fireAlarm(detail) {
  try { window.dispatchEvent(new CustomEvent(EVT, { detail })); } catch {}
}

function useAlarmCfg() {
  const [cfg, setCfg] = useState(loadAlarmCfg);
  useEffect(() => {
    const f = () => setCfg(loadAlarmCfg());
    window.addEventListener(CFG_EVT, f); window.addEventListener("storage", f);
    return () => { window.removeEventListener(CFG_EVT, f); window.removeEventListener("storage", f); };
  }, []);
  return [cfg, (patch) => { const n = cleanAlarmCfg({ ...loadAlarmCfg(), ...patch }); saveAlarmCfg(n); setCfg(n); }];
}

/** Routines that just started ring too (while the app is open). Messages pushed to an open window do the same. */
function useAlarmSources(routines) {
  const ref = useRef(routines); ref.current = routines;
  useEffect(() => {
    const tick = () => {
      if (!loadAlarmCfg().routines) return;
      const fired = readJSON(FIRED_KEY, {});
      const due = routinesDueNow(ref.current, Date.now(), fired);
      if (!due.length) return;
      const next = {}; const keep = Date.now() - 36 * 3600 * 1000;
      for (const [k, v] of Object.entries(fired)) if (v > keep) next[k] = v;
      for (const d of due) { next[d.key] = Date.now(); fireAlarm({ kind: "routine", key: d.key, title: d.title, note: d.minutes ? `${d.minutes} min` : "time to start" }); }
      writeJSON(FIRED_KEY, next);
    };
    tick();
    const t = setInterval(tick, 15000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const sw = typeof navigator !== "undefined" && navigator.serviceWorker;
    if (!sw) return undefined;
    const on = (e) => { const d = e.data; if (d && d.type === "tasksh-alarm") fireAlarm({ kind: "message", key: "m" + Date.now(), title: d.title, note: d.body }); };
    sw.addEventListener("message", on);
    return () => sw.removeEventListener("message", on);
  }, []);
}

const KIND = { reminder: ["⏰", "reminder"], routine: ["▶", "routine starting"], message: ["✉", "message"] };

function AlarmTakeover({ open }) {
  const [cfg] = useAlarmCfg();
  const cfgRef = useRef(cfg); cfgRef.current = cfg;
  const [queue, setQueue] = useState([]);
  const [muted, setMuted] = useState(false);
  const [now, setNow] = useState(Date.now());
  const btn = useRef(null);

  useEffect(() => {
    const on = (e) => {
      const d = e.detail || {};
      if (!d.title) return;
      const a = { key: d.key || "a" + Date.now() + Math.random(), kind: KIND[d.kind] ? d.kind : "message", title: String(d.title).slice(0, 120), note: d.note ? String(d.note).slice(0, 200) : "", snooze: d.snooze, done: d.done };
      setQueue((q) => (q.some((x) => x.key === a.key) ? q : [...q, a]));
      setMuted(false);
    };
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);

  const active = queue.length > 0;
  useEffect(() => {
    if (!active) { stopRing(); return undefined; }
    if (muted) { stopRing(); return undefined; }
    if (cfgRef.current.loop) startRing({ level: cfgRef.current.level, vibrate: cfgRef.current.vibrate, maxMs: cfgRef.current.maxMinutes * 60000 });
    else { try { sound.achievement(); } catch {} }
    return () => stopRing();
  }, [active, muted, queue[0] && queue[0].key]);

  useEffect(() => { if (!active) return undefined; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [active]);
  useEffect(() => { if (active && btn.current) try { btn.current.focus(); } catch {} }, [queue[0] && queue[0].key]);

  const cur = queue[0];
  const drop = useCallback((a) => { setMuted(false); setQueue((q) => q.filter((x) => x.key !== a.key)); }, []);
  const dismiss = (a) => { try { sound.success(); } catch {} if (a.done) try { a.done(); } catch {} drop(a); };
  const snooze = (a, min) => {
    drop(a);
    if (a.snooze) { try { a.snooze(min); } catch {} return; }
    setTimeout(() => fireAlarm({ kind: a.kind, key: a.key + "~" + Date.now(), title: a.title, note: a.note }), min * 60000);
  };
  if (!cur) return null;
  const [icon, label] = KIND[cur.kind];
  const t = new Date(now);
  const clock = `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
  return (
    <div className={`alarm-screen kind-${cur.kind}`} role="alertdialog" aria-modal="true" aria-label={`${label}: ${cur.title}`}>
      <div className="alarm-orb o1" /><div className="alarm-orb o2" />
      <div className="alarm-top"><span className="alarm-kind">{icon} {label}</span>{queue.length > 1 && <span className="alarm-more">+{queue.length - 1} more</span>}</div>
      <div className="alarm-mid">
        <div className="alarm-clock">{clock}</div>
        <div className="alarm-title">{cur.title}</div>
        {cur.note && <div className="alarm-note">{cur.note}</div>}
      </div>
      <div className="alarm-actions">
        <button ref={btn} type="button" className="alarm-btn main" onClick={() => dismiss(cur)}>{cur.kind === "reminder" ? "done" : "dismiss"}</button>
        <div className="alarm-row">
          <button type="button" className="alarm-btn" onClick={() => snooze(cur, 5)}>5m</button>
          <button type="button" className="alarm-btn" onClick={() => snooze(cur, 10)}>10m</button>
          <button type="button" className="alarm-btn" onClick={() => snooze(cur, 60)}>1h</button>
          <button type="button" className="alarm-btn" onClick={() => setMuted((m) => !m)}>{muted ? "sound on" : "silence"}</button>
        </div>
        {cur.kind === "reminder" && open && <button type="button" className="alarm-btn ghost" onClick={() => { drop(cur); open(); }}>open reminders</button>}
      </div>
    </div>
  );
}

export { fireAlarm, loadAlarmCfg, useAlarmCfg, useAlarmSources, AlarmTakeover };
