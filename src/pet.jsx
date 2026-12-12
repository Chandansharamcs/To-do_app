import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { sound } from "./sound.jsx";
import { loadStored } from "./tools.jsx";


// ============================================================
// PET SYSTEM (v23)
//
// A persistent companion that grows with the user. Three separable pieces:
//   1. FORMS       - 7 evolution stages, each a procedurally-drawn SVG
//   2. STATS       - happiness / energy / friendship / intelligence, decayed
//                    over real time and nudged by what the user actually does
//   3. VOICE       - a local personality engine, with Gemini only for
//                    open-ended chat (see PET_AI in the worker)
//
// Design rule: the pet must never be silent. Everything except free-form
// conversation is generated locally, so it works offline, with no API key,
// and when the daily AI quota is gone.
// ============================================================

// Lightweight event bus so deeply-nested views can report user actions to the
// pet without threading a callback through four layers of props. One channel,
// fire-and-forget; nothing depends on delivery.
const petBus = {
  listeners: new Set(),
  emit(kind) { this.listeners.forEach((fn) => { try { fn(kind); } catch {} }); },
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
};

const STORAGE_KEY_PET = "tasksh.pet.v1";

/**
 * One undo slot for the whole app.
 *
 * v64: there was no undo anywhere -- a mis-swipe on a quest was final, and
 * delete was final too. There is one slot rather than a stack, on purpose:
 * you act, you take it back, you move on. A history of undos invites poking
 * at it, and every extra entry is another snapshot held in memory.
 *
 * The stored value is a function, so undoing is "put the old array back",
 * not a replayed inverse -- replayed inverses are how a slip ends up
 * restoring XP it never had.
 */
const undoBus = {
  ticket: null,
  listeners: new Set(),
  offer(fn, label) {
    this.ticket = { fn, label, at: Date.now() };
    this.listeners.forEach((l) => { try { l(this.ticket); } catch {} });
  },
  fire() {
    const t = this.ticket;
    this.ticket = null;
    this.listeners.forEach((l) => { try { l(null); } catch {} });
    if (t && t.fn) t.fn();
  },
  clear() {
    this.ticket = null;
    this.listeners.forEach((l) => { try { l(null); } catch {} });
  },
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
};

// Seven forms rather than twenty: each one gets real craft, and the
// milestones stay meaningful against the v22 XP curve (level 20 ~ 103 days).
const PET_FORMS = [
  // v36: one evolution every 10 levels. Previously 1/3/6/10/14/17/20, which
  // meant three evolutions inside the first fortnight and then nothing.
  { stage: 0, minLevel: 1,  name: "Spark",    title: "just hatched",        scale: 0.62 },
  { stage: 1, minLevel: 10, name: "Sprout",   title: "finding its feet",    scale: 0.72 },
  { stage: 2, minLevel: 20, name: "Drift",    title: "curious and quick",   scale: 0.82 },
  { stage: 3, minLevel: 30, name: "Ember",    title: "steady, warm",        scale: 0.90 },
  { stage: 4, minLevel: 40, name: "Cirrus",   title: "calm and knowing",    scale: 0.96 },
  { stage: 5, minLevel: 50, name: "Solenn",   title: "quietly powerful",    scale: 1.0  },
  { stage: 6, minLevel: 60, name: "Aurelis",  title: "legendary guardian",  scale: 1.06 },
];

function formForLevel(level) {
  let f = PET_FORMS[0];
  for (const c of PET_FORMS) if (level >= c.minLevel) f = c;
  return f;
}

function nextFormAfter(level) {
  return PET_FORMS.find((f) => f.minLevel > level) || null;
}

const PET_DEFAULTS = {
  name: "Pip",
  happiness: 70,
  energy: 80,
  friendship: 20,
  intelligence: 30,
  stage: 0,          // last stage the user has *seen*, for evolution detection
  lastTick: 0,       // ms timestamp of last decay application
  chats: 0,
  born: 0,
  log: [],           // recent conversation, capped -- gives the AI continuity
};

const clamp100 = (n) => Math.max(0, Math.min(100, Math.round(n)));

