import React, { useState, useMemo, useRef, useEffect } from "react";
import { DIFF_VALUE, formatDuration, getISTDateString, makeId, minutesToLabel, timeToMinutes } from "./core.jsx";
import { PetCreature, nextFormAfter, petBond, petContextSummary, petGreeting } from "./pet.jsx";
import { sound } from "./sound.jsx";
import { loadTags, migrateAreaToTag } from "./questModel.jsx";
import { STORAGE_KEY_AI_KEY } from "./daily.jsx";
import { NOTIFY_WORKER_URL, PetStatBar, STORAGE_KEY_SYNC_SENT } from "./overlays.jsx";
import { addExpenseCat, aiAmountToMinor, formatMoney, recurLabel } from "./expenses.jsx";


/** Pure so the dedupe rule is testable without a network or a worker. */
function syncPayloadUnchanged(body) {
  try {
    return localStorage.getItem(STORAGE_KEY_SYNC_SENT) === body;
  } catch {
    return false;      // if storage is unavailable, always send
  }
}

// ---- AI assistant -------------------------------------------------------
// The worker never stores any of this; it forwards a trimmed snapshot to the
// model and returns a validated ACTION LIST. Nothing is applied until the
// user taps Apply on the diff preview -- see CompanionView / applyAIActions.

// ---- API key pool (v27) --------------------------------------------------
// Several keys can be stored; the worker tries them in order and skips ones
// that are rate-limited, so hitting a daily cap on one key doesn't take the
// assistant offline.
//
// IMPORTANT CAVEAT, surfaced in the UI: Gemini enforces quota per Google
// *project*, not per key. Two keys made in the same account share one pool
// and add nothing. Extra capacity requires keys from different accounts.
// Provider detection, mirrored from the worker so the UI can label keys and
// explain quotas without a round trip. Keep the prefixes in sync.
// `free` drives the sign-up list on the key gate; OpenAI is supported but is
// not free, so it's detected without being advertised.
const KEY_PROVIDERS = [
  // AIza… is the old "Standard" key; AQ.Ab… is the "Auth" key AI Studio has
  // issued since ~June 2026. AIza is scheduled to stop working in September
  // 2026, so both must be accepted -- see the worker's PROVIDERS table.
  { id: "gemini",     label: "Gemini",     test: (k) => /^(AIza|AQ\.)/.test(k),
    where: "aistudio.google.com/apikey", free: "~1000 req/day", shared: true },
  { id: "groq",       label: "Groq",       test: (k) => /^gsk_/.test(k),
    where: "console.groq.com", free: "~1000 req/day, fastest" },
  { id: "cerebras",   label: "Cerebras",   test: (k) => /^csk-/.test(k),
    where: "cloud.cerebras.ai", free: "1M tokens/day" },
  { id: "nvidia",     label: "NVIDIA NIM", test: (k) => /^nvapi-/.test(k),
    where: "build.nvidia.com", free: "40 req/min, 1000 credits" },
  { id: "mistral",    label: "Mistral",
    // Mistral keys have no prefix to sniff, so they're only recognised via
    // the explicit "mistral:KEY" form.
    test: () => false, prefixed: true,
    where: "console.mistral.ai", free: "paste as mistral:YOUR_KEY" },
  { id: "openrouter", label: "OpenRouter", test: (k) => /^sk-or-/.test(k),
    where: "openrouter.ai/keys", free: "50 req/day" },
  { id: "openai",     label: "OpenAI",     test: (k) => /^sk-/.test(k),
    where: "platform.openai.com" },
];

// Mirrors the worker: accepts either a sniffable key or an explicit
// "<provider>:<key>" tag for providers whose keys carry no prefix.
function providerOf(key) {
  const raw = String(key || "").trim();
  const m = raw.match(/^([a-z][a-z0-9]*):(.+)$/i);
  if (m) {
    const tagged = KEY_PROVIDERS.find((p) => p.id === m[1].toLowerCase());
    if (tagged) return tagged;
  }
  return KEY_PROVIDERS.find((p) => p.test(raw)) || null;
}

const STORAGE_KEY_AI_KEYS = "tasksh.aikeys.v1";

/** All stored keys, newest last. Migrates the old single-key value. */
function getAIKeys() {
  try {
    const many = JSON.parse(localStorage.getItem(STORAGE_KEY_AI_KEYS) || "null");
    if (Array.isArray(many) && many.length) return many.filter(Boolean);
    const one = localStorage.getItem(STORAGE_KEY_AI_KEY);
    return one ? [one] : [];
  } catch { return []; }
}

