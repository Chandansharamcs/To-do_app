import React, { useEffect } from "react";
import { PET_FORMS, PetCreature } from "./pet.jsx";
import { isThemeUnlocked } from "./themes.jsx";
import { sound } from "./sound.jsx";
import { APP_VERSION } from "./questModel.jsx";
import { cumulativeXPForLevel, nativeShell } from "./quest.jsx";
import { AchievementGrid, STORAGE_KEY_DEVICE_ID } from "./daily.jsx";
import { syncPayloadUnchanged } from "./companion.jsx";


/**
 * Theme gallery. Locked themes show their requirement and live progress
 * rather than being hidden -- knowing what's coming is most of the pull.
 */
function ThemePicker({ ctl, level, totalXP, earned = [], coins = 0, onClose }) {
  const nextLevelAt = cumulativeXPForLevel(level + 1);
  const thisLevelAt = cumulativeXPForLevel(level);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <span className="sheet-title">themes</span>
          <button className="sheet-close" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="theme-grid">
          {ctl.themes.map((t) => {
            const unlocked = isThemeUnlocked(t, level);
            const active = ctl.themeId === t.id;
            // progress from the level *before* the requirement, so the bar
            // reflects the current climb rather than all-time XP
            const needAt = cumulativeXPForLevel(t.unlockLevel);
            const prevAt = cumulativeXPForLevel(Math.max(1, t.unlockLevel - 1));
            const pct = unlocked ? 100
              : Math.max(0, Math.min(99, Math.round(((totalXP - prevAt) / (needAt - prevAt)) * 100)));
            return (
              <button
                key={t.id}
                className={`theme-card ${active ? "active" : ""} ${unlocked ? "" : "locked"}`}
                onClick={() => { if (unlocked) { ctl.setThemeId(t.id); sound.success(); } else { sound.error(); } }}
                disabled={!unlocked}
              >
                <span className="theme-swatch">
                  {/* Three flat bands, in the order the theme uses them. A
                      blend promised a colour the app never actually shows. */}
                  <i className="sw-band" style={{ background: t.colors.bg }} />
                  <i className="sw-band" style={{ background: t.colors.panel }} />
                  <i className="sw-band" style={{ background: t.colors.accent }} />
                  {!unlocked && (
                    <svg viewBox="0 0 24 24" width="15" height="15" className="theme-lock">
                      <rect x="5" y="11" width="14" height="9" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
                      <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="2" />
                    </svg>
                  )}
                  {active && <span className="theme-active-dot" />}
                </span>
                <span className="theme-name">{t.name}</span>
                {unlocked ? (
                  <span className="theme-blurb">{t.blurb}</span>
                ) : (
                  <>
                    <span className="theme-req">level {t.unlockLevel}</span>
                    <span className="theme-bar"><span className="theme-bar-fill" style={{ width: `${pct}%` }} /></span>
                    <span className="theme-pct">{pct}%</span>
                  </>
                )}
              </button>
            );
          })}
        </div>

        <div className="sheet-sub">
          level {level} · {Math.max(0, nextLevelAt - totalXP)} XP to level {level + 1}
        </div>

        <div className="ach-section">
          <AchievementGrid earned={earned} coins={coins} />
        </div>

        <div className="sheet-foot">
          theme colours follow your level · currently <b>{ctl.phase.label}</b>
        </div>
      </div>
    </div>
  );
}

function PetStatBar({ label, value, color }) {
  return (
    <div className="pet-stat">
      <div className="pet-stat-top">
        <span className="pet-stat-label">{label}</span>
        <span className="pet-stat-val">{Math.round(value)}</span>
      </div>
      <div className="pet-stat-track">
        <div className="pet-stat-fill" style={{ width: `${value}%`, background: color }} />
      </div>
    </div>
  );
}

/** Full-screen celebration when the pet reaches a new form. */
function EvolutionOverlay({ from, to, petName, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 5200);
    return () => clearTimeout(t);
  }, [onDone]);
  const nf = PET_FORMS[to];
  return (
    <div className="evo-backdrop" onClick={onDone}>
      <div className="screen-pulse" />
      <div className="burst" />
      <div className="evo-card" onClick={(e) => e.stopPropagation()}>
        <div className="evo-kicker">evolution</div>
        <div className="evo-stage-row">
          <div className="evo-old"><PetCreature stage={from} mood="content" size={72} animate={false} /></div>
          <span className="evo-arrow">→</span>
          <div className="evo-new"><PetCreature stage={to} mood="joyful" size={132} evolving /></div>
        </div>
        <div className="evo-name">{petName} became <b>{nf.name}</b></div>
        <div className="evo-title">{nf.title}</div>
        <button className="evo-btn" onClick={onDone}>continue</button>
      </div>
    </div>
  );
}


// ---- push notifications config ----
// 1. Deploy the Cloudflare Worker (see /worker/ in the handoff) and paste its
//    URL here, e.g. "https://tasksh-notify.yourname.workers.dev"
// 2. This public key must exactly match the VAPID_PUBLIC_KEY the worker was
//    generated with (they're a matched keypair — the private half lives only
//    in the worker's secrets, never in this client bundle).
const NOTIFY_WORKER_URL = "https://tasksh-notify.techcraftor.workers.dev";
const VAPID_PUBLIC_KEY = "BO6-Y8l-bh_WOLy4A7zYXX_8cAPCYiY2gzlkn7kuWqMlvK921aU5IebajkHiQlRuQaoOQxSjfIAFj--bO_Vvyi0";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