/**
 * Stats drift toward neutral over real elapsed time, so a pet left alone for
 * days looks it. Applied on load and on an interval rather than continuously.
 *
 * Deliberately gentle: full decay from 100 to 0 takes about a week of total
 * neglect. Punishing the user for a busy day is exactly the wrong feel.
 */
function decayPetStats(pet, nowMs) {
  const last = pet.lastTick || nowMs;
  const hours = Math.max(0, (nowMs - last) / 3600000);
  if (hours < 0.25) return pet;
  const d = (rate) => hours * rate;
  return {
    ...pet,
    happiness: clamp100(pet.happiness - d(0.55)),
    energy: clamp100(pet.energy - d(0.75)),
    // friendship fades far slower -- a relationship shouldn't evaporate
    friendship: clamp100(pet.friendship - d(0.12)),
    intelligence: pet.intelligence, // knowledge doesn't decay
    lastTick: nowMs,
  };
}

// What each user action does to the pet. Kept as a table so the effects are
// auditable in one place instead of scattered through components.
const PET_EFFECTS = {
  habitDone:     { happiness: +6, energy: -2, friendship: +1 },
  routineDone:   { happiness: +4, energy: -3, friendship: +1 },
  taskDone:      { happiness: +3, energy: -2 },
  vaultDone:     { happiness: +5, energy: -2, friendship: +1 },
  badHabit:      { happiness: -7, energy: -4 },
  chat:          { friendship: +3, happiness: +2, intelligence: +1 },
  rewardClaimed: { happiness: +9, energy: +6 },
  calmSession:   { happiness: +4, energy: +12, intelligence: +2 },
  levelUp:       { happiness: +14, energy: +18, friendship: +5, intelligence: +4 },
};

function applyPetEffect(pet, key) {
  const e = PET_EFFECTS[key];
  if (!e) return pet;
  return {
    ...pet,
    happiness: clamp100(pet.happiness + (e.happiness || 0)),
    energy: clamp100(pet.energy + (e.energy || 0)),
    friendship: clamp100(pet.friendship + (e.friendship || 0)),
    intelligence: clamp100(pet.intelligence + (e.intelligence || 0)),
  };
}

// Mood is derived, never stored -- same principle as XP. One less field to
// desync, and it always reflects the current stats.
function petMood(pet) {
  const { happiness: h, energy: e } = pet;
  if (h >= 78 && e >= 60) return { key: "joyful",  label: "joyful",  face: "^^" };
  if (h >= 60 && e < 32)  return { key: "sleepy",  label: "sleepy",  face: "-_-" };
  if (h >= 60)            return { key: "content", label: "content", face: "^ ^" };
  if (h >= 35 && e < 32)  return { key: "tired",   label: "tired",   face: "u_u" };
  if (h >= 35)            return { key: "okay",    label: "okay",    face: "o o" };
  if (e < 30)             return { key: "drained", label: "drained", face: "x_x" };
  return { key: "low", label: "a bit low", face: "._." };
}

function petBond(friendship) {
  if (friendship >= 90) return "inseparable";
  if (friendship >= 70) return "close";
  if (friendship >= 45) return "warming up";
  if (friendship >= 20) return "getting to know you";
  return "new here";
}

// ---- local personality -----------------------------------------------
// The pet must never be silent. Everything except free-form conversation is
// generated here: instant, offline, free, and consistent in tone.
//
// Voice rules (kept deliberately narrow so it never drifts):
//   lowercase, warm, brief. observant rather than cheerful. never nags,
//   never exclaims twice, never infantile. it notices things.

function pickStable(list, seed) {
  // deterministic pick so the pet doesn't say a different thing on every
  // re-render -- it should feel like it *meant* it
  if (!list.length) return "";
  const n = Math.abs(Math.floor(seed)) % list.length;
  return list[n];
}

/**
 * Builds a short line of dialogue from the app's real state.
 * `ctx` carries level, streaks, completion counts and the pet's own stats,
 * so the pet always sounds like it's been paying attention.
 */
