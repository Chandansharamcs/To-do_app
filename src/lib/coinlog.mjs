// Coin history (v94): every wallet change, newest last, capped. Pure + a tiny storage wrapper.
import { readJSON, writeJSON } from "./store.mjs";
export const STORAGE_KEY_COINLOG = "tasksh.coinlog.v1";
export const MAX_LOG = 100;

export function cleanLog(raw) {
  return (Array.isArray(raw) ? raw : []).filter((e) => e && Number.isFinite(e.t) && Number.isFinite(e.n) && e.n !== 0).slice(-MAX_LOG)
    .map((e) => ({ t: e.t, n: Math.round(e.n), why: typeof e.why === "string" ? e.why.slice(0, 40) : "" }));
}
export function appendLog(log, entry) {
  if (!entry || !Number.isFinite(entry.n) || entry.n === 0) return cleanLog(log);
  return cleanLog([...cleanLog(log), entry]);
}
export function summarise(log, sinceMs) {
  let earned = 0, spent = 0;
  for (const e of cleanLog(log)) if (e.t >= sinceMs) { if (e.n > 0) earned += e.n; else spent -= e.n; }
  return { earned, spent };
}
export const recordCoins = (n, why = "") => writeJSON(STORAGE_KEY_COINLOG, appendLog(readJSON(STORAGE_KEY_COINLOG, []), { t: Date.now(), n, why }), "tasksh-coinlog");
export const readCoinLog = () => cleanLog(readJSON(STORAGE_KEY_COINLOG, []));