function getDeviceId() {
  let id = localStorage.getItem(STORAGE_KEY_DEVICE_ID);
  if (!id) {
    id = "dev_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    localStorage.setItem(STORAGE_KEY_DEVICE_ID, id);
  }
  return id;
}

async function subscribeToPush() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    throw new Error("Push notifications aren't supported in this browser.");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Notification permission was not granted.");
  }
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    });
  }
  const deviceId = getDeviceId();
  const res = await fetch(`${NOTIFY_WORKER_URL}/subscribe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deviceId, subscription: sub.toJSON() }),
  });
  if (!res.ok) throw new Error("Worker rejected the subscription (check NOTIFY_WORKER_URL).");
  return true;
}

async function unsubscribeFromPush() {
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) await sub.unsubscribe();
  } catch {}
  const deviceId = getDeviceId();
  try {
    await fetch(`${NOTIFY_WORKER_URL}/unsubscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId }),
    });
  } catch {}
}

const STORAGE_KEY_SYNC_SENT = "tasksh.syncsent.v1";

/** Pushes the schedule to the worker, but only when it has actually changed.
 *
 *  v46: this used to POST unconditionally from an effect keyed on `routines`,
 *  which meant one KV write per app open plus one per routine tick — the same
 *  bytes, over and over. Cloudflare's free KV tier allows 1,000 writes a day
 *  across the WHOLE worker, so the schedule sync was quietly eating the
 *  budget that cloud backup and the pomodoro timer also draw on. Measured
 *  symptom: `POST /sync` returning
 *  `500 {"error":"KV put() limit exceeded for the day."}`, which also takes
 *  backup down, because a quota is per-account and not per-route.
 *
 *  The fix is a dedupe, not a throttle: a throttle would still spend writes
 *  on an unchanged schedule, and would delay a real edit. The last payload
 *  that the worker ACKed is kept, and an identical one is simply not sent.
 *  Marked sent only on a 2xx, so a failed push retries on the next change.
 */
/** v91: is a version string older than another? "5.31.0" vs "5.36.0". */
function versionOlderThan(a, b) {
  const pa = String(a || "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) < (pb[i] || 0)) return true;
    if ((pa[i] || 0) > (pb[i] || 0)) return false;
  }
  return false;
}

/**
 * v91: throw away a downloaded bundle that is OLDER than the app that is
 * running, and never let the WebView serve it again.
 *
 * The in-app updater (v79) writes `bundle.js` into app storage, and the shell
 * serves that file in preference to the copy inside the APK. Nothing compared
 * the two, so a bundle downloaded weeks ago kept shadowing every APK installed
 * afterwards: the window said 5.36.0 and the code inside was 5.31.0. He
 * reported the same notification bug three times because of it, and every
 * "verified" claim I made was true of a build his phone was not running.
 *
 * The rule now: an OTA bundle is only ever NEWER than the APK. If the version
 * read off the downloaded file is not newer than APP_VERSION, it is deleted and
 * the app restarts on the copy that shipped. A bundle whose version cannot be
 * read at all is also deleted -- unreadable is not a reason to trust it.
 */
/** A module-level latch: this check must survive a reload without ever
 *  becoming a loop. The WebView can serve the deleted file from its own cache
 *  on the very next load, so "delete then reload" is not guaranteed to converge
 *  on the first try -- and a reload from before React mounts can repeat
 *  forever. One attempt per page load, plus a session-scale backstop. */
let __bundleChecked = false;

async function dropStaleBundle() {
  const n = nativeShell();
  if (!n || !n.bundleInfo) return { dropped: false, reason: "no shell" };
  if (__bundleChecked) return { dropped: false, reason: "already checked" };
  __bundleChecked = true;
  let info = null;
  try { info = await n.bundleInfo(); } catch { return { dropped: false, reason: "no info" }; }
  if (!info || !info.bytes) return { dropped: false, reason: "nothing downloaded" };
  const found = String(info.version || "");
  const stale = !found || !versionOlderThan(APP_VERSION, found);
  if (!stale) return { dropped: false, reason: "newer", version: found };
  try { if (n.bundleClear) await n.bundleClear(); } catch { return { dropped: false, reason: "clear failed" }; }
  return { dropped: true, version: found || "unreadable" };
}

async function syncRoutinesToWorker(routines, { force = false } = {}) {
  const deviceId = getDeviceId();
  const body = JSON.stringify({
    deviceId,
    // duration is included for the widget: it needs to know whether a
    // routine is running *now* and how far through it you are, which the
    // start time alone cannot tell it
    routines: (routines || []).map((r) => ({ id: r.id, time: r.time, label: r.label, duration: r.duration })),
  });

  if (!force && syncPayloadUnchanged(body)) return { skipped: true };

  try {
    const res = await fetch(`${NOTIFY_WORKER_URL}/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
    if (res && res.ok) {
      try { localStorage.setItem(STORAGE_KEY_SYNC_SENT, body); } catch {}
      return { sent: true };
    }
    return { sent: false, status: res && res.status };
  } catch {
    return { sent: false };
  }
}

export { EvolutionOverlay, NOTIFY_WORKER_URL, PetStatBar, STORAGE_KEY_SYNC_SENT, ThemePicker, dropStaleBundle, getDeviceId, subscribeToPush, syncRoutinesToWorker, unsubscribeFromPush };