function setAIKeys(keys) {
  const clean = [...new Set(keys.map((k) => String(k).trim()).filter(Boolean))].slice(0, 10);
  try {
    localStorage.setItem(STORAGE_KEY_AI_KEYS, JSON.stringify(clean));
    // keep the legacy key in sync so an older cached bundle still works
    if (clean.length) localStorage.setItem(STORAGE_KEY_AI_KEY, clean[0]);
    else localStorage.removeItem(STORAGE_KEY_AI_KEY);
  } catch {}
}

function addAIKey(key) {
  const k = String(key || "").trim();
  if (!k) return getAIKeys();
  const next = [...getAIKeys(), k];
  setAIKeys(next);
  return getAIKeys();
}

/**
 * Moves a key up or down the pool.
 *
 * Order is not cosmetic: withKeyPool() in the worker tries keys top to bottom
 * and stops at the first that answers, so position 1 is the one that carries
 * almost all traffic. Being able to promote a key matters when one provider
 * is faster (Groq) or has far more headroom (Cerebras, 1M tokens/day) than
 * whichever key happened to be pasted first.
 */
function moveAIKey(key, dir) {
  const keys = getAIKeys();
  const i = keys.indexOf(key);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= keys.length) return keys;
  const next = [...keys];
  [next[i], next[j]] = [next[j], next[i]];
  setAIKeys(next);
  return getAIKeys();
}

function removeAIKey(key) {
  const next = getAIKeys().filter((k) => k !== key);
  setAIKeys(next);
  return next;
}

function getAIKey() {
  return getAIKeys()[0] || "";
}
function setAIKey(key) {
  // legacy entry point: replaces the whole pool, or clears it
  setAIKeys(key ? [key] : []);
}
// "AIza...abcd" -> "AIza••••••••abcd", so the settings screen can confirm
// which key is saved without putting the whole secret back on screen
function maskAIKey(key) {
  if (!key) return "";
  // a "mistral:xxx" tag isn't secret; mask only the part after it so the row
  // doesn't read as four bullet points of the word "mistral"
  const m = String(key).match(/^([a-z][a-z0-9]*:)(.+)$/i);
  if (m && KEY_PROVIDERS.some((p) => p.id === m[1].slice(0, -1).toLowerCase())) {
    return m[1] + maskAIKey(m[2]);
  }
  if (key.length <= 10) return "•".repeat(key.length);
  return `${key.slice(0, 4)}${"•".repeat(8)}${key.slice(-4)}`;
}

// Thrown when the worker says the key is missing/rejected, so the UI can
// bounce back to the key screen instead of showing a generic error.
class AIKeyError extends Error {
  constructor(message) { super(message); this.name = "AIKeyError"; }
}

async function verifyAIKey(apiKey) {
  const res = await fetch(`${NOTIFY_WORKER_URL}/ai-verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey }),
  });
  let payload = null;
  try { payload = await res.json(); } catch {}
  if (!payload || !payload.ok) {
    throw new Error((payload && payload.message) || `Couldn't verify that key (${res.status}).`);
  }
  return payload.warning || null;
}

/**
 * One call: the companion replies in character and may also propose actions.
 * Replaces the split requestPetReply / requestAIActions pair.
 */
async function requestCompanion(message, data, context, log, apiKey) {
  const res = await fetch(`${NOTIFY_WORKER_URL}/companion`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, data, context, log, apiKey, apiKeys: getAIKeys() }),
  });
  let payload = null;
  try { payload = await res.json(); } catch {}
  if (!res.ok) {
    const code = payload && payload.error;
    if (code === "no_key" || code === "bad_key") {
      throw new AIKeyError((payload && payload.message) || "key rejected");
    }
    throw new Error((payload && payload.message) || `request failed (${res.status})`);
  }
  return { reply: (payload && payload.reply) || "\u2026", actions: (payload && payload.actions) || [] };
}

const COMPANION_SUGGESTIONS = [
  "how am I doing?",
  "add a 30 min reading routine before bed",
  "what am I neglecting?",
  "my evenings are too packed",
];



