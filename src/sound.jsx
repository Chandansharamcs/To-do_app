import { useState, useEffect, useCallback } from "react";
import { ringCycle, RING_CYCLE_S } from "./lib/alarm.mjs";


// ============================================================
// SOUND (v47)
//
// Everything is synthesised. No audio files, no CDN, nothing for the service
// worker to precache and nothing to 404 — same rule the icons follow.
//
// Three layers, three buses, one master:
//
//   ui       short envelope-shaped tones for taps, marks and rewards
//   ambient  a continuous bed, off by default
//   alarm    the pomodoro ring, loud on purpose and interruptible
//
// They are separate buses so the ambient bed can sit well under the UI
// without making the UI quiet too, and so the alarm can duck the other two
// rather than fighting them.
// ============================================================

const SOUND_KEY = "tasksh.sound.v1";
const SOUND_SETTINGS_KEY = "tasksh.soundcfg.v1";

// v72: ambient is back to "off" by default.
//
// v71 turned it on because he asked for ambient; he then told me to leave the
// ambient beds alone, so the default is silence again and the beds stay where
// they are for anyone who wants one. The interaction cues are the sounds that
// matter here -- those play on every tap and are not optional.
const SOUND_DEFAULTS = { volume: 70, ambient: "off", ambientVolume: 30, alarmSeconds: 10 };

function loadSoundCfg() {
  try {
    const raw = JSON.parse(localStorage.getItem(SOUND_SETTINGS_KEY) || "null") || {};
    const clamp = (v, d) => (Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : d);
    return {
      volume: clamp(raw.volume, SOUND_DEFAULTS.volume),
      ambientVolume: clamp(raw.ambientVolume, SOUND_DEFAULTS.ambientVolume),
      ambient: AMBIENT_SCENES.some((s) => s.id === raw.ambient) ? raw.ambient : "off",
      alarmSeconds: [0, 3, 10, 20].includes(raw.alarmSeconds) ? raw.alarmSeconds : SOUND_DEFAULTS.alarmSeconds,
    };
  } catch {
    return { ...SOUND_DEFAULTS };
  }
}

function saveSoundCfg(cfg) {
  try { localStorage.setItem(SOUND_SETTINGS_KEY, JSON.stringify(cfg)); } catch {}
}

let __audioCtx = null;
let __buses = null;
let __audioUnlocked = false;

function getAudioCtx() {
  if (!__audioCtx) {
    const Ctx = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!Ctx) return null;
    __audioCtx = new Ctx();
  }
  if (__audioCtx.state === "suspended") __audioCtx.resume();
  return __audioCtx;
}

/**
 * v66: one unlock, on the first real gesture, for the whole app.
 *
 * A browser may only start an AudioContext from a user gesture. Because the
 * context was created lazily on the first *sound*, that first sound decided
 * the fate of every later one: if it happened to fire from a timer or an
 * effect (a toast, a level-up, the pomodoro alarm) instead of from a tap, the
 * context came up suspended and everything scheduled afterwards landed on a
 * frozen clock and was silently dropped. Touching anything that eventually
 * ran a gesture -- opening the sound settings, for instance -- resumed it,
 * which is why the audio looked like it "only worked after the vault tab".
 *
 * Unlocking on the first pointer or key event anywhere removes the ordering
 * dependency: by the time any sound is asked for, the context is already
 * running.
 */
function unlockAudio() {
  if (__audioUnlocked) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const done = () => {
    __audioUnlocked = true;
    // v71: the bed is a default now, so it has to survive the fact that it
    // cannot start before a gesture. The effect that owns it runs on mount,
    // i.e. before any tap, so this is the moment it becomes possible -- and
    // without this the app would sit silently until the user happened to open
    // the sound panel, which is the "sound doesn't work" report.
    try {
      if (isSoundOn()) startAmbient(loadSoundCfg().ambient);
    } catch { /* never let audio stand between a tap and the tap landing */ }
  };
  if (ctx.state === "running") { done(); return; }
  const p = ctx.resume();
  if (p && typeof p.then === "function") p.then(done).catch(() => {});
  else done();
}

// Guarded on addEventListener as well as on window: the audio tests drive
// this module with a fake window that has no event system, and a bare
// window check is not the same question.
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  const kick = () => { unlockAudio(); };
  for (const ev of ["pointerdown", "touchstart", "keydown", "click"]) {
    window.addEventListener(ev, kick, { capture: true, passive: true });
  }
}

