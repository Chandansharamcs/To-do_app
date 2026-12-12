import { logFocus } from "./lib/focus.mjs";
import { getISTDateString } from "./core.jsx";
import React, { useState, useRef, useEffect } from "react";
import { loadSoundCfg, ringAlarm, sound, stopAlarm } from "./sound.jsx";
import { NOTIFY_WORKER_URL, getDeviceId } from "./overlays.jsx";
import { loadStored } from "./tools.jsx";


// ============================================================
// TOOLS (v39)
// ============================================================
// A tab of small utilities that exist because the web versions are either
// ad-choked or paywalled. The registry below is the whole extension point:
// add an entry, get a card on the grid and a view behind it. Nothing else
// in the app needs to know a new tool exists.

const STORAGE_KEY_POMODORO = "tasksh.pomodoro.v1";

const POMO_DEFAULTS = { work: 25, short: 5, long: 15, rounds: 4 };

// Minutes, not milliseconds, everywhere the user can see. Bounds are here so
// a fat-fingered "250" can't create a four-hour block that then pays out
// four hours of coins.
const POMO_LIMITS = { work: [1, 120], short: [1, 60], long: [1, 90], rounds: [1, 12] };

// A block that ended more than this long ago is treated as abandoned rather
// than completed: the phone was in a pocket, not on a desk. No coins, no
// auto-advance -- just a reset. Two hours is long enough to cover "I left it
// running through lunch" and short enough to exclude "I opened the app three
// days later".
const POMO_STALE_MS = 2 * 60 * 60 * 1000;

const POMO_PHASES = {
  work:  { label: "focus",       color: "var(--accent)"  },
  short: { label: "short break", color: "var(--accent2)" },
  long:  { label: "long break",  color: "#8B9CF7"        },
};

function sanitisePomodoroSettings(patch) {
  const out = { ...POMO_DEFAULTS, ...(patch || {}) };
  for (const key of Object.keys(POMO_LIMITS)) {
    const [lo, hi] = POMO_LIMITS[key];
    const raw = out[key];
    // Absent is not the same as zero. Number(null) is 0, which would clamp a
    // missing "rounds" to 1 -- a corrupted save would quietly turn a 4-round
    // set into a 1-round one instead of falling back to the default.
    if (raw === null || raw === undefined || raw === "") { out[key] = POMO_DEFAULTS[key]; continue; }
    const n = Math.round(Number(raw));
    out[key] = !isFinite(n) ? POMO_DEFAULTS[key] : Math.min(hi, Math.max(lo, n));
  }
  return out;
}

function pomodoroPhaseMinutes(phase, settings) {
  const s = sanitisePomodoroSettings(settings);
  if (phase === "short") return s.short;
  if (phase === "long") return s.long;
  return s.work;
}

/** work ×N with short breaks between, one long break at the end of the set,
 *  then back to round 1. The round only advances off a SHORT break: counting
 *  it on the work block makes the last round end on "5 of 4". */
function nextPomodoroPhase(phase, round, settings) {
  const s = sanitisePomodoroSettings(settings);
  if (phase === "work") {
    return round >= s.rounds ? { phase: "long", round } : { phase: "short", round };
  }
  if (phase === "short") return { phase: "work", round: Math.min(s.rounds, round + 1) };
  return { phase: "work", round: 1 };
}

/** One coin a minute, capped. Daily quests pay 10/50/100, so a 25-minute
 *  block at 25 coins sits deliberately between "easy" and "mid" -- focus
 *  should be worth something, and never worth more than a hard quest. */
function pomodoroCoins(minutes) {
  const n = Math.round(Number(minutes) || 0);
  return Math.min(60, Math.max(1, n));
}

function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** What happened while the app wasn't running.
 *
 *  Deliberately finishes at most ONE phase. Chaining four blocks because the
 *  phone sat in a pocket for two hours would be inventing focus that never
 *  happened, and paying coins for it.
 */