// Human-readable description of one action, used by the diff preview.
// Returns { kind: "add"|"edit"|"remove", surface, text }
function describeAIAction(a, state) {
  const find = (arr, id) => (arr || []).find((x) => x.id === id);
  switch (a.op) {
    case "add_routine":
      return { kind: "add", surface: "routine",
        text: `${minutesToLabel(timeToMinutes(a.time))} · ${a.label} (${formatDuration(a.duration)})` +
              (a.alternatives?.length ? ` · or: ${a.alternatives.join(", ")}` : "") };
    case "edit_routine": {
      const r = find(state.routines, a.id);
      const bits = [];
      if (a.time !== undefined && a.time !== r?.time)
        bits.push(`${minutesToLabel(timeToMinutes(r?.time || "00:00"))} → ${minutesToLabel(timeToMinutes(a.time))}`);
      if (a.label !== undefined && a.label !== r?.label) bits.push(`"${r?.label}" → "${a.label}"`);
      if (a.duration !== undefined && a.duration !== r?.duration)
        bits.push(`${formatDuration(r?.duration || 0)} → ${formatDuration(a.duration)}`);
      return { kind: "edit", surface: "routine", text: `${r?.label || "routine"}: ${bits.join(", ") || "no change"}` };
    }
    case "delete_routine":
      return { kind: "remove", surface: "routine", text: find(state.routines, a.id)?.label || `#${a.id}` };
    case "add_vault_habit":
      return { kind: "add", surface: "vault", text: `${a.icon} ${a.label} · ${a.weeklyGoal}x/week` };
    case "edit_vault_habit": {
      const h = find(state.vaultHabits, a.id);
      const bits = [];
      if (a.label !== undefined && a.label !== h?.label) bits.push(`"${h?.label}" → "${a.label}"`);
      if (a.weeklyGoal !== undefined && a.weeklyGoal !== h?.weeklyGoal)
        bits.push(`${h?.weeklyGoal}x → ${a.weeklyGoal}x/week`);
      return { kind: "edit", surface: "vault", text: `${h?.label || "habit"}: ${bits.join(", ") || "no change"}` };
    }
    case "delete_vault_habit":
      return { kind: "remove", surface: "vault", text: find(state.vaultHabits, a.id)?.label || `#${a.id}` };
    case "add_good_habit":
      return { kind: "add", surface: "quest", text: `+${a.xp} XP · ${a.label} (${a.area})` };
    case "add_bad_habit":
      return { kind: "add", surface: "quest", text: `−${a.xp} XP · ${a.label} (${a.area})` };
    case "delete_good_habit":
      return { kind: "remove", surface: "quest", text: find(state.habits, a.id)?.label || `#${a.id}` };
    case "delete_bad_habit":
      return { kind: "remove", surface: "quest", text: find(state.habits, a.id)?.label || `#${a.id}` };
    case "add_reward":
      return { kind: "add", surface: "reward", text: `${a.label} · ${a.cost} XP` };
    case "delete_reward":
      return { kind: "remove", surface: "reward", text: find(state.rewards, a.id)?.label || `#${a.id}` };

    // ---- v54: everything the companion gained when it stopped being blind
    case "add_quest":
      return { kind: "add", surface: "quest",
        text: `${a.label} · +${a.xp}${a.penalty ? ` / −${a.penalty}` : ""} XP · ${(a.tags || []).join(" + ") || "untagged"}` };
    case "edit_quest": {
      const h = find(state.habits, a.id);
      const bits = [];
      if (a.label !== undefined && a.label !== h?.label) bits.push(`"${h?.label}" → "${a.label}"`);
      if (a.xp !== undefined && a.xp !== h?.xp) bits.push(`+${h?.xp} → +${a.xp} XP`);
      if (a.penalty !== undefined && a.penalty !== h?.penalty) bits.push(`−${h?.penalty} → −${a.penalty}`);
      if (a.tags !== undefined) bits.push(`tags → ${a.tags.join(" + ")}`);
      if (a.desc !== undefined) bits.push("new description");
      return { kind: "edit", surface: "quest", text: `${h?.label || "quest"}: ${bits.join(", ") || "no change"}` };
    }
    case "delete_quest":
      return { kind: "remove", surface: "quest", text: find(state.habits, a.id)?.label || `#${a.id}` };

    case "add_daily_task":
      return { kind: "add", surface: "daily",
        text: `${a.text} · ${a.diff} (+${DIFF_VALUE[a.diff] ?? 10})${(a.tags || []).length ? ` → ${a.tags.join(" + ")}` : " · untagged"}` };
    case "delete_daily_task":
      return { kind: "remove", surface: "daily", text: find(state.inventory, a.id)?.text || `#${a.id}` };

    case "add_tag":
      return { kind: "add", surface: "tag", text: a.label };

    case "add_expense_cat":
      return { kind: "add", surface: "money", text: `new category: ${a.label}` };
    case "add_expense": {
      const c = (state.expenseCats || []).find((x) => x.key === a.cat);
      return { kind: "add", surface: "money",
        text: `${formatMoney(aiAmountToMinor(a.amount), state.currency)} · ${c ? c.label : a.cat}${a.name ? ` · ${a.name}` : ""}${a.date ? ` · ${a.date}` : ""}` };
    }
    case "delete_expense": {
      const e = find(state.expenses, a.id);
      return { kind: "remove", surface: "money", text: e ? `${state.currency || "₹"}${e.amt} · ${e.note || e.cat}` : `#${a.id}` };
    }
    case "add_recurring":
      return { kind: "add", surface: "money",
        text: recurLabel({ ...a, amount: aiAmountToMinor(a.amount) }, state.expenseCats || [], state.currency || "₹") };
    case "edit_recurring": {
      const r = find(state.recurring, a.id);
      const bits = [];
      if (a.amount !== undefined) bits.push(`${formatMoney(r?.amount || 0, state.currency)} → ${formatMoney(aiAmountToMinor(a.amount), state.currency)}`);
      if (a.active !== undefined) bits.push(a.active ? "resumed" : "paused");
      return { kind: "edit", surface: "money", text: `${r?.name || "rule"}: ${bits.join(", ") || "no change"}` };
    }
    case "delete_recurring": {
      const r = find(state.recurring, a.id);
      return { kind: "remove", surface: "money",
        text: r ? recurLabel(r, state.expenseCats || [], state.currency || "₹") : `#${a.id}` };
    }
    case "add_note":
      return { kind: "add", surface: "note", text: a.title };

    default:
      return { kind: "edit", surface: "?", text: a.op };
  }
}