function petGreeting(ctx) {
  const { pet, level, hour, doneToday, totalToday, streak, phase } = ctx;
  const mood = petMood(pet);
  const seed = Math.floor(Date.now() / 3600000); // rotates hourly

  // highest-priority observations first -- these override small talk
  if (pet.energy < 22) {
    return pickStable([
      "i'm running low. maybe we both rest a bit.",
      "energy's thin today. no shame in a slow afternoon.",
    ], seed);
  }
  if (totalToday > 0 && doneToday === totalToday) {
    return pickStable([
      `all ${totalToday} done. that's the whole list.`,
      "everything's ticked off. genuinely well done.",
      "clean sweep today. i noticed.",
    ], seed);
  }
  if (streak >= 7) {
    return pickStable([
      `${streak} days running. that's a habit now, not an effort.`,
      `${streak} in a row. the hard part's behind you.`,
    ], seed);
  }
  if (doneToday === 0 && hour >= 14) {
    return pickStable([
      "nothing marked yet. one small thing counts.",
      "still a blank slate today. pick the easiest one.",
    ], seed);
  }
  if (phase === "night" && hour >= 23) {
    return pickStable([
      "late one. tomorrow will still be there.",
      "it's late. i'd sleep if i were you.",
    ], seed);
  }
  if (phase === "morning") {
    return pickStable([
      "morning. what's the one thing that matters today?",
      "fresh day. no debts from yesterday.",
    ], seed);
  }
  if (mood.key === "joyful") {
    return pickStable([
      "good day so far. i can tell.",
      "you're in a rhythm. keep it easy.",
    ], seed);
  }
  if (pet.friendship < 15) {
    return "still getting to know you. tell me something.";
  }
  return pickStable([
    `${doneToday} of ${totalToday} today. steady.`,
    "here whenever you need. no rush.",
    "quiet so far. that's allowed.",
  ], seed);
}

function petReaction(kind, ctx) {
  const seed = Date.now() / 1000;
  const map = {
    habitDone:   ["nice.", "that counts.", "logged it.", "good one."],
    routineDone: ["on schedule.", "done and dusted.", "that's the one."],
    taskDone:    ["off the list.", "one down.", "tidy."],
    levelUp:     ["something's changing…", "i feel different.", "we grew."],
    chat:        ["mm.", "i'm listening.", "go on."],
    rewardClaimed: ["you earned that.", "enjoy it properly."],
  };
  return pickStable(map[kind] || ["ok."], seed);
}

// Compact state summary handed to the AI so replies reference reality.
function petContextSummary(ctx) {
  const { pet, level, doneToday, totalToday, streak, routineNow, nextRoutine } = ctx;
  const mood = petMood(pet);
  return [
    `pet: ${pet.name}, ${(PET_FORMS[pet.stage] || PET_FORMS[0]).name} form, mood ${mood.label}`,
    `stats: happiness ${pet.happiness}, energy ${pet.energy}, friendship ${pet.friendship} (${petBond(pet.friendship)}), intelligence ${pet.intelligence}`,
    `owner: level ${level}, ${doneToday}/${totalToday} habits done today, best streak ${streak}`,
    routineNow ? `right now: ${routineNow}` : "no routine running",
    nextRoutine ? `next up: ${nextRoutine}` : "",
  ].filter(Boolean).join("; ");
}

/**
 * Owns the pet: load, persist, decay over real time, and detect evolutions.
 *
 * Evolution is detected by comparing the form the user's level *entitles*
 * them to against the last stage they actually saw (`pet.stage`). That way a
 * level-up while the app is closed still produces a celebration next launch,
 * and restoring an old backup can't replay evolutions the user already saw.
 */
