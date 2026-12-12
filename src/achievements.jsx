import { recordCoins } from "./lib/coinlog.mjs";
import { useState, useEffect, useCallback } from "react";
import { STORAGE_KEY_LINKS } from "./links.jsx";
import { sound } from "./sound.jsx";
import { loadStored } from "./tools.jsx";


function useLinks() {
  const [links, setLinks] = useState(() => loadStored(STORAGE_KEY_LINKS, []));
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_LINKS, JSON.stringify(links)); } catch {}
  }, [links]);
  return { links, setLinks };
}

// ============================================================
// ACHIEVEMENTS, COINS & LEVEL REWARDS (v24)
//
// All three share one idea: progress should be *noticed*. Achievements are
// evaluated from existing data rather than tracked incrementally, so they
// can be added retroactively and can never desync -- same principle as XP.
// ============================================================

// Misc one-off flags that don't warrant their own key: which level the user
// has already been congratulated for, hidden-achievement triggers, counters.
const STORAGE_KEY_META = "tasksh.meta.v1";

function saveMeta(patch) {
  try {
    const cur = loadStored(STORAGE_KEY_META, {});
    localStorage.setItem(STORAGE_KEY_META, JSON.stringify({ ...cur, ...patch }));
  } catch {}
}

function bumpMeta(key, by = 1) {
  const cur = loadStored(STORAGE_KEY_META, {});
  saveMeta({ [key]: (cur[key] || 0) + by });
}

const STORAGE_KEY_ACH = "tasksh.achievements.v1";
const STORAGE_KEY_WALLET = "tasksh.wallet.v1";

/**
 * Each achievement is a pure predicate over a snapshot of app state.
 * `hidden: true` means it isn't listed until earned -- discovering one
 * should feel like finding something, not ticking a checklist.
 */
const ACHIEVEMENTS = [
  // --- visible: the obvious ladder ---
  { id: "first_task",   icon: "◇", name: "First Step",      desc: "complete your first task",              coins: 10,  test: (s) => s.tasksDone >= 1 },
  { id: "ten_tasks",    icon: "◈", name: "Getting Going",   desc: "complete 10 tasks",                     coins: 25,  test: (s) => s.tasksDone >= 10 },
  { id: "streak_7",     icon: "▲", name: "One Week",        desc: "hold a 7-day streak",                   coins: 40,  test: (s) => s.bestStreak >= 7 },
  { id: "streak_30",    icon: "▲", name: "One Month",       desc: "hold a 30-day streak",                  coins: 120, test: (s) => s.bestStreak >= 30 },
  { id: "streak_100",   icon: "★", name: "Centurion",       desc: "hold a 100-day streak",                 coins: 500, test: (s) => s.bestStreak >= 100 },
  { id: "level_5",      icon: "◆", name: "Finding Rhythm",  desc: "reach level 5",                         coins: 30,  test: (s) => s.level >= 5 },
  { id: "level_10",     icon: "◆", name: "Committed",       desc: "reach level 10",                        coins: 80,  test: (s) => s.level >= 10 },
  { id: "level_20",     icon: "✦", name: "Ascendant",       desc: "reach level 20",                        coins: 400, test: (s) => s.level >= 20 },
  { id: "perfect_day",  icon: "●", name: "Clean Sweep",     desc: "complete every habit in one day",       coins: 35,  test: (s) => s.totalHabits > 0 && s.doneToday >= s.totalHabits },
  { id: "full_routine", icon: "▣", name: "On Schedule",     desc: "complete every routine in one day",     coins: 45,  test: (s) => s.totalRoutines > 0 && s.routinesDoneToday >= s.totalRoutines },
  { id: "vault_5",      icon: "▢", name: "Vault Keeper",    desc: "keep 5 habits in the vault",            coins: 20,  test: (s) => s.vaultCount >= 5 },
  { id: "bond_max",     icon: "♡", name: "Inseparable",     desc: "reach maximum friendship with your pet", coins: 150, test: (s) => s.friendship >= 95 },
  { id: "evolved",      icon: "✧", name: "Metamorphosis",   desc: "see your pet evolve",                   coins: 25,  test: (s) => s.petStage >= 1 },
  { id: "final_form",   icon: "✦", name: "Guardian",        desc: "reach your pet's final form",           coins: 350, test: (s) => s.petStage >= 6 },

  // --- hidden: found, not pursued ---
  { id: "early_bird",   icon: "☀", name: "Before Sunrise",  desc: "finish something before 6am",           coins: 60,  hidden: true, test: (s) => s.earlyFinish },
  { id: "night_owl",    icon: "☾", name: "Night Shift",     desc: "finish something after midnight",       coins: 60,  hidden: true, test: (s) => s.lateFinish },
  { id: "chatterbox",   icon: "◌", name: "Good Company",    desc: "have 50 conversations with your pet",   coins: 90,  hidden: true, test: (s) => s.chats >= 50 },
  { id: "themed",       icon: "◐", name: "Interior Design", desc: "unlock every theme",                    coins: 200, hidden: true, test: (s) => s.level >= 20 },
  { id: "calm_soul",    icon: "◯", name: "Stillness",       desc: "use calm mode 10 times",                coins: 70,  hidden: true, test: (s) => s.calmSessions >= 10 },
  { id: "comeback",     icon: "↻", name: "Back Again",      desc: "return after a week away",              coins: 50,  hidden: true, test: (s) => s.returnedAfterGap },
  { id: "wealthy",      icon: "◉", name: "Saver",           desc: "hold 1000 coins at once",               coins: 100, hidden: true, test: (s) => s.coins >= 1000 },
];