/** Master → { ui, ambient, alarm }. Built once, lazily. */
function getBuses() {
  const ctx = getAudioCtx();
  if (!ctx) return null;
  if (__buses && __buses.ctx === ctx) return __buses;
  // v66: the old chain was raw oscillators straight into the speakers, which
  // is why the palette read as "beeps" -- nothing softened the top end and
  // nothing gave the notes a room. A gentle lowpass plus one short feedback
  // delay is most of the difference between a test tone and a terminal that
  // sounds like it has a body.
  const master = ctx.createGain();
  const soft = ctx.createBiquadFilter();
  soft.type = "lowpass";
  soft.frequency.value = 7200;
  soft.Q.value = 0.4;
  soft.connect(master);
  master.connect(ctx.destination);

  const mk = (g) => { const n = ctx.createGain(); n.gain.value = g; n.connect(soft); return n; };

  const delay = ctx.createDelay(0.5);
  delay.delayTime.value = 0.085;
  const fb = ctx.createGain(); fb.gain.value = 0.19;
  const wetGain = ctx.createGain(); wetGain.gain.value = 0.5;
  const wetLp = ctx.createBiquadFilter(); wetLp.type = "lowpass"; wetLp.frequency.value = 3200;
  delay.connect(wetLp); wetLp.connect(fb); fb.connect(delay);
  wetLp.connect(wetGain); wetGain.connect(soft);

  __buses = { ctx, master, soft, delay, ui: mk(1), ambient: mk(0), alarm: mk(1) };
  applySoundCfg(loadSoundCfg());
  return __buses;
}

/** Volume lives on the bus gains, not on every note, so a change takes
 *  effect on sounds already scheduled. */
function applySoundCfg(cfg) {
  if (!__buses) return;
  const t = __buses.ctx.currentTime;
  __buses.master.gain.setTargetAtTime(cfg.volume / 100, t, 0.02);
  __buses.ambient.gain.setTargetAtTime(
    cfg.ambient === "off" ? 0 : (cfg.ambientVolume / 100) * 0.5, t, 0.35
  );
}

function isSoundOn() {
  try {
    const raw = localStorage.getItem(SOUND_KEY);
    return raw === null ? true : raw === "1";
  } catch {
    return true;
  }
}

function setSoundOn(on) {
  try { localStorage.setItem(SOUND_KEY, on ? "1" : "0"); } catch {}
}

/** Plays a short envelope-shaped tone, or a sequence of them.
 *
 *  `bus` picks the output. The envelope is exponential in and out because a
 *  square-edged gain change on a sine is an audible click, and a UI that
 *  clicks on every tap is the thing people mute.
 */
/** Runs `fn` once the context is actually running.
 *
 * v66: scheduling on a suspended context is not "a sound that arrives late",
 * it is a sound placed at a `currentTime` that never advances, so it is lost.
 * Everything that makes noise goes through here first. */
function withAudio(fn) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  if (ctx.state === "running") { fn(); return; }
  const p = ctx.resume();
  if (p && typeof p.then === "function") p.then(() => { if (ctx.state === "running") fn(); }).catch(() => {});
  else fn();
}

function playTone(specs, busName = "ui") {
  if (!isSoundOn()) return;
  withAudio(() => playToneNow(specs, busName));
}

function playToneNow(specs, busName = "ui") {
  const buses = getBuses();
  if (!buses) return;
  const { ctx } = buses;
  const out = buses[busName] || buses.ui;
  const now = ctx.currentTime;
  specs.forEach(({ freq, start = 0, dur = 0.08, type = "sine", gain = 0.05, detune = 0, slideTo = 0, space = 0 }) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), now + start + dur);
    if (detune) osc.detune.setValueAtTime(detune, now + start);
    g.gain.setValueAtTime(0.0001, now + start);
    g.gain.exponentialRampToValueAtTime(gain, now + start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
    osc.connect(g);
    g.connect(out);
    // `space` feeds the same note into the room as well as the bus
    if (space > 0 && buses.delay) {
      const send = ctx.createGain();
      send.gain.value = space;
      g.connect(send);
      send.connect(buses.delay);
    }
    osc.start(now + start);
    osc.stop(now + start + dur + 0.02);
  });
}

/** A short burst of filtered noise — the percussive half of the palette.
 *  Oscillators alone cannot do a "tick" or a paper-shuffle "whoosh". */
function playNoise(spec, busName = "ui") {
  if (!isSoundOn()) return;
  withAudio(() => playNoiseNow(spec, busName));
}

function playNoiseNow({ dur = 0.08, gain = 0.03, type = "highpass", freq = 1200, q = 1 } = {}, busName = "ui") {
  if (!isSoundOn()) return;
  const buses = getBuses();
  if (!buses) return;
  const { ctx } = buses;
  const frames = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filt = ctx.createBiquadFilter();
  filt.type = type;
  filt.frequency.value = freq;
  filt.Q.value = q;
  const g = ctx.createGain();
  const now = ctx.currentTime;
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  src.connect(filt); filt.connect(g); g.connect(buses[busName] || buses.ui);
  src.start(now);
  src.stop(now + dur + 0.02);
}