function resolvePomodoroSession(session, now) {
  if (!session || !session.running || !session.endsAt) return { finished: null, stale: false };
  if (now < session.endsAt) return { finished: null, stale: false };
  const overdueMs = now - session.endsAt;
  return { finished: session.phase, overdueMs, stale: overdueMs > POMO_STALE_MS };
}

/** What the timer should look like the moment the tool opens, given what
 *  was saved and how long ago that was.
 *
 *  This has to be pure and it has to run BEFORE the first render commits.
 *  It used to be a mount effect, and React ran the per-tick completion
 *  effect in the same pass with the pre-catch-up session still in scope --
 *  so an abandoned block took the stale path and the normal path, rang, and
 *  paid out. Resolving up front means the first state the component ever
 *  holds is already correct and nothing is left running.
 */
function resolveBootPomodoro(stored, now) {
  const settings = sanitisePomodoroSettings(stored && stored.settings);
  const session = (stored && stored.session) || null;
  const idle = (phase, round) => ({ phase, round, running: false, endsAt: null, remainingMs: null });

  const r = resolvePomodoroSession(session, now);
  if (!r.finished) return { settings, session, payout: 0, rang: false };
  if (r.stale) return { settings, session: idle("work", 1), payout: 0, rang: false };

  const round = session.round || 1;
  const next = nextPomodoroPhase(session.phase, round, settings);
  const payout = session.phase === "work" ? pomodoroCoins(pomodoroPhaseMinutes("work", settings)) : 0;
  return { settings, session: idle(next.phase, next.round), payout, rang: true };
}

function loadPomodoro() {
  const raw = loadStored(STORAGE_KEY_POMODORO, null) || {};
  return {
    settings: sanitisePomodoroSettings(raw.settings),
    session: raw.session && typeof raw.session === "object" ? raw.session : null,
  };
}

function savePomodoro(state) {
  try { localStorage.setItem(STORAGE_KEY_POMODORO, JSON.stringify(state)); } catch {}
}

/** Hands the end time to the worker so its once-a-minute cron can fire a real
 *  push. Android suspends timers and audio in the background, so the in-app
 *  beep is the nice case, not the reliable one. `at = 0` cancels.
 *
 *  Never throws at the caller: a timer that works offline and rings quietly
 *  beats one that shows a network error you can do nothing about.
 */