// Applies a batch of approved actions. Every setter is called at most once
// with a single derived array, so React batches it into one render and one
// localStorage write per surface.
function applyAIActions(actions, state, setters) {
  let { routines, vaultHabits, habits, rewards } = {
    routines: [...state.routines],
    vaultHabits: [...state.vaultHabits],
    habits: [...state.habits],
    rewards: [...state.rewards],
  };
  // v54 surfaces. Money is one object because its three lists are written
  // together; the rest are plain arrays like the originals.
  let inventory = [...(state.inventory || [])];
  let notes = [...(state.notes || [])];
  let money = {
    items: [...(state.expenses || [])],
    cats: [...(state.expenseCats || [])],
    rules: [...(state.recurring || [])],
    currency: state.currency || "₹",
  };
  const touched = new Set();

  for (const a of actions) {
    switch (a.op) {
      case "add_routine":
        routines = [...routines, {
          id: makeId(), time: a.time, label: a.label,
          duration: a.duration, history: [],
          ...(a.alternatives?.length ? { alternatives: a.alternatives } : {}),
        }];
        touched.add("routines"); break;
      case "edit_routine":
        routines = routines.map((r) => r.id === a.id ? {
          ...r,
          ...(a.time !== undefined ? { time: a.time } : {}),
          ...(a.label !== undefined ? { label: a.label } : {}),
          ...(a.duration !== undefined ? { duration: a.duration } : {}),
        } : r);
        touched.add("routines"); break;
      case "delete_routine":
        routines = routines.filter((r) => r.id !== a.id);
        touched.add("routines"); break;

      case "add_vault_habit":
        vaultHabits = [...vaultHabits, {
          id: makeId(), icon: a.icon, label: a.label,
          weeklyGoal: a.weeklyGoal, history: [],
        }];
        touched.add("vaultHabits"); break;
      case "edit_vault_habit":
        vaultHabits = vaultHabits.map((h) => h.id === a.id ? {
          ...h,
          ...(a.label !== undefined ? { label: a.label } : {}),
          ...(a.weeklyGoal !== undefined ? { weeklyGoal: a.weeklyGoal } : {}),
        } : h);
        touched.add("vaultHabits"); break;
      case "delete_vault_habit":
        vaultHabits = vaultHabits.filter((h) => h.id !== a.id);
        touched.add("vaultHabits"); break;

      case "add_good_habit":
        habits = [...habits, { id: makeId(), label: a.label,
          tags: Array.isArray(a.tags) && a.tags.length ? a.tags : migrateAreaToTag(a, new Set(loadTags().map((t) => t.key))),
          xp: a.xp, penalty: 0, history: [] }];
        touched.add("habits"); break;
      case "delete_good_habit":
        habits = habits.filter((h) => h.id !== a.id);
        touched.add("habits"); break;

      case "add_bad_habit":
        habits = [...habits, { id: makeId(), label: a.label,
          tags: Array.isArray(a.tags) && a.tags.length ? a.tags : migrateAreaToTag(a, new Set(loadTags().map((t) => t.key))),
          xp: 0, penalty: a.xp, history: [] }];
        touched.add("habits"); break;
      case "delete_bad_habit":
        habits = habits.filter((h) => h.id !== a.id);
        touched.add("habits"); break;

      case "add_reward":
        rewards = [...rewards, { id: makeId(), label: a.label, cost: a.cost, claimed: [] }];
        touched.add("rewards"); break;
      case "delete_reward":
        rewards = rewards.filter((r) => r.id !== a.id);
        touched.add("rewards"); break;

      // ---- v54 ----------------------------------------------------------
      case "add_quest":
        habits = [...habits, {
          id: makeId(), label: a.label, tags: a.tags || [], desc: a.desc || "",
          xp: a.xp, penalty: a.penalty || 0, history: [],
        }];
        touched.add("habits"); break;
      case "edit_quest":
        habits = habits.map((h) => h.id === a.id ? {
          ...h,
          ...(a.label !== undefined ? { label: a.label } : {}),
          ...(a.desc !== undefined ? { desc: a.desc } : {}),
          ...(a.tags !== undefined ? { tags: a.tags } : {}),
          ...(a.xp !== undefined ? { xp: a.xp } : {}),
          ...(a.penalty !== undefined ? { penalty: a.penalty } : {}),
        } : h);
        touched.add("habits"); break;
      case "delete_quest":
        habits = habits.filter((h) => h.id !== a.id);
        touched.add("habits"); break;

      case "add_daily_task":
        inventory = [...inventory, {
          id: makeId(), text: a.text, diff: a.diff || "mid",
          tags: a.tags || [], history: [],
        }];
        touched.add("inventory"); break;
      case "delete_daily_task":
        inventory = inventory.filter((t) => t.id !== a.id);
        touched.add("inventory"); break;

      case "add_tag":
        if (setters.tagCtl) setters.tagCtl.addTag(a.label);
        break;

      case "add_expense_cat":
        money = { ...money, cats: addExpenseCat(money.cats, a.label) };
        touched.add("money"); break;
      case "add_expense":
        money = { ...money, items: [...money.items, {
          id: makeId(), amt: aiAmountToMinor(a.amount), cat: a.cat,
          note: a.name || "", d: a.date || getISTDateString(0), at: Date.now(),
        }] };
        touched.add("money"); break;
      case "delete_expense":
        money = { ...money, items: money.items.filter((e) => e.id !== a.id) };
        touched.add("money"); break;
      case "add_recurring":
        money = { ...money, rules: [...money.rules, {
          id: makeId(), kind: "expense", every: a.every, day: a.day,
          amount: aiAmountToMinor(a.amount), cat: a.cat, name: a.name || "",
          active: true, createdOn: getISTDateString(0), lastRun: null,
        }] };
        touched.add("money"); break;
      case "edit_recurring":
        money = { ...money, rules: money.rules.map((r) => r.id === a.id ? {
          ...r,
          ...(a.amount !== undefined ? { amount: aiAmountToMinor(a.amount) } : {}),
          ...(a.active !== undefined ? { active: a.active } : {}),
        } : r) };
        touched.add("money"); break;
      case "delete_recurring":
        money = { ...money, rules: money.rules.filter((r) => r.id !== a.id) };
        touched.add("money"); break;

      case "add_note":
        notes = [...notes, { id: makeId(), title: a.title, body: a.body || "", at: Date.now() }];
        touched.add("notes"); break;

      default: break;
    }
  }

  if (touched.has("routines")) setters.setRoutines(routines);
  if (touched.has("vaultHabits")) setters.setVaultHabits(vaultHabits);
  if (touched.has("habits")) setters.setHabits(habits);
  if (touched.has("rewards")) setters.setRewards(rewards);
  if (touched.has("inventory") && setters.setInventory) setters.setInventory(inventory);
  if (touched.has("notes") && setters.setNotes) setters.setNotes(notes);
  if (touched.has("money") && setters.setMoney) setters.setMoney((m) => ({ ...m, ...money }));
}