/** One cue at a time, per kind.
 *
 *  v72: `sound.click()` is wired to 84 places, and several of them fire in
 *  bursts -- a swipe, a re-render, a list that commits three things at once.
 *  Two taps 4ms apart schedule two transients that sum into a buzz, which is
 *  the single most common reason UI sounds feel cheap. 26ms is under the
 *  threshold where a repeat reads as a separate event and over the one where
 *  it sums into a click.
 */
const __cueAt = Object.create(null);
function cueOnce(kind, ms, fn) {
  // The WALL clock, deliberately. The first version gated on
  // ctx.currentTime, and a suspended context freezes that clock -- so the
  // first cue after muting would close the gate and never reopen it. A test
  // caught it: five calls spaced 40ms apart produced one sound instead of
  // five. performance.now() always advances, whatever the audio is doing.
  const now = typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
  const last = __cueAt[kind] || -1e9;
  if (now - last < ms) return;
  __cueAt[kind] = now;
  fn();
}

const sound = {
  // v66: rewritten. The old palette was square and sawtooth tones between
  // 165 and 720Hz at tiny gains -- thin, buzzy, and it read as "beeping"
  // rather than as a terminal. Two changes carry most of the improvement:
  // an octave up (small speakers reproduce 1-2kHz far better than 300Hz),
  // and every note now lands in the room instead of stopping dead.
  //
  // --- taps and navigation
  // v72: the whole palette was rebuilt around one idea -- every cue is part of
  // the same chord. A major pentatonic (A C# E F# A) means no two sounds can
  // clash, so a screen that fires four of them in sequence still sounds like
  // one instrument rather than four.
  //
  // click is the most-used cue (84 call sites), so it is the shortest and the
  // quietest: a felt tap, not a beep. It rises a whole tone because an upward
  // interval reads as "that worked" and nothing else in the app does that.
  click: () => cueOnce("click", 26, () => {
    playNoise({ dur: 0.009, gain: 0.012, freq: 4200, type: "highpass" });
    playTone([{ freq: 1046.5, dur: 0.045, type: "sine", gain: 0.045,
                slideTo: 1174.7, space: 0.1 }]);
  }),
  tick: () => cueOnce("tick", 18, () =>
    playTone([{ freq: 1568, dur: 0.028, type: "sine", gain: 0.016 }])),
  // direction matters: going on rises, going off falls, and both end on a note
  // from the same chord
  toggle: (on = true) => cueOnce("toggle", 40, () =>
    playTone([
      { freq: on ? 659.3 : 880.0, dur: 0.06, type: "sine", gain: 0.044, space: 0.12 },
      { freq: on ? 880.0 : 659.3, start: 0.045, dur: 0.08, type: "sine", gain: 0.036, space: 0.16 },
    ])),
  /** A box being ticked: the small reward that has to survive being heard
   *  a hundred times a day. Wood, not glass -- a low note plus its fifth. */
  check: () => cueOnce("check", 60, () => {
    playNoise({ dur: 0.014, gain: 0.012, freq: 2600, type: "bandpass", q: 1.1 });
    playTone([
      { freq: 659.3, dur: 0.07, type: "sine", gain: 0.042, space: 0.16 },
      { freq: 987.8, start: 0.05, dur: 0.10, type: "sine", gain: 0.034, space: 0.2 },
    ]);
  }),
  /** ...and unticking it, which must not sound like a reward. One step down,
   *  quieter, no fifth. */
  untick: () => cueOnce("untick", 60, () =>
    playTone([{ freq: 587.3, dur: 0.07, type: "sine", gain: 0.030,
                slideTo: 493.9, space: 0.14 }])),
  /** A panel arriving: short and airy, so it is felt more than heard. */
  open: () => cueOnce("open", 120, () => {
    playNoise({ dur: 0.09, gain: 0.010, freq: 1800, type: "bandpass", q: 0.7 });
    playTone([{ freq: 440, dur: 0.10, type: "sine", gain: 0.018,
                slideTo: 659.3, space: 0.18 }]);
  }),
  close: () => cueOnce("close", 120, () =>
    playTone([{ freq: 659.3, dur: 0.09, type: "sine", gain: 0.016,
                slideTo: 415.3, space: 0.16 }])),
  whoosh: () => {
    playNoise({ dur: 0.11, gain: 0.018, freq: 1500, type: "bandpass", q: 0.6 });
    playTone([{ freq: 659.3, dur: 0.09, type: "sine", gain: 0.022, slideTo: 880.0, space: 0.2 }]);
  },

  // --- outcomes
  // a real triad rather than two arbitrary tones: A, C#, E with the root
  // repeated an octave up and a longer tail on the last note
  success: () => cueOnce("success", 90, () =>
    playTone([
      { freq: 440.0, start: 0,     dur: 0.09, type: "sine", gain: 0.044, space: 0.3 },
      { freq: 554.4, start: 0.055, dur: 0.09, type: "sine", gain: 0.030, space: 0.3 },
      { freq: 659.3, start: 0.11,  dur: 0.16, type: "sine", gain: 0.026, space: 0.34 },
      { freq: 880.0, start: 0.165, dur: 0.22, type: "sine", gain: 0.018, space: 0.4 },
    ])),
  // a soft descending minor third, not a buzzer. It has to be recognisable as
  // "no" without being unpleasant, because a blocked action is not an error
  // the user needs to be scolded for.
  error: () => cueOnce("error", 110, () =>
    playTone([
      { freq: 311.1, start: 0,    dur: 0.09, type: "sine", gain: 0.030, slideTo: 261.6 },
      { freq: 233.1, start: 0.075, dur: 0.14, type: "sine", gain: 0.024, slideTo: 196.0 },
    ])),
  delete: () => {
    playNoise({ dur: 0.06, gain: 0.02, freq: 900, type: "lowpass" });
    playTone([{ freq: 440.0, dur: 0.1, type: "sine", gain: 0.026, slideTo: 329.6, space: 0.1 }]);
  },

  /** Swipe right. A major third up, in the room rather than on top of it. */
  complete: () => {
    playNoise({ dur: 0.05, gain: 0.012, freq: 2400, type: "bandpass", q: 0.9 });
    playTone([
      { freq: 659.3, start: 0,    dur: 0.1,  type: "sine", gain: 0.038, space: 0.28 },
      { freq: 880.0, start: 0.065, dur: 0.17, type: "sine", gain: 0.034, space: 0.32 },
    ]);
  },
  /** Swipe left. A minor second down: wrong-sounding on purpose, but short
   *  and low enough that it never reads as a telling-off. */
  fail: () =>
    playTone([
      { freq: 493.9, start: 0,   dur: 0.1,  type: "sine", gain: 0.030, slideTo: 440.0, space: 0.18 },
      { freq: 440.0, start: 0.07, dur: 0.16, type: "sine", gain: 0.026, slideTo: 392.0, space: 0.18 },
    ]),

  // --- money and milestones
  coin: () =>
    playTone([
      { freq: 1318.5, start: 0,     dur: 0.05, type: "sine", gain: 0.030, space: 0.22 },
      { freq: 1760.0, start: 0.035, dur: 0.1,  type: "sine", gain: 0.026, space: 0.22 },
    ]),
  levelUp: () =>
    playTone([
      { freq: 440.0,  start: 0.00, dur: 0.12, type: "sine", gain: 0.040, space: 0.3 },
      { freq: 554.4,  start: 0.10, dur: 0.12, type: "sine", gain: 0.040, space: 0.3 },
      { freq: 659.3,  start: 0.20, dur: 0.14, type: "sine", gain: 0.044, space: 0.34 },
      { freq: 880.0,  start: 0.32, dur: 0.34, type: "sine", gain: 0.048, space: 0.4 },
      { freq: 880.0,  start: 0.32, dur: 0.34, type: "sine", gain: 0.016, detune: 9, space: 0.4 },
    ]),
  achievement: () =>
    playTone([
      { freq: 659.3,  start: 0,    dur: 0.1,  type: "sine", gain: 0.038, space: 0.25 },
      { freq: 880.0,  start: 0.08, dur: 0.1,  type: "sine", gain: 0.038, space: 0.25 },
      { freq: 1108.7, start: 0.16, dur: 0.24, type: "sine", gain: 0.042, space: 0.34 },
    ]),

  /** The rngdle reveal: a rising sweep whose length matches the reveal, and
   *  a landing whose pitch is the rarity. A mythic should sound like one
   *  before you have finished reading the word. */
  reveal: (ms = 600) => {
    const dur = Math.max(0.12, Math.min(3, ms / 1000));
    playTone([{ freq: 220, dur, type: "sine", gain: 0.022, slideTo: 880, space: 0.2 }]);
  },
  land: (tier = 0) => {
    // Number.isFinite first: [..][NaN] is undefined, and an undefined
    // frequency is a silent note rather than a loud error
    const t = Number.isFinite(tier) ? Math.max(0, Math.min(5, Math.round(tier))) : 0;
    const base = [440.0, 554.4, 659.3, 880.0, 1108.7, 1318.5][t];
    playTone([
      { freq: base, start: 0, dur: 0.14, type: "sine", gain: 0.05, space: 0.25 },
      { freq: base * 1.5, start: 0.1, dur: 0.22, type: "sine", gain: 0.04, space: 0.3 },
      ...(t >= 4 ? [{ freq: base * 2, start: 0.22, dur: 0.34, type: "sine", gain: 0.045, space: 0.38 }] : []),
    ]);
  },
  cash: () => {
    playNoise({ dur: 0.05, gain: 0.02, freq: 3400, type: "highpass" });
    playTone([{ freq: 1108.7, start: 0.03, dur: 0.12, type: "sine", gain: 0.030, space: 0.2 }]);
  },

};