function achievementById(id) {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

/**
 * Evaluates every achievement against the snapshot and returns the ids that
 * are newly satisfied. Pure: callers decide what to do with the result.
 */
function evaluateAchievements(snapshot, earnedIds) {
  const have = new Set(earnedIds);
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (have.has(a.id)) continue;
    let ok = false;
    try { ok = !!a.test(snapshot); } catch { ok = false; }
    if (ok) fresh.push(a.id);
  }
  return fresh;
}

// Coins are a soft currency: earned from achievements and level-ups, spent
// on nothing yet by design -- v24 establishes the economy, spending comes
// later. Keeping them purely additive avoids balance problems now.
const LEVEL_COIN_REWARD = (level) => 20 + level * 5;

/**
 * Owns achievements + the coin wallet. Achievements are evaluated from a
 * snapshot on every meaningful change, so adding a new one later awards it
 * retroactively rather than only counting from the moment it shipped.
 */
function useAchievements(snapshot) {
  const [earned, setEarned] = useState(() => loadStored(STORAGE_KEY_ACH, []));
  const [wallet, setWallet] = useState(() => loadStored(STORAGE_KEY_WALLET, { coins: 0 }));
  const [queue, setQueue] = useState([]);   // ids waiting to be celebrated

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_ACH, JSON.stringify(earned)); } catch {}
  }, [earned]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_WALLET, JSON.stringify(wallet)); } catch {}
  }, [wallet]);

  useEffect(() => {
    const fresh = evaluateAchievements({ ...snapshot, coins: wallet.coins }, earned);
    if (!fresh.length) return;
    setEarned((prev) => [...prev, ...fresh]);
    setQueue((prev) => [...prev, ...fresh]);
    const payout = fresh.reduce((sum, id) => sum + (achievementById(id)?.coins || 0), 0);
    if (payout) setWallet((w) => ({ ...w, coins: w.coins + payout }));
  }, [snapshot, earned, wallet.coins]);

  const addCoins = useCallback((n) => {
    if (n > 0) sound.coin();
    recordCoins(n, n > 0 ? "earned" : "spent");
    setWallet((w) => ({ ...w, coins: Math.max(0, w.coins + n) }));
  }, []);
  const shift = useCallback(() => setQueue((q) => q.slice(1)), []);

  return { earned, wallet, coins: wallet.coins, queue, current: queue[0] || null, shift, addCoins };
}

export { ACHIEVEMENTS, LEVEL_COIN_REWARD, STORAGE_KEY_META, achievementById, saveMeta, useAchievements, useLinks };
