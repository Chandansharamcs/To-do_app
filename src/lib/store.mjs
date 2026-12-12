// Tiny localStorage helpers for the new modules. Every read is defensive
// (private windows, quota, hand-edited JSON) and every write announces itself
// on `window` so several hooks can share one key without prop-drilling.
export function readJSON(key, fallback, storage = globalThis.localStorage) {
  try { const v = storage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
}
export function writeJSON(key, value, event, storage = globalThis.localStorage) {
  try { storage.setItem(key, JSON.stringify(value)); } catch { return false; }
  try { if (event && typeof window !== "undefined") window.dispatchEvent(new Event(event)); } catch {}
  return true;
}