/**
 * The companion: one surface where the pet talks AND acts.
 *
 * Merged from the old separate `pet` and `ai` tabs in v25. They were two
 * chat boxes wired to the same model, which meant the thing with a face
 * couldn't change anything and the thing that could change things had no
 * personality. Now there is one creature: it replies in character, and when
 * a message implies a change it also proposes actions, shown as the same
 * reviewable diff as before.
 *
 * Local-first is preserved: greetings and reactions still come from the
 * offline voice engine, so the pet is never mute without a key.
 */
function CompanionView({ petCtl, state, setters, ctx, showDataMsg }) {
  const { pet, form, mood, nudge, remember, rename } = petCtl;

  const [apiKey, setApiKeyState] = useState(() => getAIKey());
  const [showKeyGate, setShowKeyGate] = useState(false);
  const [keyError, setKeyError] = useState(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(null);   // { reply, actions }
  const [skipped, setSkipped] = useState(() => new Set());
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(pet.name);
  const [collapsed, setCollapsed] = useState(true); // stats panel

  const logRef = useRef(null);
  const lastSentRef = useRef(0);

  const greeting = useMemo(() => petGreeting(ctx), [ctx]);

  useEffect(() => {
    if (!busy) { setElapsed(0); return; }
    const t0 = Date.now();
    const id = setInterval(() => setElapsed((Date.now() - t0) / 1000), 100);
    return () => clearInterval(id);
  }, [busy]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [pet.log, pending, busy]);

  const send = async (text) => {
    const q = (text ?? draft).trim();
    if (!q || busy) return;

    // rate guard: the free tier is ~15/min and hammering a failing request
    // is the fastest way to burn a day
    const since = Date.now() - lastSentRef.current;
    if (since < 3000) {
      setError(`give me a second — ${Math.ceil((3000 - since) / 1000)}s`);
      return;
    }

    setDraft("");
    remember("user", q);
    nudge("chat");
    sound.click();

    if (!apiKey) {
      remember("pet", "i can hear you, but i can't say much yet. connect an ai key and i can really talk — and change things for you.");
      setShowKeyGate(true);
      return;
    }

    lastSentRef.current = Date.now();
    setBusy(true); setError(null); setPending(null); setSkipped(new Set());

    try {
      const res = await requestCompanion(
        q,
        {
          routines: state.routines,
          vaultHabits: state.vaultHabits,
          habits: state.habits,
          rewards: state.rewards,
          totalXP: state.totalXP,
          // v54: everything added since v29 that the companion could not see.
          // The worker's snapshot was still reading goodHabits/badHabits --
          // merged away in v35 -- so it received ZERO quests and had no idea
          // expenses, daily tasks or tags existed at all.
          tags: state.tags,
          inventory: state.inventory,
          expenses: state.expenses,
          expenseCats: state.expenseCats,
          recurring: state.recurring,
          currency: state.currency,
          notes: state.notes,
          coins: state.coins,
          today: getISTDateString(0),
        },
        petContextSummary(ctx),
        pet.log || [],
        apiKey
      );
      remember("pet", res.reply);
      if (res.actions.length) {
        setPending(res);
        sound.success();
      }
    } catch (err) {
      if (err instanceof AIKeyError) {
        setAIKey(""); setApiKeyState(""); setKeyError(err.message); setShowKeyGate(true);
        remember("pet", "my link to the wider world got rejected. mind checking the key?");
      } else {
        remember("pet", "couldn't reach far enough to answer that. try again in a moment.");
        setError(err.message || null);
      }
      sound.error();
    } finally {
      setBusy(false);
    }
  };

  const toggleSkip = (i) => setSkipped((prev) => {
    const n = new Set(prev); n.has(i) ? n.delete(i) : n.add(i); return n;
  });

  const accepted = pending ? pending.actions.filter((_, i) => !skipped.has(i)) : [];

  const apply = () => {
    if (!accepted.length) return;
    applyAIActions(accepted, state, setters);
    sound.success();
    nudge("chat");
    showDataMsg("success", `applied ${accepted.length} change${accepted.length === 1 ? "" : "s"}`);
    remember("pet", `done — ${accepted.length} change${accepted.length === 1 ? "" : "s"} applied.`);
    setPending(null); setSkipped(new Set());
  };

  const discard = () => {
    sound.whoosh();
    remember("pet", "left it as it was.");
    setPending(null); setSkipped(new Set());
  };

  if (showKeyGate) {
    return (
      <AIKeyGate
        initialError={keyError}
        onCancel={() => setShowKeyGate(false)}
        onSaved={(k, warning, opts = {}) => {
          setApiKeyState(k); setKeyError(null);
          if (!opts.keepOpen) setShowKeyGate(false);
          showDataMsg("success", warning || "connected");
        }}
      />
    );
  }

  const counts = accepted.reduce((acc, a) => {
    const k = describeAIAction(a, state).kind;
    acc[k] = (acc[k] || 0) + 1; return acc;
  }, {});

  return (
    <div className="task-list companion-scroll">
      {/* --- the creature --- */}
      <div className="cmp-hero">
        <PetCreature stage={form.stage} mood={mood.key} size={132} />
        <div className="cmp-id">
          {editingName ? (
            <input
              className="pet-name-input" value={nameDraft} autoFocus maxLength={14}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => { rename(nameDraft); setEditingName(false); }}
              onKeyDown={(e) => { if (e.key === "Enter") { rename(nameDraft); setEditingName(false); } }}
            />
          ) : (
            <button className="pet-name" onClick={() => { setNameDraft(pet.name); setEditingName(true); }}>
              {pet.name}
            </button>
          )}
          <span className="pet-form">{form.name} · {mood.label}</span>
        </div>
        <button className="cmp-stats-toggle" onClick={() => setCollapsed((c) => !c)}>
          {collapsed ? "stats" : "hide"}
        </button>
      </div>

      {!collapsed && (
        <>
          <div className="pet-stats">
            <PetStatBar label="happiness"    value={pet.happiness}    color="var(--accent)" />
            <PetStatBar label="energy"       value={pet.energy}       color="var(--accent2)" />
            <PetStatBar label="friendship"   value={pet.friendship}   color="var(--accent)" />
            <PetStatBar label="intelligence" value={pet.intelligence} color="var(--accent2)" />
          </div>
          <div className="pet-next">
            {petBond(pet.friendship)}
            {nextFormAfter(ctx.level) ? ` · next form at level ${nextFormAfter(ctx.level).minLevel}` : " · final form"}
          </div>
        </>
      )}

      {/* --- conversation --- */}
      <div className="cmp-chat" ref={logRef}>
        <div className="pet-msg pet cmp-greeting">{greeting}</div>
        {(pet.log || []).map((m, i) => (
          <div key={i} className={`pet-msg ${m.role}`}>{m.text}</div>
        ))}

        {busy && (
          <div className="pet-msg pet thinking">
            <span className="ai-dot" /><span className="ai-dot" /><span className="ai-dot" />
            {elapsed >= 1 && <span className="cmp-elapsed">{elapsed.toFixed(1)}s</span>}
          </div>
        )}

        {/* proposed changes appear inline, as if the pet handed them over */}
        {pending && pending.actions.length > 0 && (
          <div className="cmp-diff-wrap">
            <div className="ai-diff-head">
              <span className="ai-diff-title">proposed changes</span>
              <span className="ai-diff-counts">
                {counts.add ? <span className="c-add">+{counts.add}</span> : null}
                {counts.edit ? <span className="c-edit">~{counts.edit}</span> : null}
                {counts.remove ? <span className="c-remove">−{counts.remove}</span> : null}
              </span>
            </div>
            <div className="ai-diff">
              {pending.actions.map((a, i) => {
                const d = describeAIAction(a, state);
                const off = skipped.has(i);
                return (
                  <button key={i} className={`ai-diff-row ${d.kind} ${off ? "skipped" : ""}`}
                          onClick={() => toggleSkip(i)}
                          title={off ? "click to include" : "click to skip"}>
                    <span className="ai-sign">{d.kind === "add" ? "+" : d.kind === "remove" ? "−" : "~"}</span>
                    <span className="ai-surface">{d.surface}</span>
                    <span className="ai-diff-text">{d.text}</span>
                    <span className="ai-skip-mark">{off ? "skipped" : ""}</span>
                  </button>
                );
              })}
            </div>
            <div className="ai-actions">
              <button className="ai-apply" onClick={apply} disabled={!accepted.length}>
                apply {accepted.length || ""}
              </button>
              <button className="ai-discard" onClick={discard}>discard</button>
            </div>
            <div className="ai-hint">tap any row to skip it</div>
          </div>
        )}
      </div>

      {error && <div className="ai-error cmp-error">{error}</div>}

      {(pet.log || []).length === 0 && !busy && (
        <div className="ai-chips cmp-chips">
          {COMPANION_SUGGESTIONS.map((s) => (
            <button key={s} className="ai-chip" onClick={() => send(s)}>{s}</button>
          ))}
        </div>
      )}

      <div className="pet-composer">
        <input
          className="pet-input"
          placeholder={apiKey ? `talk to ${pet.name}…` : `say hello to ${pet.name}…`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          disabled={busy}
        />
        <button className="pet-send" onClick={() => send()} disabled={busy || !draft.trim()}>
          say
        </button>
      </div>

      <button className="cmp-key-link" onClick={() => setShowKeyGate(true)}>
        {apiKey ? `key ${maskAIKey(apiKey)}` : "connect an ai key"}
      </button>
    </div>
  );
}

const AI_SUGGESTIONS = [
  "build me a study preset for exam month",
  "my evenings are too packed — spread them out",
  "add a gym routine at 6am for an hour",
  "what am I neglecting?",
];

// Shown when no key is saved yet, or when the saved one gets rejected.
function AIKeyGate({ onSaved, initialError, onCancel }) {
  const [key, setKey] = useState("");
  const [existing, setExisting] = useState(() => getAIKeys());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError || null);
  const inputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const save = async () => {
    const k = key.trim();
    if (!k || busy) return;
    setBusy(true); setError(null);
    try {
      const warning = await verifyAIKey(k);
      const pool = addAIKey(k);          // append rather than replace
      setExisting(pool);
      setKey("");
      sound.success();
      // Adding a SECOND key means the user is deliberately building a pool --
      // closing the screen under them would make them reopen it for every
      // key. The first key is different: they came here to get talking, so
      // get out of the way.
      onSaved(k, warning || (pool.length > 1 ? `${pool.length} keys connected` : null),
              { keepOpen: pool.length > 1 });
    } catch (err) {
      setError(err.message || "Couldn't verify that key.");
      sound.error();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="task-list ai-scroll">
      <div className="ai-gate">
        <div className="ai-gate-icon">✦</div>
        <div className="ai-gate-title">connect an AI key</div>
        <div className="ai-gate-sub">
          the assistant needs an AI key. all of these have a free tier — pick
          whichever you like, or add several so it keeps working when one runs out.
        </div>

        <div className="prov-list">
          {KEY_PROVIDERS.filter((p) => p.free).map((p) => (
            <a key={p.id} className="prov-chip" href={`https://${p.where}`} target="_blank" rel="noopener noreferrer">
              <span className="prov-chip-main">
                <span className="prov-name">{p.label}</span>
                <span className="prov-where">{p.where}</span>
              </span>
              <span className="prov-free">{p.free}</span>
            </a>
          ))}
        </div>
        <div className="ai-gate-steps-note">
          sign in, create a key, paste it below. no card needed for any of them.
          adding two from <i>different</i> providers is what actually buys you headroom.
        </div>

        <input
          ref={inputRef}
          className="ai-key-input"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="AQ.… · AIza… · gsk_… · csk-… · nvapi-…"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") save(); }}
          disabled={busy}
        />
        {(() => {
          const pr = providerOf(key);
          if (!key.trim()) return null;
          return pr
            ? <div className="prov-detected">
                detected: {pr.label}{pr.note ? ` — ${pr.note}` : ""}
              </div>
            : <div className="prov-detected prov-detected-warn">
                unknown prefix — if it&apos;s a Mistral key, paste it as mistral:YOUR_KEY
              </div>;
        })()}

        {error && <div className="ai-error ai-gate-error">{error}</div>}

        <div className="ai-gate-actions">
          <button className="ai-apply" onClick={save} disabled={busy || !key.trim()}>
            {busy ? "checking…" : existing.length ? "add key" : "save key"}
          </button>
          {onCancel && (
            <button className="ai-discard" onClick={onCancel}>cancel</button>
          )}
        </div>

        {existing.length > 0 && (
          <div className="keypool">
            <div className="keypool-head">
              <span>{existing.length} key{existing.length === 1 ? "" : "s"} connected</span>
              <span className="keypool-hint">tried in order</span>
            </div>
            {existing.map((k, i) => {
              const pr = providerOf(k);
              return (
                <div className="keypool-row" key={k}>
                  <span className="keypool-num">{i + 1}</span>
                  <span className="keypool-prov">{pr ? pr.label : "?"}</span>
                  <span className="keypool-val">{maskAIKey(k)}</span>
                  <button
                    className="keypool-move"
                    disabled={i === 0}
                    onClick={() => { setExisting(moveAIKey(k, -1)); sound.click(); }}
                    aria-label="Try this key earlier"
                    title="move up"
                  >↑</button>
                  <button
                    className="keypool-move"
                    disabled={i === existing.length - 1}
                    onClick={() => { setExisting(moveAIKey(k, 1)); sound.click(); }}
                    aria-label="Try this key later"
                    title="move down"
                  >↓</button>
                  <button className="keypool-del" onClick={() => { setExisting(removeAIKey(k)); sound.delete(); }}>
                    remove
                  </button>
                </div>
              );
            })}
            <div className="keypool-note">
              tried top to bottom; a rate-limited key is skipped automatically.
              {existing.filter((k) => providerOf(k)?.id === "gemini").length > 1 && (
                <> <b>heads up:</b> several Gemini keys from the same google account
                share one quota and add no capacity — mix in a different provider instead.</>
              )}
              {(() => {
                // Two keys from one provider is usually two accounts and is
                // fine; worth saying only when the whole pool is one provider,
                // because then a provider-wide outage takes the pet offline.
                const ids = new Set(existing.map((k) => providerOf(k)?.id).filter(Boolean));
                if (existing.length < 2 || ids.size !== 1 || ids.has("gemini")) return null;
                return <> <b>heads up:</b> every key is {providerOf(existing[0]).label} —
                  one outage takes the assistant down. add a second provider.</>;
              })()}
            </div>
          </div>
        )}

        <div className="ai-gate-note">
          stored only on this device. it isn&apos;t included in your backup exports,
          and the server never keeps it.
        </div>
      </div>
    </div>
  );
}

export { CompanionView, STORAGE_KEY_AI_KEYS, getAIKeys, syncPayloadUnchanged };