function usePet(level, deps) {
  // Captured at init: by the time any effect runs, the persist effect below has
  // already written the pet to storage, so re-reading it there always looks
  // like a returning user.
  const freshPet = useRef(loadStored(STORAGE_KEY_PET, null) === null);
  const [pet, setPet] = useState(() => {
    const stored = loadStored(STORAGE_KEY_PET, null);
    const base = stored ? { ...PET_DEFAULTS, ...stored } : { ...PET_DEFAULTS, born: Date.now(), lastTick: Date.now() };
    return decayPetStats(base, Date.now());
  });
  const [evolution, setEvolution] = useState(null); // {from,to} while celebrating

  // persist
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_PET, JSON.stringify(pet)); } catch {}
  }, [pet]);

  // decay on a slow interval; also catches the app being left open overnight
  useEffect(() => {
    const t = setInterval(() => setPet((p) => decayPetStats(p, Date.now())), 300000);
    return () => clearInterval(t);
  }, []);

  // evolution check
  const form = useMemo(() => formForLevel(level), [level]);
  useEffect(() => {
    // FIRST RUN / IMPORT: same trap the level-up overlay hit in v29. Starter
    // data is already level 2, and a fresh pet records stage 0, so the very
    // first render looked like an evolution and threw a full-screen backdrop
    // over the tab bar before the user had done anything. Importing a backup
    // did it too. Adopt the current stage silently; only transitions that
    // happen *while using the app* are a moment worth celebrating.
    if (freshPet.current) {
      freshPet.current = false;
      if (form.stage !== pet.stage) setPet((p) => ({ ...p, stage: form.stage }));
      return;
    }

    if (form.stage > pet.stage) {
      const from = pet.stage;
      setEvolution({ from, to: form.stage });
      setPet((p) => applyPetEffect({ ...p, stage: form.stage }, "levelUp"));
      sound.success();
    } else if (form.stage < pet.stage) {
      // XP was reduced (reward claimed, backup restored) -- follow it down
      // silently rather than pretending nothing happened
      setPet((p) => ({ ...p, stage: form.stage }));
    }
  }, [form.stage, pet.stage]);

  const nudge = useCallback((kind) => {
    setPet((p) => applyPetEffect(p, kind));
  }, []);

  // react to activity reported from anywhere in the app
  useEffect(() => petBus.on((kind) => setPet((p) => applyPetEffect(p, kind))), []);

  const rename = useCallback((name) => {
    const n = String(name || "").trim().slice(0, 14);
    if (n) setPet((p) => ({ ...p, name: n }));
  }, []);

  const remember = useCallback((role, text) => {
    setPet((p) => ({
      ...p,
      chats: role === "user" ? p.chats + 1 : p.chats,
      // keep the last few turns only: enough for continuity, small enough
      // that it never bloats localStorage or the AI prompt
      log: [...(p.log || []), { role, text: String(text).slice(0, 240) }].slice(-8),
    }));
  }, []);

  return { pet, form, mood: petMood(pet), evolution, clearEvolution: () => setEvolution(null), nudge, rename, remember };
}

/**
 * The creature.
 *
 * One parametric SVG rather than seven hand-drawn files: every form shares a
 * body plan (round body, big eyes, ear/horn pair, tail, aura) and the stage
 * dials the parts up. That keeps it recognisably the *same* animal as it
 * grows, which is the whole point of an evolution line, and means a new stage
 * is a row in PET_FORMS plus a few numbers here.
 *
 * Colours come from theme vars so the pet reskins with the app.
 * Everything animates via CSS transforms only.
 */
