// Data schema versioning.
//
// Everything the app knows lives in localStorage under `tasksh.*` keys. Until
// now a change to the SHAPE of a stored value had to be handled by every reader
// defensively, forever. This module gives shape changes a home: bump
// SCHEMA_VERSION, add a function to MIGRATIONS keyed by the version it upgrades
// FROM, and it runs once at boot, before React reads anything.
//
// Safety rules:
//   * the raw `tasksh.*` data is copied to PREMIGRATE_KEY before the first
//     migration runs, so a bad migration is recoverable (see the crash screen);
//   * a migration that throws stops the chain and leaves the version number
//     where it was, so it retries on the next boot instead of half-applying;
//   * data written by a NEWER app version is never touched (downgrade guard).

export const SCHEMA_KEY = "tasksh.schema.v1";
export const PREMIGRATE_KEY = "tasksh.premigrate.v1";
export const SCHEMA_VERSION = 2;

// Each migration receives a tiny storage facade and must be idempotent.
//   get(key) -> parsed JSON or null, set(key, value) -> stringifies, del(key)
export const MIGRATIONS = {
  // 1 -> 2 (v92): introduces the shop, reminders and a normalised
  // `tasksh.shop.v1` wallet. Nothing to rewrite; the new keys are created
  // lazily with defaults. The step exists so that the schema key is stamped
  // and the pre-migration safety copy path is exercised on every real upgrade.
  1: () => {},
};

function facade(storage) {
  return {
    get(k) { try { const v = storage.getItem(k); return v == null ? null : JSON.parse(v); } catch { return null; } },
    set(k, v) { storage.setItem(k, JSON.stringify(v)); },
    del(k) { storage.removeItem(k); },
    raw: storage,
  };
}

function readVersion(storage) {
  try {
    const n = parseInt(storage.getItem(SCHEMA_KEY), 10);
    return Number.isFinite(n) && n > 0 ? n : 1; // existing installs predate the key: they are version 1
  } catch { return 1; }
}

function snapshotRaw(storage) {
  const out = {};
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k.startsWith("tasksh.") && k !== PREMIGRATE_KEY && k !== SCHEMA_KEY) out[k] = storage.getItem(k);
  }
  return out;
}

/** Runs pending migrations. Returns { from, to, ran: [versions], error?, downgraded? }. */
export function runMigrations(storage, migrations = MIGRATIONS, target = SCHEMA_VERSION) {
  const from = readVersion(storage);
  if (from > target) return { from, to: from, ran: [], downgraded: true };
  if (from === target) return { from, to: from, ran: [] };
  const hasData = storage.length > 0;
  if (hasData) {
    try { storage.setItem(PREMIGRATE_KEY, JSON.stringify({ at: new Date().toISOString(), from, store: snapshotRaw(storage) })); } catch { /* quota: carry on without the copy */ }
  }
  const api = facade(storage);
  const ran = [];
  let v = from;
  while (v < target) {
    const fn = migrations[v];
    try { if (fn) fn(api); } catch (e) { return { from, to: v, ran, error: String((e && e.message) || e) }; }
    ran.push(v);
    v += 1;
    try { storage.setItem(SCHEMA_KEY, String(v)); } catch {}
  }
  return { from, to: v, ran };
}

/** Restores the safety copy taken before the last migration. */
export function restorePremigrate(storage) {
  let rec = null;
  try { rec = JSON.parse(storage.getItem(PREMIGRATE_KEY)); } catch {}
  if (!rec || !rec.store) return false;
  for (const [k, v] of Object.entries(rec.store)) storage.setItem(k, v);
  storage.setItem(SCHEMA_KEY, String(rec.from || 1));
  return true;
}
