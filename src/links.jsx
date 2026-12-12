import { streakFreezeInfo } from "./core.jsx";
import { normaliseHistory } from "./questModel.jsx";


function computeStreak(history) {
  return streakFreezeInfo(history).streak;
}

const DURATION_PRESETS = [15, 30, 45, 60, 90, 120];

// ============================================================
// SOUND ENGINE -- tiny synthesized UI sounds via Web Audio API.
// No audio files/CDN, so this stays consistent with the fully
// offline/bundled build. Mute state persists in localStorage.
// ============================================================
// ============================================================
// LINKS (v26)
//
// Lets any trackable item complete any other. "Planting" as a routine, a
// quest habit and a vault card is one real-world act tracked three times --
// ticking one should tick them all.
//
// Design notes:
//   * links are stored ONCE, undirected, as a pair of refs. Completing
//     either end propagates to the other, so the user never has to think
//     about direction.
//   * propagation is single-hop by design. A->B->C would let one tick
//     cascade through an entire graph, which is surprising and very hard to
//     undo. If you want A to also hit C, link A to C explicitly.
//   * un-ticking propagates too, so a mistaken tap is fully reversible.
// ============================================================

// Bridge so nested views can propagate a completion without threading links
// and every setter through four component layers. Registered once by TodoApp.
const linkUIBridge = {
  fn: null,
  register(fn) { this.fn = fn; return () => { this.fn = null; }; },
  open(ref) { if (this.fn) this.fn(ref); },
};

const linkBridge = {
  fn: null,
  register(fn) { this.fn = fn; return () => { this.fn = null; }; },
  propagate(kind, id, done) { if (this.fn) this.fn(kind, id, done); },
};

const STORAGE_KEY_LINKS = "tasksh.links.v1";

// A ref is "<kind>:<id>" -- kind is one of routine | good | bad | vault.
const LINK_KINDS = {
  routine: { label: "routine", plural: "routines" },
  good:    { label: "quest",   plural: "quest habits" },
  vault:   { label: "vault",   plural: "vault habits" },
};

const refOf = (kind, id) => `${kind}:${id}`;
const parseRef = (ref) => {
  const i = String(ref).indexOf(":");
  return { kind: String(ref).slice(0, i), id: Number(String(ref).slice(i + 1)) };
};

/** Everything linked to `ref`, one hop out. */
function linkedTo(links, ref) {
  const out = [];
  for (const [a, b] of links) {
    if (a === ref) out.push(b);
    else if (b === ref) out.push(a);
  }
  return out;
}

function hasLink(links, a, b) {
  return links.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

function addLink(links, a, b) {
  if (a === b || hasLink(links, a, b)) return links;
  return [...links, [a, b]];
}

function removeLink(links, a, b) {
  return links.filter(([x, y]) => !((x === a && y === b) || (x === b && y === a)));
}

/** Drops links pointing at items that no longer exist. */
function pruneLinks(links, exists) {
  return links.filter(([a, b]) => exists(a) && exists(b));
}

/**
 * Resolves a ref to something displayable. Returns null if the target was
 * deleted -- callers should treat that as "link is stale".
 */
function describeRef(ref, data) {
  const { kind, id } = parseRef(ref);
  const list =
    kind === "routine" ? data.routines :
    kind === "good"    ? data.habits :
    kind === "vault"   ? data.vaultHabits : null;
  if (!list) return null;
  const item = list.find((x) => x.id === id);
  if (!item) return null;
  return { kind, id, label: item.label, meta: LINK_KINDS[kind]?.label || kind };
}

/**
 * Applies a completion to every item linked to `ref`.
 *
 * `done` is passed explicitly rather than toggled per-item, so a group ends
 * up consistent: ticking one makes them all done, unticking makes them all
 * undone, regardless of what state each was in.
 */
function propagateCompletion(ref, done, links, setters, dateStr) {
  const targets = linkedTo(links, ref);
  if (!targets.length) return 0;

  // Habits use the v35 { d, t } shape while routines and vault habits still
  // store plain date strings. Writing a bare string into a habit's history
  // silently destroyed its done/slip marks -- caught by the browser suite when
  // undoing a slip failed to restore XP. Detect the shape and match it.
  const apply = (list, id) => list.map((it) => {
    if (it.id !== id) return it;
    const hist = it.history || [];
    const rich = hist.some((e) => e && typeof e === "object");

    if (rich || it.penalty !== undefined) {
      const entries = normaliseHistory(hist);
      const has = entries.some((e) => e.d === dateStr && e.t === "done");
      if (done === has) return it;                     // already right
      const rest = entries.filter((e) => e.d !== dateStr);
      return { ...it, history: done ? [...rest, { d: dateStr, t: "done" }] : rest };
    }

    const has = hist.includes(dateStr);
    if (done === has) return it;                       // already right
    return {
      ...it,
      history: done ? [...hist, dateStr] : hist.filter((d) => d !== dateStr),
    };
  });

  const byKind = { routine: [], good: [], vault: [] };
  for (const t of targets) {
    const { kind, id } = parseRef(t);
    if (byKind[kind]) byKind[kind].push(id);
  }

  if (byKind.routine.length && setters.setRoutines) {
    setters.setRoutines((prev) => byKind.routine.reduce((acc, id) => apply(acc, id), prev));
  }
  if (byKind.good.length && setters.setHabits) {
    setters.setHabits((prev) => byKind.good.reduce((acc, id) => apply(acc, id), prev));
  }
  if (byKind.vault.length && setters.setVaultHabits) {
    setters.setVaultHabits((prev) => byKind.vault.reduce((acc, id) => apply(acc, id), prev));
  }
  return targets.length;
}

export { DURATION_PRESETS, LINK_KINDS, STORAGE_KEY_LINKS, addLink, computeStreak, describeRef, linkBridge, linkUIBridge, linkedTo, propagateCompletion, refOf, removeLink };
