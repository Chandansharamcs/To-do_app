// Reminder state + the engine that rings them.
//
// Three channels, one rule set (src/lib/reminders.mjs):
//   1. in the app, while it is open      -> useReminderEngine (below)
//   2. web push, while it is closed      -> synced to the worker (POST /reminders)
//   3. Android alarms, always            -> synced to the native shell
// All three are fed from one list, and every change to the list re-syncs both
// background channels.
import React, { useState, useEffect, useCallback, useRef } from "react";
import { sound } from "./sound.jsx";
import { fireAlarm, loadAlarmCfg } from "./alarm.jsx";
import { NOTIFY_WORKER_URL, getDeviceId } from "./overlays.jsx";
import { readJSON, writeJSON } from "./lib/store.mjs";
import { makeId } from "./core.jsx";
import { STORAGE_KEY_REMINDERS, MAX_REMINDERS, validate, makeReminder, dueNow, markFired, snooze as snoozeRem, toSyncShape } from "./lib/reminders.mjs";

const EVENT = "tasksh-reminders";
const STORAGE_KEY_REMSYNC = "tasksh.remsync.v1";

const load = () => { const l = readJSON(STORAGE_KEY_REMINDERS, []); return Array.isArray(l) ? l.filter((r) => r && r.id != null) : []; };

/** v94: "remind me about this" from a task. One-off at its due date/time (default 09:00). */
function remindAbout(title, date, time) {
  const list = load();
  const r = makeReminder({ title, time: time || "09:00", mode: "once", date }, makeId(), Date.now());
  if (list.length >= MAX_REMINDERS || validate(r).length) return false;
  writeJSON(STORAGE_KEY_REMINDERS, [...list, r], EVENT);
  return true;
}

/** v94: add a repeating reminder once (matched by title) -- used by the Sunday review nudge. */
function ensureRepeating(title, days, time) {
  const list = load();
  if (list.some((r) => r.title === title)) return "exists";
  const r = makeReminder({ title, time, mode: "days", days }, makeId(), Date.now());
  if (list.length >= MAX_REMINDERS || validate(r).length) return "failed";
  writeJSON(STORAGE_KEY_REMINDERS, [...list, r], EVENT);
  return "added";
}

function useReminders() {
  const [list, setList] = useState(load);
  useEffect(() => {
    const sync = () => setList(load());
    window.addEventListener(EVENT, sync); window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", sync); };
  }, []);
  const update = useCallback((fn) => { const next = fn(load()); writeJSON(STORAGE_KEY_REMINDERS, next, EVENT); setList(next); return next; }, []);
  return [list, update];
}

/** Pushes the list to the worker (only if this device has a push subscription)
 *  and to the Android shell. Deduped on the payload so unchanged lists cost
 *  nothing -- KV writes are the billable resource. */
async function syncReminders(list) {
  const shape = toSyncShape(list);
  const body = JSON.stringify({ deviceId: getDeviceId(), reminders: shape });
  const out = { native: false, worker: false };
  try {
    const n = window.taskshNative;
    if (n && n.scheduleReminders) { const r = await n.scheduleReminders(shape); out.native = !!(r && r.ok !== false); }
  } catch {}
  try {
    if (readJSON(STORAGE_KEY_REMSYNC, "") === body) return { ...out, skipped: true };
    const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
    const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
    if (!sub && shape.length === 0) return out;
    if (!sub) return out;                                  // no push on this device: nothing to tell the worker
    const res = await fetch(`${NOTIFY_WORKER_URL}/reminders`, { method: "POST", headers: { "Content-Type": "application/json" }, body });
    if (res && res.ok) { out.worker = true; try { localStorage.setItem(STORAGE_KEY_REMSYNC, JSON.stringify(body)); } catch {} }
  } catch {}
  return out;
}

/** Mounted once in TodoApp. Checks every 10s, fires what is due, keeps the
 *  background channels in sync. Returns the open alerts for the overlay. */
function useReminderEngine() {
  const [list, update] = useReminders();
  const [alerts, setAlerts] = useState([]);
  const listRef = useRef(list);
  listRef.current = list;

  // background channels follow the list (debounced: edits arrive in bursts)
  useEffect(() => {
    const t = setTimeout(() => { syncReminders(list); }, 1200);
    return () => clearTimeout(t);
  }, [list]);

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const due = [];
      for (const r of listRef.current) { const d = dueNow(r, now); if (d) due.push([r, d]); }
      if (!due.length) return;
      update((cur) => cur.map((x) => { const hit = due.find(([r]) => r.id === x.id); return hit ? markFired(x, hit[1].key) : x; }));
      if (loadAlarmCfg().takeover) {
        // v95.1: the whole screen rings until answered
        for (const [r, d] of due) fireAlarm({ kind: "reminder", key: r.id + ":" + d.key, title: r.title + (d.snoozed ? " (snoozed)" : ""), note: r.note, snooze: (min) => update((cur) => cur.map((x) => (x.id === r.id ? snoozeRem(x, Date.now(), min) : x))) });
      } else {
        setAlerts((a) => [...a, ...due.map(([r, d]) => ({ id: r.id, key: d.key, title: r.title, note: r.note, snoozed: d.snoozed }))]);
        try { sound.achievement(); } catch {}
        try { if (navigator.vibrate) navigator.vibrate([200, 80, 200]); } catch {}
      }
      // tab hidden: a real notification, same tag the push uses so it replaces rather than doubles
      if (typeof document !== "undefined" && document.hidden && typeof Notification !== "undefined" && Notification.permission === "granted") {
        navigator.serviceWorker && navigator.serviceWorker.getRegistration().then((reg) => {
          if (!reg) return;
          for (const [r] of due) reg.showNotification(r.title, { body: r.note || "reminder", tag: `reminder-${r.id}`, renotify: true, icon: "icon-192.png", badge: "badge-96.png", data: { url: "./?tool=reminders" } });
        }).catch(() => {});
      }
    };
    tick();
    const t = setInterval(tick, 10000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [update]);

  const dismiss = useCallback((key) => setAlerts((a) => a.filter((x) => x.key !== key)), []);
  const snooze = useCallback((alert, minutes) => {
    update((cur) => cur.map((x) => (x.id === alert.id ? snoozeRem(x, Date.now(), minutes) : x)));
    setAlerts((a) => a.filter((x) => x.key !== alert.key));
  }, [update]);
  return { alerts, dismiss, snooze };
}

/** The overlay: stacked cards at the top of the screen with done / snooze. */
function ReminderAlerts({ alerts, dismiss, snooze, open }) {
  if (!alerts.length) return null;
  return (
    <div className="rem-alert-wrap" role="alert" aria-live="assertive">
      {alerts.slice(0, 3).map((a) => (
        <div key={a.key + a.id} className="rem-alert">
          <div className="rem-alert-title">⏰ {a.title}{a.snoozed ? " (snoozed)" : ""}</div>
          {a.note && <div className="rem-alert-note">{a.note}</div>}
          <div className="rem-alert-row">
            <button type="button" className="rem-btn" onClick={() => { sound.success(); dismiss(a.key); }}>done</button>
            <button type="button" className="rem-btn ghost" onClick={() => { sound.click(); snooze(a, 10); }}>snooze 10m</button>
            <button type="button" className="rem-btn ghost" onClick={() => { sound.click(); snooze(a, 60); }}>1h</button>
            <button type="button" className="rem-btn ghost" onClick={() => { dismiss(a.key); if (open) open(); }}>open</button>
          </div>
        </div>
      ))}
    </div>
  );
}

export { ensureRepeating, remindAbout, useReminders, useReminderEngine, ReminderAlerts, syncReminders };
