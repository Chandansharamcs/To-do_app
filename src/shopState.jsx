// Shop state as a hook + the engine that applies it to the rest of the app.
import { useState, useEffect, useCallback } from "react";
import { readJSON, writeJSON } from "./lib/store.mjs";
import { STORAGE_KEY_SHOP, normalizeShop, settleFreeze, buy, canBuy } from "./lib/shop.mjs";
import { getISTDateString, setProtectedDays } from "./core.jsx";

const EVENT = "tasksh-shop";

const load = () => normalizeShop(readJSON(STORAGE_KEY_SHOP, null));
const save = (s) => writeJSON(STORAGE_KEY_SHOP, s, EVENT);

/** Shared view of the shop. All callers stay in sync through the window event. */
function useShop() {
  const [shop, setShop] = useState(load);
  useEffect(() => {
    const sync = () => setShop(load());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", sync); };
  }, []);
  const update = useCallback((fn) => { const next = normalizeShop(fn(load())); save(next); setShop(next); return next; }, []);
  return [shop, update];
}

/** Buys `item`, taking the coins through the wallet's own spend(). */
function purchase(item, coins, spend, update) {
  const chk = canBuy(load(), coins, item);
  if (!chk.ok) return chk;
  spend(chk.cost);
  update((s) => buy(s, coins, item).shop);
  return { ok: true, cost: chk.cost };
}

/** Mounted once in TodoApp. Publishes protected days to the streak maths and
 *  spends a freeze on the morning after a miss. Re-checks every few minutes so
 *  a phone left open across the 03:00 rollover still settles. */
function useShopEngine(notify) {
  const [shop, update] = useShop();
  useEffect(() => { setProtectedDays(shop.protectedDays); }, [shop.protectedDays]);
  useEffect(() => {
    const run = () => {
      const cur = load();
      if (cur.freezes <= 0) return;
      const items = [];
      // history entries are date strings (routines, vault habits, dailies) or
      // { d, t:"done"|"slip" } marks (quest habits): only completions count
      const days = (h) => h.map((e) => (typeof e === "string" ? e : e && e.t === "done" ? e.d : null)).filter(Boolean);
      for (const [key, label] of [["tasksh.routines.v1", "routine"], ["tasksh.inventory.v1", "daily"], ["tasksh.habits.v1", "habit"], ["tasksh.vaulthabits.v1", "habit"]]) {
        const list = readJSON(key, []);
        if (Array.isArray(list)) for (const it of list) if (it && Array.isArray(it.history)) items.push({ label: `${label} “${it.title || it.label || it.name || it.text || ""}”`, history: days(it.history) });
      }
      const r = settleFreeze(cur, items, getISTDateString(0));
      if (r.spent) { update(() => r.shop); if (notify) notify(`a freeze protected ${r.saved.length} streak${r.saved.length === 1 ? "" : "s"}`); }
    };
    run();
    const t = setInterval(run, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [update, notify]);
  return shop;
}

export { useShop, useShopEngine, purchase };
