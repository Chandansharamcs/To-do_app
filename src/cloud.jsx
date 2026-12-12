import React, { useState, useRef, useEffect } from "react";
import { sound } from "./sound.jsx";
import { STORAGE_CAP_BYTES } from "./vault.jsx";
import { STORAGE_KEY_AI_KEY, STORAGE_KEY_DEVICE_ID, STORAGE_KEY_HABITS, STORAGE_KEY_INVENTORY, STORAGE_KEY_ROUTINES } from "./daily.jsx";
import { NOTIFY_WORKER_URL } from "./overlays.jsx";
import { STORAGE_KEY_AI_KEYS } from "./companion.jsx";
import { loadStored } from "./tools.jsx";



// ============================================================
// CLOUD BACKUP (v38)
// ============================================================
// Clearing site data used to be the only reliable way to force new code onto
// the phone -- and clearing site data also deletes localStorage, which is the
// entire app. Two fixes ship together: this one makes a wipe survivable, and
// the update path below makes a wipe unnecessary in the first place.
//
// Threat model: the ciphertext sits in a KV namespace behind a URL whose only
// secret is a 10-character id. Ids leak -- deviceId used to be printed in the
// app for the widget feed, and anything printed once is public forever. So
// the id is treated as public and the payload is encrypted on this device
// under a key derived from a 16-character recovery code that is never sent
// anywhere. Lose the code and the backup is unreadable. That is the trade,
// and the UI says so in words rather than burying it.

const STORAGE_KEY_CLOUD = "tasksh.cloud.v1";

// Crockford base32: no i, l, o or u. This code gets read off one screen and
// typed into another phone, and 1/l and 0/o are exactly where that fails.
const CLOUD_ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";
const CLOUD_ID_LEN = 10;
const CLOUD_SECRET_LEN = 16;
const CLOUD_ROUNDS = 200000;
const CLOUD_MIN_GAP_MS = 60 * 60 * 1000;

// Keys that must never ride inside a file the user might hand to someone.
// The cloud config is in here because it holds the recovery code: a plaintext
// export containing the code that decrypts the cloud copy would undo the
// whole point of encrypting it.
const SENSITIVE_KEYS = [STORAGE_KEY_AI_KEY, STORAGE_KEY_AI_KEYS, STORAGE_KEY_CLOUD];

function randomToken(len) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = "";
  // 256 is a whole multiple of 32, so `% 32` is unbiased here. With a 31- or
  // 33-character alphabet this would quietly favour the first few letters.
  for (let i = 0; i < len; i++) out += CLOUD_ALPHABET[bytes[i] % CLOUD_ALPHABET.length];
  return out;
}

function makeRecoveryKey() {
  return `tsh-${randomToken(CLOUD_ID_LEN)}-${randomToken(CLOUD_SECRET_LEN)}`;
}

/** Tolerant on input, strict on shape. Spaces, case and the classic
 *  i/l/1 and o/0 mix-ups are normalised; anything else is rejected rather
 *  than silently deriving the wrong key and reporting "wrong code". */
function parseRecoveryKey(raw) {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[il]/g, "1")
    .replace(/o/g, "0");
  const m = cleaned.match(/^tsh-([0-9a-z]{10})-([0-9a-z]{16})$/);
  return m ? { id: m[1], secret: m[2] } : null;
}

/** Throttle for the automatic push. A clock that jumped backwards must not
 *  wedge backups off forever, so a future `lastAt` counts as due. */
function shouldPushBackup(lastAt, now, gapMs = CLOUD_MIN_GAP_MS) {
  if (typeof lastAt !== "number" || !isFinite(lastAt) || lastAt <= 0) return true;
  if (lastAt > now) return true;
  return now - lastAt >= gapMs;
}

function bytesToB64(bytes) {
  let s = "";
  const CHUNK = 0x8000; // apply() on a 60KB array blows the argument limit
  for (let i = 0; i < bytes.length; i += CHUNK) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(s);
}

function b64ToBytes(b64) {
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function deriveCloudKey(secret, salt) {
  const material = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: CLOUD_ROUNDS, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/** -> "v1.<salt>.<iv>.<ciphertext>", all base64. The version prefix is there
 *  so a future format change can be detected instead of mis-parsed. */
async function encryptBackup(plaintext, secret) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveCloudKey(secret, salt);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plaintext))
  );
  return ["v1", bytesToB64(salt), bytesToB64(iv), bytesToB64(ct)].join(".");
}