// ---- the alarm -------------------------------------------------------------

/** Builds the pomodoro ring as data.
 *
 *  Pure, so the thing that matters about it — that it lasts the number of
 *  seconds it claims, gets louder rather than just longer, and never exceeds
 *  a gain that would clip — is testable without a speaker.
 *
 *  Shape: a rising three-note figure repeated with a widening interval and
 *  a growing level. A single tone repeated for ten seconds is a smoke alarm;
 *  this has to be noticeable from the next room and still switchoffable
 *  without resentment.
 */
function buildAlarmPattern(seconds = 10) {
  const total = Math.max(0, Math.min(60, seconds));
  if (!total) return [];
  // 1.0s cycle, not 1.6: at 1.6 a three-second ring left a 1.02s hole in the
  // middle and stopped 0.8s early, which reads as "it gave up" rather than
  // "it rang for three seconds".
  const cycle = 1.0;
  const rounds = Math.max(1, Math.ceil(total / cycle));
  const specs = [];
  for (let r = 0; r < rounds; r++) {
    const t0 = r * cycle;
    if (t0 >= total) break;
    // level climbs to a ceiling, so a ring you slept through gets more
    // insistent without ever becoming distortion
    const level = Math.min(0.085, 0.045 + r * 0.006);
    const step = Math.min(4, r);
    const notes = [660 + step * 20, 880 + step * 30, 990 + step * 40];
    notes.forEach((freq, i) => {
      const start = t0 + i * 0.22;
      if (start >= total) return;
      specs.push({
        freq,
        start,
        dur: Math.min(0.2, Math.max(0.04, total - start)),
        type: "sine",
        gain: level,
      });
    });
  }
  // Hold the last note out to the full length. Without this the ring is
  // always a fraction of a cycle short of what the setting promised, and
  // "10 seconds" that stops at 8.6 is simply a wrong number in the UI.
  if (specs.length) {
    const last = specs[specs.length - 1];
    const end = last.start + last.dur;
    if (end < total - 0.02) last.dur = total - last.start;
  }
  return specs;
}