async function syncPomodoroTimer(at, label) {
  try {
    await fetch(`${NOTIFY_WORKER_URL}/timer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId: getDeviceId(), at: at || 0, label: label || "focus block" }),
    });
  } catch { /* offline: the foreground beep still fires */ }
}

function PomodoroTool({ onReward }) {
  const boot = useRef(null);
  if (!boot.current) boot.current = resolveBootPomodoro(loadPomodoro(), Date.now());
  const [settings, setSettings] = useState(boot.current.settings);
  const [session, setSession] = useState(boot.current.session);
  const [tick, setTick] = useState(0);
  const [editing, setEditing] = useState(null);
  const [ringing, setRinging] = useState(false);
  const wakeLock = useRef(null);
  const ringTimer = useRef(null);
  // A ten-second alarm that outlives the screen it rang on is a bug you
  // hear rather than see.
  useEffect(() => () => { stopAlarm(); if (ringTimer.current) clearTimeout(ringTimer.current); }, []);

  const phase = session?.phase || "work";
  const round = session?.round || 1;
  const running = !!session?.running;
  const totalMs = pomodoroPhaseMinutes(phase, settings) * 60000;
  const leftMs = running
    ? Math.max(0, (session.endsAt || 0) - Date.now())
    : (session?.remainingMs ?? totalMs);

  useEffect(() => { savePomodoro({ settings, session }); }, [settings, session]);

  // Screen wake lock while a block runs: a locked screen is exactly when
  // Chrome suspends the audio context, so keeping it awake is what makes the
  // in-app ring fire at the right second rather than whenever you look again.
  useEffect(() => {
    let released = false;
    const acquire = async () => {
      try {
        if (running && "wakeLock" in navigator) wakeLock.current = await navigator.wakeLock.request("screen");
      } catch { /* denied or unsupported -- the push notification covers it */ }
    };
    const release = () => {
      try { wakeLock.current && wakeLock.current.release(); } catch {}
      wakeLock.current = null;
    };
    if (running) acquire(); else release();
    return () => { if (!released) { released = true; release(); } };
  }, [running]);

  const finishPhase = (finishedPhase, opts) => {
    const silent = opts && opts.silent;
    const paid = finishedPhase === "work" && !(opts && opts.noCoins);
    if (paid) { onReward(pomodoroCoins(pomodoroPhaseMinutes("work", settings))); logFocus(getISTDateString(0), pomodoroPhaseMinutes("work", settings)); }
    if (!silent) {
      const secs = loadSoundCfg().alarmSeconds;
      ringAlarm(secs);
      if (secs) {
        setRinging(true);
        if (ringTimer.current) clearTimeout(ringTimer.current);
        ringTimer.current = setTimeout(() => { setRinging(false); ringTimer.current = null; }, secs * 1000 + 300);
      }
    }
    const next = nextPomodoroPhase(finishedPhase, round, settings);
    // The next phase is queued but NOT started: coming back to a timer that
    // silently rolled into a break you never took is worse than a prompt.
    setSession({ phase: next.phase, round: next.round, running: false, endsAt: null, remainingMs: null });
    syncPomodoroTimer(0);
  };

  // The boot resolver already advanced the phase; this only settles up the
  // side effects it isn't allowed to have during render.
  useEffect(() => {
    if (boot.current.payout) { onReward(boot.current.payout); logFocus(getISTDateString(0), pomodoroPhaseMinutes("work", boot.current.settings)); }
    if (boot.current.rang || boot.current.session !== loadPomodoro().session) syncPomodoroTimer(0);
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setTick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (!running || !session?.endsAt) return;
    if (Date.now() < session.endsAt) return;
    finishPhase(session.phase, {});
  }, [tick, running, session]);

  const start = () => {
    const ms = session?.remainingMs ?? totalMs;
    const endsAt = Date.now() + ms;
    setSession({ phase, round, running: true, endsAt, remainingMs: null });
    syncPomodoroTimer(endsAt, POMO_PHASES[phase].label);
    sound.click();
  };

  const pause = () => {
    setSession({ phase, round, running: false, endsAt: null, remainingMs: leftMs });
    syncPomodoroTimer(0);
    sound.toggle();
  };

  const reset = () => {
    setSession({ phase, round, running: false, endsAt: null, remainingMs: null });
    syncPomodoroTimer(0);
    sound.delete();
  };

  /** Jump straight to a phase. The cycle still auto-advances when a block
   *  ends, but it is no longer a cage: "long break now" used to be four
   *  skips away, and each skip also moved the round counter. */
  const goToPhase = (next) => {
    setSession({ phase: next, round, running: false, endsAt: null, remainingMs: null });
    syncPomodoroTimer(0);
    sound.click();
  };

  const setRound = (n) => {
    const r = Math.min(settings.rounds, Math.max(1, n));
    setSession({ phase, round: r, running: false, endsAt: null, remainingMs: null });
    syncPomodoroTimer(0);
    sound.click();
  };

  const skip = () => {
    const next = nextPomodoroPhase(phase, round, settings);
    setSession({ phase: next.phase, round: next.round, running: false, endsAt: null, remainingMs: null });
    syncPomodoroTimer(0);
    sound.whoosh();
  };

  const bump = (key, by) => {
    setSettings((s) => {
      const nextVal = sanitisePomodoroSettings({ ...s, [key]: (s[key] || 0) + by });
      return nextVal;
    });
    // An edit to the CURRENT phase's length only applies once it's idle --
    // shortening a running block to below the elapsed time would end it
    // retroactively, which reads as a crash.
    if (!running) setSession((prev) => (prev ? { ...prev, remainingMs: null } : prev));
    sound.click();
  };

  const pct = totalMs > 0 ? Math.min(1, Math.max(0, 1 - leftMs / totalMs)) : 0;
  const R = 52;
  const C = 2 * Math.PI * R;
  const meta = POMO_PHASES[phase];

  return (
    <div className="pomo">
      <div className="pomo-dial">
        <svg viewBox="0 0 120 120" className="pomo-ring" aria-hidden="true">
          <circle cx="60" cy="60" r={R} className="pomo-ring-track" />
          <circle
            cx="60" cy="60" r={R}
            className="pomo-ring-fill"
            style={{
              stroke: meta.color,
              strokeDasharray: C,
              strokeDashoffset: C * (1 - pct),
            }}
          />
        </svg>
        <div className="pomo-centre">
          <div className="pomo-clock">{formatClock(leftMs)}</div>
          <div className="pomo-phase" style={{ color: meta.color }}>{meta.label}</div>
        </div>
      </div>

      {ringing && (
        <button
          className="pomo-silence"
          onClick={() => {
            stopAlarm();
            setRinging(false);
            if (ringTimer.current) { clearTimeout(ringTimer.current); ringTimer.current = null; }
          }}
        >
          ■ silence
        </button>
      )}

      <div className="pomo-phase-pick" role="group" aria-label="Choose a block">
        {[["work", "focus"], ["short", "short"], ["long", "long"]].map(([id, label]) => (
          <button
            key={id}
            className={`pomo-chip ${phase === id ? "on" : ""}`}
            style={phase === id ? { borderColor: POMO_PHASES[id].color, color: POMO_PHASES[id].color } : undefined}
            onClick={() => goToPhase(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="pomo-pips" aria-label={`round ${round} of ${settings.rounds}`}>
        {Array.from({ length: settings.rounds }, (_, i) => (
          <button
            key={i}
            className={`pomo-pip ${i + 1 < round ? "done" : ""} ${i + 1 === round ? "active" : ""}`}
            onClick={() => setRound(i + 1)}
            aria-label={`go to round ${i + 1}`}
          />
        ))}
        <span className="pomo-round">round {round}/{settings.rounds}</span>
      </div>

      <div className="pomo-controls">
        {running ? (
          <button className="pomo-btn primary" onClick={pause}>pause</button>
        ) : (
          <button className="pomo-btn primary" onClick={start}>
            {leftMs < totalMs ? "resume" : "start"}
          </button>
        )}
        <button className="pomo-btn" onClick={reset}>reset</button>
        <button className="pomo-btn" onClick={skip}>skip</button>
      </div>

      <div className="section-header"><span>LENGTHS</span></div>
      <div className="pomo-settings">
        {[
          ["work", "focus", "m"],
          ["short", "short break", "m"],
          ["long", "long break", "m"],
          ["rounds", "rounds", ""],
        ].map(([key, label, unit]) => (
          <div className={`pomo-set ${editing === key ? "open" : ""}`} key={key}>
            <button className="pomo-set-face" onClick={() => { setEditing(editing === key ? null : key); sound.click(); }}>
              <span className="pomo-set-label">{label}</span>
              <span className="pomo-set-value">{settings[key]}{unit}</span>
            </button>
            {editing === key && (
              <div className="pomo-stepper">
                <button onClick={() => bump(key, -1)} aria-label={`decrease ${label}`}>−</button>
                <button onClick={() => bump(key, -5)} disabled={key === "rounds"}>−5</button>
                <button onClick={() => bump(key, +5)} disabled={key === "rounds"}>+5</button>
                <button onClick={() => bump(key, +1)} aria-label={`increase ${label}`}>+</button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* no hard line breaks: a <pre> with baked-in newlines re-wraps on a
          narrow screen and the text comes out ragged */}
      <div className="pomo-note">
        <div>finishing a focus block pays {pomodoroCoins(settings.work)} coins.</div>
        <div>it also rings as a notification, so it works with the screen off — up to a minute late, because the worker ticks once a minute.</div>
      </div>
    </div>
  );
}

export { POMO_PHASES, PomodoroTool, loadPomodoro };