async function decryptBackup(blob, secret) {
  const parts = String(blob || "").split(".");
  if (parts.length !== 4 || parts[0] !== "v1") throw new Error("unrecognised backup format");
  const key = await deriveCloudKey(secret, b64ToBytes(parts[1]));
  let plain;
  try {
    // AES-GCM authenticates: a wrong key fails here rather than returning
    // plausible rubbish, which is the whole reason for GCM over CBC.
    plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64ToBytes(parts[2]) }, key, b64ToBytes(parts[3])
    );
  } catch {
    throw new Error("wrong recovery code");
  }
  return new TextDecoder().decode(plain);
}

/** Sweeps localStorage instead of naming keys. Any feature that adds a key
 *  is backed up automatically -- a hand-maintained list is a list that will
 *  be out of date on the one day it matters. */
function collectStore(full, alwaysSkip) {
  const skip = alwaysSkip || [];
  const store = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !k.startsWith("tasksh.")) continue;
    if (skip.indexOf(k) !== -1) continue;
    if (!full && SENSITIVE_KEYS.indexOf(k) !== -1) continue;
    store[k] = localStorage.getItem(k);
  }
  return store;
}

/** v84: what storage actually holds, in real bytes.
 *  localStorage counts characters, and UTF-16 characters are not bytes, so the
 *  only honest measure is to weigh the exact serialised value. The ceiling is
 *  the browser's, per site -- 5 MB -- and it is not the cloud's, which is why
 *  a backup can be big while the store is still small, and vice versa.
 *  (The constant lives next to StorageRow, so there is one number, not two.) */
function storageInventory() {
  const rows = [];
  let bytes = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !k.startsWith("tasksh.")) continue;
    const v = localStorage.getItem(k) || "";
    let n = 0;
    try { n = new Blob([v]).size; } catch { n = v.length * 2; }
    bytes += n;
    rows.push({ key: k, bytes: n });
  }
  rows.sort((a, b) => b.bytes - a.bytes);
  return {
    rows,
    bytes,
    cap: STORAGE_CAP_BYTES,
    pct: Math.min(100, Math.round((bytes / STORAGE_CAP_BYTES) * 1000) / 10),
  };
}

/** v84: how much history a backup really carries.
 *
 *  The seven-day dots are not a key of their own -- each routine, quest and
 *  habit carries its own `history` array of `{d, t}` day marks. "Blank after
 *  restore" is therefore a countable thing: count the marks and the count is
 *  either the same as before or it is zero, and there is nothing to argue
 *  about in between. */
function backupDepth(store) {
  const read = (k) => {
    try { const v = JSON.parse(store[k]); return v; } catch { return null; }
  };
  const marks = (list) => {
    if (!Array.isArray(list)) return 0;
    let n = 0;
    for (const it of list) {
      if (it && Array.isArray(it.history)) n += it.history.length;
    }
    return n;
  };
  const routines = read(STORAGE_KEY_ROUTINES);
  const quests = read(STORAGE_KEY_INVENTORY);
  const habits = read(STORAGE_KEY_HABITS);
  return {
    routines: Array.isArray(routines) ? routines.length : 0,
    routineDays: marks(routines),
    quests: Array.isArray(quests) ? quests.length : 0,
    questDays: marks(quests),
    habits: Array.isArray(habits) ? habits.length : 0,
    habitDays: marks(habits),
  };
}

/** v84: one plain sentence for the vault, because a table of six numbers is
 *  how a person stops reading. */
function backupDepthLine(d) {
  if (!d) return "";
  const parts = [];
  if (d.routines) parts.push(`${d.routines} routines · ${d.routineDays} marked days`);
  if (d.quests) parts.push(`${d.quests} quests · ${d.questDays} marked days`);
  if (d.habits) parts.push(`${d.habits} habits · ${d.habitDays} marked days`);
  return parts.length ? parts.join("  ·  ") : "nothing to restore yet";
}

/** v84: reads every key back and compares it to what was meant to be there.
 *  A restore that reports success without this is a restore that lies. */