/** Vibration to match. Android caps patterns, so this stays short-ish and
 *  is re-issued rather than scheduled as one enormous array. */
function buildVibratePattern(seconds = 10) {
  const total = Math.max(0, Math.min(60, seconds)) * 1000;
  const out = [];
  let t = 0;
  while (t < total) {
    const on = 220, off = 380;
    if (t + on > total) break;
    out.push(on);
    t += on;
    if (t + off > total) break;
    out.push(off);
    t += off;
  }
  return out;
}

let __alarmStop = null;

/** Rings, and hands back the way to stop it.
 *
 *  A ten-second alarm you cannot silence is a punishment, so every caller
 *  gets a stop function and the UI shows a button wired to it. Calling this
 *  again while one is running replaces it rather than stacking.
 */
function ringAlarm(seconds) {
  const cfg = loadSoundCfg();
  const dur = seconds === undefined ? cfg.alarmSeconds : seconds;
  stopAlarm();
  if (!dur) return () => {};

  const specs = buildAlarmPattern(dur);
  if (isSoundOn()) playTone(specs, "alarm");
  try { navigator.vibrate && navigator.vibrate(buildVibratePattern(dur)); } catch {}

  const buses = __buses;
  const timer = setTimeout(() => { __alarmStop = null; }, dur * 1000 + 400);

  __alarmStop = () => {
    clearTimeout(timer);
    try { navigator.vibrate && navigator.vibrate(0); } catch {}
    if (buses) {
      // cut the alarm bus rather than chasing every scheduled oscillator,
      // then let it back up for the next ring
      const t = buses.ctx.currentTime;
      buses.alarm.gain.cancelScheduledValues(t);
      buses.alarm.gain.setTargetAtTime(0, t, 0.02);
      setTimeout(() => { try { buses.alarm.gain.setValueAtTime(1, buses.ctx.currentTime); } catch {} }, 250);
    }
    __alarmStop = null;
  };
  return __alarmStop;
}

function stopAlarm() {
  if (__alarmStop) __alarmStop();
}

function alarmRinging() {
  return !!__alarmStop;
}

// ---- the ambient bed -------------------------------------------------------

/** Four beds, all built from noise and slow filters rather than samples.
 *  `off` is the default: a task app that starts making noise on its own is
 *  one you uninstall. */
const AMBIENT_SCENES = [
  { id: "off",   label: "off",        desc: "silence" },
  { id: "cozy",  label: "cozy",       desc: "a warm major-seventh pad and a music box, very quiet" },
  { id: "rain",  label: "rain",       desc: "steady, filtered, no thunder" },
  { id: "room",  label: "server room", desc: "a low hum and some air" },
  { id: "tape",  label: "tape",       desc: "pink noise with slow wow" },
  { id: "night", label: "night",      desc: "a deep drone, very little else" },
];

let __ambient = null;