const PetCreature = React.memo(function PetCreature({
  stage = 0, mood = "content", size = 128, animate = true, evolving = false,
}) {
  const s = Math.max(0, Math.min(6, stage));

  // --- body plan, interpolated by stage -----------------------------------
  // Proportions shift deliberately: babies are big-headed and round, adults
  // are leaner and taller. Linear tweens alone made stages 4-7 look identical,
  // so several parts switch on/off at thresholds instead.
  const bodyR   = 25 + s * 1.9;
  const headR   = 22 - s * 0.55;            // head shrinks RELATIVE to body
  const bodyCY  = 78 + s * 0.9;             // body sinks slightly as it grows
  // Head sits a fixed gap above the body so it never overlaps, and the whole
  // thing stays inside the 128 viewBox once the horns are added.
  const headY   = bodyCY - bodyR * 0.80 - headR * 0.62 - (s >= 3 ? 5 : 0);
  const eyeR    = 4.6 - s * 0.3;
  // horn length is capped by the space actually available above the head
  const earLen  = Math.min(6 + s * 5.2, Math.max(4, headY - headR - 9));
  const earSpread = 9 + s * 1.1;
  const tailLen = 9 + s * 5.4;
  const auraR   = 33 + s * 5.2;
  const neck    = s >= 3;                   // visible neck from mid-line
  const wings   = s >= 4;
  const crown   = s >= 6;
  const spines  = s >= 5;                   // back ridge on late forms
  const marks   = s >= 2 ? Math.min(4, s - 1) : 0;

  // mood drives eyes + mouth only, so it reads instantly at any size
  const closed = mood === "sleepy" || mood === "tired";
  const wide   = mood === "joyful";
  const sad    = mood === "low" || mood === "drained";
  const eyeH   = closed ? 0.9 : eyeR * (wide ? 1.16 : 1) * 2;
  const mouthD = sad
    ? `M 56 ${headY + 9} q 8 -5 16 0`
    : wide
      ? `M 55 ${headY + 6} q 9 8 18 0`
      : `M 57 ${headY + 7} q 7 4 14 0`;

  return (
    <svg
      viewBox="-8 4 148 144"
      width={size}
      height={size}
      className={`pet-svg ${animate ? "pet-anim" : ""} ${evolving ? "pet-evolving" : ""}`}
      style={{ "--pet-scale": PET_FORMS[s].scale }}
      role="img"
      aria-label={`${PET_FORMS[s].name}, ${mood}`}
    >
      <defs>
        <radialGradient id={`pg-body-${s}`} cx="38%" cy="30%">
          <stop offset="0%"   stopColor="var(--accent)" stopOpacity="1" />
          <stop offset="62%"  stopColor="var(--accent)" stopOpacity="0.88" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.55" />
        </radialGradient>
        <radialGradient id={`pg-aura-${s}`} cx="50%" cy="50%">
          <stop offset="55%" stopColor="var(--accent)" stopOpacity="0" />
          <stop offset="88%" stopColor="var(--accent)" stopOpacity="0.16" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* aura — grows with stage, breathes independently of the body */}
      <circle className="pet-aura" cx="64" cy={bodyCY - 8} r={auraR} fill={`url(#pg-aura-${s})`} />

      {/* wings, later forms only */}
      {wings && (
        <g className="pet-wings" fill="var(--accent)" opacity="0.26">
          <path d={`M ${64 - bodyR * 0.75} ${bodyCY - 8} q -${16 + s * 2} -${12 + s * 2} -${5 + s} ${8} q ${4} ${9} ${21} ${5} Z`} />
          <path d={`M ${64 + bodyR * 0.75} ${bodyCY - 8} q ${16 + s * 2} -${12 + s * 2} ${5 + s} ${8} q -${4} ${9} -${21} ${5} Z`} />
        </g>
      )}

      {/* tail */}
      <path
        className="pet-tail"
        d={`M ${64 + bodyR * 0.85} ${bodyCY} q ${tailLen} ${2} ${tailLen * 0.9} -${tailLen * 0.85}`}
        stroke="var(--accent)" strokeWidth={3.2} strokeLinecap="round" fill="none" opacity="0.85"
      />
      {s >= 3 && (
        <circle cx={64 + bodyR * 0.85 + tailLen * 0.9} cy={bodyCY - tailLen * 0.85} r={2.4 + s * 0.35}
                fill="var(--accent2)" className="pet-tailtip" />
      )}

      {/* neck, so tall forms don't look like a head glued to a ball */}
      {neck && (
        <rect x="59" y={headY + headR - 5} width="10"
              height={Math.max(0, bodyCY - bodyR * 0.7 - headY - headR + 8)}
              rx="5" fill="var(--accent)" opacity="0.75" />
      )}

      {/* back spines */}
      {spines && (
        <g opacity="0.8">
          {[0, 1, 2].map((i) => (
            <path key={i}
                  d={`M ${64 - bodyR * 0.72 + i * 3} ${bodyCY - 6 - i * 7} l -${6 + i} -${5 + i * 2} l ${9 + i} ${1 + i} Z`}
                  fill="var(--accent2)" />
          ))}
        </g>
      )}

      {/* body */}
      <g className="pet-body">
        <ellipse cx="64" cy={bodyCY} rx={bodyR} ry={bodyR * 0.86} fill={`url(#pg-body-${s})`} />
        {/* belly */}
        <ellipse cx="64" cy={bodyCY + 2} rx={bodyR * 0.56} ry={bodyR * 0.5}
                 fill="#FFFFFF" opacity="0.13" />
        {/* markings appear as it matures */}
        {Array.from({ length: marks }).map((_, i) => (
          <circle key={i} cx={50 + i * 14} cy={68 + (i % 2) * 5} r={1.9}
                  fill="var(--accent2)" opacity="0.75" />
        ))}
      </g>

      {/* feet */}
      <ellipse cx={64 - bodyR * 0.42} cy={bodyCY + bodyR * 0.80} rx={5.5 + s * 0.3} ry={3.4} fill="var(--accent)" opacity="0.75" />
      <ellipse cx={64 + bodyR * 0.42} cy={bodyCY + bodyR * 0.80} rx={5.5 + s * 0.3} ry={3.4} fill="var(--accent)" opacity="0.75" />

      {/* head group — the bob animation lives here */}
      <g className="pet-head">
        {/* ears / horns */}
        <path d={`M ${64 - earSpread} ${headY - headR * 0.72}
                  q -3 -${earLen} 3 -${earLen * 1.25}
                  q 5 ${earLen * 0.45} 4 ${earLen * 0.95} Z`}
              fill="var(--accent)" opacity="0.9" />
        <path d={`M ${64 + earSpread} ${headY - headR * 0.72}
                  q 3 -${earLen} -3 -${earLen * 1.25}
                  q -5 ${earLen * 0.45} -4 ${earLen * 0.95} Z`}
              fill="var(--accent)" opacity="0.9" />

        {crown && (
          <g className="pet-crown">
            <path d={`M ${64 - 13} ${headY - headR + 2}
                      l 4 -8 l 4.5 5 l 4.5 -9 l 4.5 9 l 4.5 -5 l 4 8 Z`}
                  fill="var(--accent2)" opacity="0.95" />
            <circle cx="64" cy={headY - headR - 6} r="2" fill="#FFFFFF" opacity="0.9" />
          </g>
        )}

        <circle cx="64" cy={headY} r={headR} fill={`url(#pg-body-${s})`} />

        {/* eyes */}
        {closed ? (
          <>
            <path d={`M ${64 - 8.5} ${headY} q 4 3 8 0`} stroke="var(--bg)" strokeWidth="2"
                  fill="none" strokeLinecap="round" />
            <path d={`M ${64 + 0.5} ${headY} q 4 3 8 0`} stroke="var(--bg)" strokeWidth="2"
                  fill="none" strokeLinecap="round" />
          </>
        ) : (
          <g className="pet-eyes">
            <ellipse cx={64 - 7.5} cy={headY} rx={eyeR} ry={eyeH / 2} fill="var(--bg)" />
            <ellipse cx={64 + 7.5} cy={headY} rx={eyeR} ry={eyeH / 2} fill="var(--bg)" />
            <circle cx={64 - 6.2} cy={headY - 1.4} r={1.25} fill="#FFFFFF" opacity="0.92" />
            <circle cx={64 + 8.8} cy={headY - 1.4} r={1.25} fill="#FFFFFF" opacity="0.92" />
          </g>
        )}

        {/* mouth */}
        <path d={mouthD} stroke="var(--bg)" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.85" />

        {/* cheek blush when happy */}
        {wide && (
          <>
            <ellipse cx={64 - 15} cy={headY + 4} rx="3.4" ry="2.1" fill="var(--accent2)" opacity="0.5" />
            <ellipse cx={64 + 15} cy={headY + 4} rx="3.4" ry="2.1" fill="var(--accent2)" opacity="0.5" />
          </>
        )}
      </g>

      {/* orbiting motes, count scales with stage */}
      {s >= 1 && (
        <g className="pet-orbit">
          {Array.from({ length: Math.min(4, s) }).map((_, i) => (
            <circle key={i} cx="64" cy={bodyCY - 8 - auraR} r={1.6 + i * 0.25}
                    fill="var(--accent2)" opacity="0.8"
                    style={{ transformOrigin: `64px ${bodyCY - 8}px`, transform: `rotate(${i * (360 / Math.min(4, s))}deg)` }} />
          ))}
        </g>
      )}
    </svg>
  );
});

export { PET_FORMS, PetCreature, formForLevel, nextFormAfter, petBond, petBus, petContextSummary, petGreeting, undoBus, usePet };