function verifyRestore(store) {
  const bad = [];
  for (const k of Object.keys(store || {})) {
    if (!k.startsWith("tasksh.")) continue;
    if (k === STORAGE_KEY_DEVICE_ID || k === STORAGE_KEY_CLOUD) continue;
    const got = localStorage.getItem(k);
    if (got == null || got.length !== String(store[k]).length) bad.push(k);
  }
  return bad;
}

/** The cloud snapshot. API keys ride along ONLY when the user has opted in
 *  (cfg.withKeys, a switch in the backup row): a stolen recovery code should
 *  not also be a stolen AI key. The cloud config itself is never included --
 *  a backup that contains its own decryption key is not encrypted. */
function buildCloudSnapshot() {
  let withKeys = false;
  try { withKeys = !!JSON.parse(localStorage.getItem(STORAGE_KEY_CLOUD) || "null").withKeys; } catch {}
  return JSON.stringify({
    app: "tasks.sh",
    version: 2,
    exportedAt: new Date().toISOString(),
    containsKeys: withKeys,
    store: collectStore(withKeys, [STORAGE_KEY_DEVICE_ID, STORAGE_KEY_CLOUD]),
  });
}

function readCloudConfig() {
  const cfg = loadStored(STORAGE_KEY_CLOUD, null);
  if (!cfg || typeof cfg !== "object" || !cfg.id || !cfg.secret) return null;
  return cfg;
}

function writeCloudConfig(patch) {
  const next = { ...(readCloudConfig() || {}), ...patch };
  try { localStorage.setItem(STORAGE_KEY_CLOUD, JSON.stringify(next)); } catch {}
  // The vault row and the background pusher both hold their own copy; this
  // keeps them from drifting without threading state through six components.
  try { window.dispatchEvent(new Event("tasksh-cloud")); } catch {}
  return next;
}

function clearCloudConfig() {
  try { localStorage.removeItem(STORAGE_KEY_CLOUD); } catch {}
  try { window.dispatchEvent(new Event("tasksh-cloud")); } catch {}
}