/** One looping noise buffer, generated once and reused by every scene.
 *  Four seconds is long enough that the loop point is not audible under a
 *  filter, and small enough to be cheap (about 700 KB at 44.1 kHz). */
function ambientNoiseBuffer(ctx) {
  if (ambientNoiseBuffer.cache && ambientNoiseBuffer.cache.sampleRate === ctx.sampleRate) {
    return ambientNoiseBuffer.cache;
  }
  const frames = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, frames, ctx.sampleRate);
  const d = buf.getChannelData(0);
  // pink-ish: a cheap one-pole cascade, which sounds far less harsh than
  // white and costs nothing to generate
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < frames; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.0990460;
    b1 = 0.96300 * b1 + w * 0.2965164;
    b2 = 0.57000 * b2 + w * 1.0526913;
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
  }
  ambientNoiseBuffer.cache = buf;
  return buf;
}

function stopAmbient() {
  if (!__ambient) return;
  try { __ambient.nodes.forEach((n) => { try { n.stop && n.stop(); } catch {} try { n.disconnect(); } catch {} }); } catch {}
  __ambient = null;
}

/** Starts (or swaps) the bed. Idempotent for the same scene, so the
 *  visibility handler can call it freely. */
function startAmbient(sceneId) {
  const buses = getBuses();
  if (!buses) return;
  if (!sceneId || sceneId === "off" || !isSoundOn()) { stopAmbient(); return; }
  if (__ambient && __ambient.id === sceneId) return;
  stopAmbient();

  const { ctx } = buses;
  const nodes = [];
  const now = ctx.currentTime;

  // v67: every scene is now a bed of LAYERS rather than one filter on one
  // noise source. That is the whole difference between "hiss" and "rain":
  // a single band of noise has no body and no movement, and the ear hears a
  // recording of nothing. Each helper below adds one layer and returns its
  // own gain so it can fade in with the rest.
  const bed = ctx.createGain();
  bed.gain.value = 0;
  bed.connect(buses.ambient);
  nodes.push(bed);

  /** Filtered noise: the body of every scene. */
  const noise = ({ type = "bandpass", freq = 1000, q = 0.7, gain = 0.2, lfo = 0, depth = 0, rate = 0.08 }) => {
    const src = ctx.createBufferSource();
    src.buffer = ambientNoiseBuffer(ctx);
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = freq;
    filt.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filt); filt.connect(g); g.connect(bed);
    src.start(now);
    nodes.push(src, filt, g);
    if (lfo) {
      // a slow wander on the filter: this is what stops a bed sounding like
      // a loop. rate is in Hz, depth in Hz of filter travel.
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.frequency.value = lfo;
      og.gain.value = depth;
      o.connect(og); og.connect(filt.frequency);
      o.start(now);
      nodes.push(o, og);
    }
    // the source comes back too: the tape scene has to reach its detune
    return { gain: g, src, filt };
  };

  /** A steady tone: hum, drone, the floor under the noise. */
  const tone = ({ freq = 60, type = "sine", gain = 0.05, detune = 0, wobble = 0, wobbleDepth = 0 }) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    if (detune) o.detune.value = detune;
    g.gain.value = gain;
    o.connect(g); g.connect(bed);
    o.start(now);
    nodes.push(o, g);
    if (wobble) {
      const l = ctx.createOscillator();
      const lg = ctx.createGain();
      l.frequency.value = wobble;
      lg.gain.value = wobbleDepth;
      l.connect(lg); lg.connect(g.gain);
      l.start(now);
      nodes.push(l, lg);
    }
    return g;
  };

  /** Amplitude movement for a layer: what makes rain surge instead of sit. */
  const swell = (target, rate, depth) => {
    const l = ctx.createOscillator();
    const lg = ctx.createGain();
    l.frequency.value = rate;
    lg.gain.value = depth;
    l.connect(lg); lg.connect(target.gain);
    l.start(now);
    nodes.push(l, lg);
  };

  if (sceneId === "rain") {
    // three bands: the hiss of drops hitting, the body of the fall, and the
    // low wash of water on a surface. Swells are deliberately out of step so
    // they never line up into an audible pulse.
    const hiss = noise({ type: "highpass", freq: 2600, q: 0.5, gain: 0.11, lfo: 0.07, depth: 400 });
    const body = noise({ type: "bandpass", freq: 900, q: 0.4, gain: 0.16, lfo: 0.05, depth: 180 });
    noise({ type: "lowpass", freq: 260, q: 0.6, gain: 0.1, lfo: 0.03, depth: 60 });
    swell(hiss.gain, 0.11, 0.03);
    swell(body.gain, 0.037, 0.035);
  } else if (sceneId === "room") {
    // a fan, and the mains hum of the rack it sits in: 50Hz plus its second
    // and third harmonics, because a single sine reads as a test tone
    noise({ type: "bandpass", freq: 620, q: 0.35, gain: 0.1, lfo: 0.04, depth: 120 });
    const air = noise({ type: "lowpass", freq: 1800, q: 0.5, gain: 0.05, lfo: 0.06, depth: 200 });
    tone({ freq: 50, gain: 0.035 });
    tone({ freq: 100, gain: 0.018 });
    tone({ freq: 150, gain: 0.008 });
    swell(air.gain, 0.09, 0.018);
  } else if (sceneId === "tape") {
    // hiss with the top rolled off, plus wow (slow) and flutter (fast and
    // very shallow). Both act on the source detune, which is what actually
    // moves the pitch the way a worn capstan does.
    const tapeLayer = noise({ type: "lowpass", freq: 3400, q: 0.4, gain: 0.14, lfo: 0.02, depth: 300 });
    noise({ type: "highpass", freq: 5200, q: 0.5, gain: 0.015 });
    tone({ freq: 62, gain: 0.02, wobble: 0.13, wobbleDepth: 0.012 });
    // wow acts on the SOURCE's detune, in cents. Connecting it to a gain node
    // instead would have injected a 0.27Hz signal into the audio path as a
    // slow DC thump -- audible, and not tape.
    const wow = ctx.createOscillator();
    const wowG = ctx.createGain();
    wow.frequency.value = 0.27;
    wowG.gain.value = 11;                     // cents
    wow.connect(wowG);
    wowG.connect(tapeLayer.src.detune);
    wow.start(now);
    nodes.push(wow, wowG);
  } else {
    // night: a deep drone with a slow beat between two detuned tones, and
    // almost nothing else -- the quietest scene, which is the point
    noise({ type: "lowpass", freq: 220, q: 0.6, gain: 0.07, lfo: 0.02, depth: 30 });
    // a whisper of air above the drone: without it the scene is a hum alone,
    // which reads as a fault rather than as quiet
    noise({ type: "bandpass", freq: 760, q: 0.9, gain: 0.012, lfo: 0.015, depth: 90 });
    tone({ freq: 55, gain: 0.045 });
    tone({ freq: 55, gain: 0.03, detune: 7 });   // the beat
    tone({ freq: 82.5, gain: 0.012 });
  }

  if (sceneId === "cozy") {
    // v71: the one bed built from PITCH rather than noise. Everything else
    // here is filtered hiss with a tone under it, which is a room, not a
    // mood. This is a warm major seventh (A2, E3, C#4, E4, G#4) held under a
    // whisper of air, with a music box on top that plays a note every few
    // seconds. The intervals are wide and the notes are quiet: the point is
    // that you stop noticing it.
    const air = noise({ type: "lowpass", freq: 1100, q: 0.5, gain: 0.035, lfo: 0.05, depth: 140 });
    swell(air.gain, 0.06, 0.012);

    // the chord. Detunes are in cents and deliberately not equal: two voices
    // a couple of cents apart beat slowly, and that slow beat is what makes a
    // held pad sound alive instead of frozen.
    tone({ freq: 110.00, type: "sine",     gain: 0.050, detune: -3, wobble: 0.09, wobbleDepth: 0.006 });
    tone({ freq: 164.81, type: "sine",     gain: 0.030, detune: +4, wobble: 0.07, wobbleDepth: 0.004 });
    tone({ freq: 277.18, type: "triangle", gain: 0.016, detune: -6, wobble: 0.05, wobbleDepth: 0.003 });
    tone({ freq: 329.63, type: "sine",     gain: 0.012, detune: +2 });
    tone({ freq: 415.30, type: "sine",     gain: 0.008, detune: -4, wobble: 0.11, wobbleDepth: 0.002 });

    // the music box: A major pentatonic, so every note agrees with the chord
    // and nothing can land badly. Each note is its own oscillator with a soft
    // attack and a long decay, then it stops itself -- nothing accumulates.
    const BOX = [880.00, 1108.73, 1318.51, 659.26, 987.77];
    let step = 0;
    const pluck = () => {
      if (!__ambient || __ambient.id !== "cozy") return;
      const t = ctx.currentTime + 0.02;
      const f = BOX[step % BOX.length];
      step += 1 + (step % 3 === 0 ? 1 : 0);        // skips, so it is not a scale
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      o.type = "sine";
      o.frequency.value = f;
      lp.type = "lowpass";
      lp.frequency.value = 2600;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.020, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
      o.connect(lp); lp.connect(g); g.connect(bed);
      o.start(t);
      o.stop(t + 2.7);
    };
    const boxTimer = setInterval(pluck, 7400);
    setTimeout(pluck, 2200);
    nodes.push({ stop() { clearInterval(boxTimer); }, disconnect() {} });
  }

  // one slow fade for the whole bed, so a swap never clicks
  bed.gain.setTargetAtTime(1, now, 0.9);
  __ambient = { id: sceneId, nodes };
}