async function cloudPush(cfg, plaintext) {
  const blob = await encryptBackup(plaintext, cfg.secret);
  const res = await fetch(`${NOTIFY_WORKER_URL}/backup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: cfg.id, blob }),
  });
  let body = {};
  try { body = await res.json(); } catch { /* keep the status code as the message */ }

  // 429 means a push succeeded within the last five minutes -- i.e. the
  // backup is already there. v38 painted that red and said "too soon", so
  // tapping the button right after turning it on looked like a failure when
  // the automatic first push had in fact just worked.
  if (res.status === 429) {
    const err = new Error("already saved");
    err.alreadySaved = true;
    err.retryInMs = body.retryInMs || 0;
    throw err;
  }
  if (!res.ok) throw new Error(body.error || `push failed (${res.status})`);
  return { at: body.at || Date.now(), size: body.size || blob.length };
}

async function cloudFetch(id, opts) {
  const o = opts || {};
  const q = new URLSearchParams({ id });
  if (o.meta) q.set("meta", "1");
  if (o.prev) q.set("prev", "1");
  const res = await fetch(`${NOTIFY_WORKER_URL}/backup?${q.toString()}`);
  let body = {};
  try { body = await res.json(); } catch { /* fall through */ }
  if (res.status === 404) throw new Error("no backup stored for that code");
  if (!res.ok) throw new Error(body.error || `fetch failed (${res.status})`);
  return body;
}

/** Writes a restored store back and reloads. Reloading is deliberate: half
 *  these keys are only read inside a useState initialiser, so setting them
 *  without a reload leaves the UI showing yesterday's numbers. */
function applyRestoredStore(store) {
  const keys = Object.keys(store || {}).filter((k) => k.startsWith("tasksh."));
  let written = 0;
  for (const k of keys) {
    if (k === STORAGE_KEY_DEVICE_ID) continue; // never clone a device id
    if (k === STORAGE_KEY_CLOUD) continue;     // the code just typed in wins
    try { localStorage.setItem(k, store[k]); written++; } catch {}
  }
  return written;
}

function fmtAgo(ts, now) {
  if (!ts) return "never";
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

function fmtSize(bytes) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

/** Background pusher. Runs on mount and whenever the app comes back to the
 *  foreground, throttled to once an hour, and stays silent on failure --
 *  a backup that interrupts you to complain about wifi is worse than no
 *  backup. Failures surface in the vault row, which is where you'd look. */
function useCloudAutoBackup() {
  useEffect(() => {
    let stopped = false;

    const run = async () => {
      if (stopped) return;
      const cfg = readCloudConfig();
      if (!cfg) return;
      if (!shouldPushBackup(cfg.lastAt, Date.now())) return;
      try {
        const out = await cloudPush(cfg, buildCloudSnapshot());
        if (!stopped) writeCloudConfig({ lastAt: out.at, lastSize: out.size, lastError: null });
      } catch (err) {
        if (stopped) return;
        if (err.alreadySaved) writeCloudConfig({ lastError: null });
        else writeCloudConfig({ lastError: String(err.message || err) });
      }
    };

    const onVis = () => { if (!document.hidden) run(); };
    // A couple of seconds after boot: the first paint should not wait on
    // PBKDF2 and a network round trip.
    const t = setTimeout(run, 2500);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stopped = true;
      clearTimeout(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
}

function CloudBackupRow() {
  const [cfg, setCfg] = useState(() => readCloudConfig());
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [restoring, setRestoring] = useState(false);
  const [entry, setEntry] = useState("");
  const [preview, setPreview] = useState(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);

  useEffect(() => {
    const sync = () => setCfg(readCloudConfig());
    window.addEventListener("tasksh-cloud", sync);
    return () => window.removeEventListener("tasksh-cloud", sync);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const key = cfg ? `tsh-${cfg.id}-${cfg.secret}` : "";

  const turnOn = () => {
    const parsed = parseRecoveryKey(makeRecoveryKey());
    setCfg(writeCloudConfig({ id: parsed.id, secret: parsed.secret, lastAt: 0 }));
    setRevealed(true);
    setMsg({ type: "ok", text: "first backup running in the background…" });
    sound.click();
  };

  const turnOff = () => {
    clearCloudConfig();
    setCfg(null);
    setRevealed(false);
    setMsg(null);
    sound.click();
  };

  const backupNow = async () => {
    if (!cfg || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const out = await cloudPush(cfg, buildCloudSnapshot());
      setCfg(writeCloudConfig({ lastAt: out.at, lastSize: out.size, lastError: null }));
      setMsg({ type: "ok", text: `pushed ${fmtSize(out.size)}` });
    } catch (err) {
      if (err.alreadySaved) {
        const mins = Math.ceil((err.retryInMs || 0) / 60000);
        setMsg({ type: "ok", text: `already saved ${fmtAgo(cfg.lastAt, Date.now())}${mins ? ` · next in ${mins}m` : ""}` });
      } else {
        setMsg({ type: "err", text: String(err.message || err) });
      }
    } finally {
      setBusy(false);
    }
  };

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
      sound.click();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => { setCopied(false); timer.current = null; }, 2000);
    } catch {
      setRevealed(true); // clipboard blocked -- the code is on screen anyway
    }
  };

  const lookup = async () => {
    const parsed = parseRecoveryKey(entry);
    if (!parsed) {
      setMsg({ type: "err", text: "that doesn't look like a recovery code" });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const rec = await cloudFetch(parsed.id, {});
      const plain = await decryptBackup(rec.blob, parsed.secret);
      const parsedJson = JSON.parse(plain);
      const store = parsedJson.store || {};
      setPreview({ parsed, rec, store, keys: Object.keys(store).length, when: parsedJson.exportedAt });
      setMsg(null);
    } catch (err) {
      setPreview(null);
      setMsg({ type: "err", text: String(err.message || err) });
    } finally {
      setBusy(false);
    }
  };

  const applyRestore = () => {
    if (!preview) return;

    // Adopt the code that was just used FIRST, so this device keeps the same
    // backup line instead of silently starting a second one. The old order
    // wrote it after the store, which a reload could beat.
    writeCloudConfig({
      id: preview.parsed.id,
      secret: preview.parsed.secret,
      lastAt: preview.rec.at || 0,
      lastSize: preview.rec.size || 0,
      lastError: null,
    });

    const written = applyRestoredStore(preview.store);
    const bad = verifyRestore(preview.store);

    // Leave a note the next mount can read, because the screen is about to be
    // replaced -- there is no state left to show a message in.
    const depth = backupDepth(preview.store);
    try {
      sessionStorage.setItem("tasksh.restored.v1", JSON.stringify({
        at: Date.now(), keys: written, bad: bad.length, depth,
      }));
    } catch {}

    if (bad.length) {
      // The one case worth not reloading for: say which keys did not stick.
      setMsg({ type: "err", text: `${bad.length} of ${written} keys did not save: ${bad.slice(0, 3).join(", ")}` });
      return;
    }

    // v84: no delay. The 700ms that used to sit here is exactly the window in
    // which the still-mounted screens ran their save effects against the old
    // state and wrote the empty version back over the restore -- that is why
    // the seven-day dots came back blank. Replace, do not reload: no history.
    window.location.replace(window.location.href);
  };

  const now = Date.now();

  return (
    <>
      <div className="section-header"><span>CLOUD-BACKUP</span></div>
      <div className="note-card cloud-card">
        <div className="note-head">
          <span className="note-prompt">~/backup</span>
          <span className="note-when">
            {cfg ? `${fmtAgo(cfg.lastAt, now)}${cfg.lastSize ? ` · ${fmtSize(cfg.lastSize)}` : ""}` : "off"}
          </span>
        </div>

        {!cfg && !restoring && (
          <pre className="note-body">
            an encrypted copy, pushed hourly. the code below is the only way
            to read it back — the server cannot.
          </pre>
        )}

        {cfg && (
          <pre className="note-body cloud-key">
            {revealed ? key : "recovery code hidden · tap reveal"}
          </pre>
        )}

        {cfg && revealed && (
          <pre className="note-body cloud-warn">
            save this somewhere off the phone. without it the backup is
            unreadable — that is what makes it safe to store.
          </pre>
        )}

        {cfg && cfg.lastError && (
          <pre className="note-body cloud-warn">last push failed: {cfg.lastError}</pre>
        )}

        {restoring && (
          <>
            <input
              className="cloud-input"
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
              placeholder="tsh-xxxxxxxxxx-xxxxxxxxxxxxxxxx"
              spellCheck="false"
              autoCapitalize="none"
              autoComplete="off"
              aria-label="recovery code"
            />
            {preview && (
              <pre className="note-body cloud-preview">
                {`${preview.keys} keys · ${fmtSize(preview.rec.size)} · saved ${fmtAgo(preview.rec.at, now)}`}
                {"\n"}applying overwrites everything on this device.
              </pre>
            )}
          </>
        )}

        {cfg && !restoring && (
          <label className="cloud-keys-opt">
            <input
              type="checkbox"
              checked={!!cfg.withKeys}
              onChange={(e) => { setCfg(writeCloudConfig({ withKeys: e.target.checked })); sound.click(); }}
            />
            <span>include AI keys in the backup (off by default)</span>
          </label>
        )}

        {msg && <pre className={`note-body cloud-msg ${msg.type}`}>{msg.text}</pre>}

        <div className="note-actions">
          {!cfg && !restoring && (
            <button className="note-btn save" onClick={turnOn}>turn on</button>
          )}
          {cfg && !restoring && (
            <>
              <button className="note-btn" onClick={() => { setRevealed((v) => !v); sound.click(); }}>
                {revealed ? "hide" : "reveal"}
              </button>
              <button className="note-btn" onClick={copyKey}>{copied ? "copied" : "copy code"}</button>
              <button className="note-btn save" onClick={backupNow} disabled={busy}>
                {busy ? "pushing…" : "back up now"}
              </button>
            </>
          )}
          {!restoring && (
            <button className="note-btn" onClick={() => { setRestoring(true); setMsg(null); sound.click(); }}>
              restore
            </button>
          )}
          {restoring && (
            <>
              <button className="note-btn" onClick={lookup} disabled={busy}>
                {busy ? "checking…" : "look up"}
              </button>
              {preview && (
                <button className="note-btn danger" onClick={applyRestore}>apply</button>
              )}
              <button
                className="note-btn"
                onClick={() => { setRestoring(false); setPreview(null); setEntry(""); setMsg(null); sound.click(); }}
              >
                cancel
              </button>
            </>
          )}
          {cfg && !restoring && (
            <button className="note-btn danger" onClick={turnOff}>turn off</button>
          )}
        </div>
      </div>
    </>
  );
}

export { CloudBackupRow, backupDepth, backupDepthLine, collectStore, fmtAgo, fmtSize, readCloudConfig, storageInventory, useCloudAutoBackup };