function ambientPlaying() {
  return __ambient ? __ambient.id : null;
}

/** What the audio system actually thinks is happening.
 *
 *  v71: "sound doesn't work" is unactionable. This makes it a sentence: is
 *  there a context, is it running, is a bed playing, at what volume. It is
 *  read by the SOUND row only, and it never throws -- every field has a
 *  fallback.
 */
function audioStatus() {
  const hasApi = typeof window !== "undefined" && !!(window.AudioContext || window.webkitAudioContext);
  const ctx = __audioCtx;
  let cfg = SOUND_DEFAULTS;
  try { cfg = loadSoundCfg(); } catch { /* defaults are fine */ }
  return {
    hasApi,
    state: !hasApi ? "unsupported" : ctx ? ctx.state : "not started",
    unlocked: __audioUnlocked,
    bed: ambientPlaying(),
    muted: !isSoundOn(),
    volume: cfg.volume,
    bedLevel: cfg.ambientVolume,
  };
}

/** A short warm chord, so "is there any sound at all" is one tap to answer. */
function playTestChime() {
  // resume() is asynchronous: the context reports "running" a tick later, so a
  // reader taken straight after this call still says suspended. The SOUND row
  // already re-reads once a second; this makes the reason obvious instead of
  // looking like the button did nothing.
  unlockAudio();
  withAudio(() => {
    playTone([
      { freq: 440.00, start: 0,    dur: 0.5, type: "sine", gain: 0.06, space: 0.9 },
      { freq: 554.37, start: 0.06, dur: 0.5, type: "sine", gain: 0.05, space: 0.9 },
      { freq: 659.26, start: 0.12, dur: 0.7, type: "sine", gain: 0.045, space: 1.2 },
    ]);
  });
}

function useSoundToggle() {
  const [on, setOn] = useState(isSoundOn());
  const toggle = () => {
    const next = !on;
    setOn(next);
    setSoundOn(next);
    // the mute button has to take the ambient bed with it, or muting the app
    // leaves the one sound that never stops still playing
    if (next) {
      playTone([{ freq: 720, dur: 0.05, gain: 0.04 }]);
      startAmbient(loadSoundCfg().ambient);
    } else {
      stopAmbient();
      stopAlarm();
    }
  };
  return [on, toggle];
}

/** Owns the ambient bed for the life of the app.
 *
 *  Two rules it exists to enforce:
 *    * it never starts on its own — `off` is the default, and a task app
 *      that begins humming unprompted is one you uninstall;
 *    * it stops when the app is backgrounded. An audio graph left running
 *      behind a locked screen is battery drain that nobody will ever
 *      attribute to the right cause.
 */
function useAmbient() {
  const [cfg, setCfgState] = useState(loadSoundCfg);

  useEffect(() => {
    saveSoundCfg(cfg);
    applySoundCfg(cfg);
    if (document.hidden) stopAmbient();
    else startAmbient(isSoundOn() ? cfg.ambient : "off");
  }, [cfg]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) { stopAmbient(); stopAlarm(); }
      else startAmbient(isSoundOn() ? loadSoundCfg().ambient : "off");
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      stopAmbient();
    };
  }, []);

  const setCfg = useCallback((patch) => setCfgState((c) => ({ ...c, ...patch })), []);
  return [cfg, setCfg];
}


// ---- v95.1: the constant ring --------------------------------------------
// Loops until stopRing() (or maxMs). Plays regardless of the UI-sound toggle: it is an alarm.
let __ring = null;
function startRing({ level = 70, vibrate = true, maxMs = 600000 } = {}) {
  stopRing();
  let round = 0;
  const play = () => { try { withAudio(() => playToneNow(ringCycle(round++, level), "alarm")); } catch {} };
  const buzz = () => { try { if (vibrate && navigator.vibrate) navigator.vibrate([400, 250, 400]); } catch {} };
  play(); buzz();
  const t = setInterval(play, RING_CYCLE_S * 1000);
  const v = vibrate ? setInterval(buzz, 2400) : null;
  const cap = setTimeout(() => stopRing(), maxMs);
  __ring = () => {
    clearInterval(t); if (v) clearInterval(v); clearTimeout(cap);
    try { navigator.vibrate && navigator.vibrate(0); } catch {}
    const b = __buses;
    if (b) {
      const now = b.ctx.currentTime;
      b.alarm.gain.cancelScheduledValues(now);
      b.alarm.gain.setTargetAtTime(0, now, 0.02);
      setTimeout(() => { try { b.alarm.gain.setValueAtTime(1, b.ctx.currentTime); } catch {} }, 250);
    }
    __ring = null;
  };
  return __ring;
}
function stopRing() { if (__ring) __ring(); }
function isRinging() { return !!__ring; }

export { startRing, stopRing, isRinging, AMBIENT_SCENES, audioStatus, loadSoundCfg, playTestChime, ringAlarm, sound, stopAlarm, useAmbient, useSoundToggle };
