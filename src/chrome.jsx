import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { getISTParts, timeToMinutes } from "./core.jsx";
import { APP_VERSION } from "./questModel.jsx";
import { nativeShell } from "./quest.jsx";



// ============================================================
// v86: THE UPDATE LOG
//
// He asked for this because he could not tell whether an update had actually
// landed. That is a fair question to ask of an app that updates itself: the
// only evidence was a version number he had to remember.
//
// So this records three things for every version, and they answer three
// different questions:
//
//   version + date  -- "is what I am reading the one that shipped?"
//   summary         -- "what did that update actually change?"
//   seenAt          -- "when did THIS phone first run it?"
//
// The third is the one that settles an argument. A version whose note says
// "first ran here: 2 minutes ago" cannot also be the build that has been
// sitting there for a week, and a version that is listed but has no seenAt
// is an update that has NOT arrived yet.
// ============================================================

const UPDATE_LOG = [
  {
    version: "5.43.0",
    date: "2026-10-20",
    title: "pixel terminal widgets",
    items: [
      "shop: free pixel terminal widget plus amber, violet and monochrome designs",
      "choose routines and quests, IST clock, best streak, seven-day activity or level and XP",
      "the Quest TAGS card has a persistent radar / level-bars switch",
    ],
  },
  {
    version: "5.42.0",
    date: "2026-12-17",
    title: "alarms that take over",
    items: [
      "reminders, routines that start, and messages now cover the whole screen with a moving gradient",
      "the ring is constant until you answer it: done, snooze 5m/10m/1h, or silence",
      "tune it in reminders: volume, vibrate, auto-stop, or switch back to the small card",
      "home-screen widget redesigned: dark gradient, date header, colour by state, and a quest row with its own tick",
    ],
  },
  {
    version: "5.41.0",
    date: "2026-12-12",
    title: "a fresh, cosy look",
    items: [
      "new default look: soft cards, a frosted dock, a shell-prompt header with a live caret (classic is one tap away in shop, look)",
      "shop: 28 new cards, nav bars, headers, animated scenes and boot screens, plus five cosy themes and four cosy sets",
      "scenes: rain, fireflies, fireplace, night sky, petals, code rain and aurora; all stop when your phone asks for less motion",
      "try any look for 10 seconds before you buy it",
    ],
  },
  {
    version: "5.40.0",
    date: "2026-12-12",
    title: "shop, reminders, brief, budgets",
    items: [
      "shop: streak freezes, six theme sets, button styles, and a coin history tab",
      "reminders tool: any time, any days, repeating; rings in the app, by push, and as real Android alarms with snooze and done buttons",
      "today now opens with a brief: overdue and due tasks, streaks at risk, the next reminder",
      "expenses: monthly budgets with on-pace warnings; focus minutes and weekly goals in the weekly review; share card",
      "import tasks from Todoist, Google Tasks or a plain list; new bar, trend and heatmap charts that follow your theme",
    ],
  },
  {
    version: "5.37.0",
    date: "2026-10-20",
    title: "the update that was shadowing every update",
    items: [
      "the in-app update used to download a copy of the app and keep running that copy forever, even after a new APK was installed -- that is fixed, and it is why the last few fixes could not reach the phone",
      "a downloaded copy is now only used if it is newer than the installed app; otherwise it is deleted and the app runs the copy that came with the APK",
      "the version badge now shows which build the app is actually running inside the app too, instead of nothing",
      "notifications: leftover alarms are cleared on every launch, not once per version, so an alarm from an older build cannot keep ringing",
      "notifications: the same routine listed twice on one minute no longer produces two cards",
    ],
  },
  {
    version: "5.36.0",
    date: "2026-10-20",
    title: "the wall, the double and the ghost",
    items: [
      "the level-up panel no longer covers the screen -- it was being handed a bottom edge it should never have had",
      "that panel runs cyan into red now, edge, number and all",
      "two routines starting in the same minute make ONE notification that names both, not two cards",
      "alarms left over from an older list are swept on the first launch of a version, so a routine you deleted stops appearing",
    ],
  },
  {
    version: "5.35.0",
    date: "2026-10-20",
    title: "his icon on the notification",
    items: [
      "the notification icon is the one he drew: a window with three dots and a tick, traced from his file",
      "the shade is emptied once on this upgrade, because a notification keeps the icon it was born with",
    ],
  },
  {
    version: "5.34.0",
    date: "2026-10-20",
    title: "less on the screen, one more thing worth keeping",
    items: [
      "the nav bar is a plain floating dock again -- the glass, the rim and the sheen are gone",
      "cards lost the grey wash they picked up in 5.31.0; the dark terminal reads dark again",
      "the home widget is a white pane that shows four things only: what is running, a progress bar, how long it lasts, and what comes next",
      "the app-limits tool is removed -- the space it took now belongs to memory motivation",
      "memory motivation: leave a message or a quote for your future self, kept with its date, and a full year of days showing which ones you wrote",
    ],
  },
  {
    version: "5.33.0",
    date: "2026-10-20",
    title: "notifications that cannot lie to you",
    items: [
      "routine alarms had no tick icon, so Android drew the colourful launcher icon instead -- that is fixed",
      "a routine notification now says the time and how long it runs, not the word \u201croutine\u201d",
      "cancelling now empties the notification shade too, not just the queue of alarms waiting to fire",
      "the shade is cleared once on upgrade, because a notification keeps the icon of the build that made it",
      "scheduling waits for the phone bridge instead of giving up on the first render, then re-checks on every app open",
    ],
  },
  {
    version: "5.32.0",
    date: "2026-10-20",
    title: "an update log in settings",
    items: [
      "settings lists every version, what it changed, and the time this phone first ran it",
      "a build that is listed but has no time has not reached you yet",
      "versions older than the running one read \u201cran before logging\u201d rather than a false \u201cnot installed\u201d",
    ],
  },
  {
    version: "5.31.0",
    date: "2026-10-20",
    title: "a widget that reads the clock",
    items: [
      "the widget recomputes which routine is current every minute instead of trusting a frozen snapshot",
      "deleting a routine now cancels its notification; so does the off switch",
      "the bell icon is redrawn for the size Android actually shows it at",
      "the nav bar is a floating glass dock",
    ],
  },
  {
    version: "5.30.0",
    date: "2026-10-20",
    title: "the cloud keeps the seven days",
    items: [
      "a restore verifies every key before reloading, so the seven-day dots survive it",
      "storage shows its 5 MB ceiling and the eight largest keys",
      "the widget became one frosted pane with no scrolling list",
    ],
  },
  {
    version: "5.29.0",
    date: "2026-11-24",
    title: "app limits get a real picker",
    items: [
      "app limits open a searchable list of installed apps with their real icons",
      "notifications stopped telling an app user that it only works in a browser",
    ],
  },
  {
    version: "5.28.0",
    date: "2026-11-24",
    title: "app limits move to tools",
    items: ["app limits left the vault for the tools grid, with a back button like every other tool"],
  },
  {
    version: "5.27.0",
    date: "2026-11-24",
    title: "liquid blue glass",
    items: [
      "the widget gained a countdown, a 12-hour clock and a tick that works",
      "app limits started actually closing apps",
    ],
  },
];

const UPDATE_SEEN_KEY = "tasksh.updateseen.v1";

/** v86: compares "5.31.0" to "5.30.0". Needed because "not on this phone"
 *  was a lie for every version that shipped before this log existed -- the
 *  phone simply never wrote a time for them. Anything older than the running
 *  build therefore reads "ran before logging", which is true. */
function cmpVersion(x, y) {
  const a = String(x || "0").split(".").map((n) => parseInt(n, 10) || 0);
  const b = String(y || "0").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

/** Records the first time this device ran each version. Idempotent: the first
 *  answer wins, so "when did I get this" cannot drift on every launch. */
function recordUpdateSeen(version) {
  if (!version) return;
  let map = {};
  try { map = JSON.parse(localStorage.getItem(UPDATE_SEEN_KEY) || "{}") || {}; } catch { map = {}; }
  if (map[version]) return;
  map[version] = Date.now();
  try { localStorage.setItem(UPDATE_SEEN_KEY, JSON.stringify(map)); } catch { /* full */ }
}

function readUpdateSeen() {
  try { return JSON.parse(localStorage.getItem(UPDATE_SEEN_KEY) || "{}") || {}; } catch { return {}; }
}

// Reports which build is ACTUALLY running, read from the live service worker
// cache rather than a constant compiled into this bundle.
//
// A constant would be worse than nothing here: a stale bundle carries its own
// stale constant, so it would confidently display the wrong version at exactly
// the moment you need the truth. Two real diagnoses in this project were spent
// establishing "which build is this phone on" from screenshots. This answers it
// in one glance.
//
// `caches` is unavailable on insecure origins and in some private modes, so
// every path is guarded and the badge simply hides rather than throwing.
function useRunningVersion() {
  const [tag, setTag] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const read = async () => {
      try {
        if (typeof caches === "undefined" || !caches.keys) return;
        const keys = await caches.keys();
        const match = keys
          .filter((k) => /^tasksh-v\d+$/.test(k))
          .sort((a, b) => parseInt(b.slice(8), 10) - parseInt(a.slice(8), 10))[0];
        if (!cancelled && match) setTag(match.replace("tasksh-", ""));
      } catch {
        /* no cache access — badge stays hidden */
      }
      // v91: inside the APK there is no service worker (index.html is served
      // from the shell), so the badge used to be blank there. An empty badge is
      // how a phone ran weeks-old code while the release page said otherwise:
      // nothing on screen disagreed. The app now states the version of the
      // bundle it is actually executing.
      try {
        if (!cancelled && nativeShell()) setTag(`v${APP_VERSION}`);
      } catch { /* no shell */ }
    };

    read();

    // An update installs in the background; re-read when it takes over so the
    // badge doesn't keep claiming the version it booted with.
    const sw = navigator.serviceWorker;
    sw?.addEventListener?.("controllerchange", read);
    return () => {
      cancelled = true;
      sw?.removeEventListener?.("controllerchange", read);
    };
  }, []);

  return tag;
}

/** The wordmark types itself once per session, then holds a blinking block
 *  cursor. Deliberately short (~500ms total) and deliberately once: an
 *  animation you see on every tab change stops being charm and becomes a
 *  wait. Honours prefers-reduced-motion by skipping straight to the end.
 */
function TypedName({ text = "tasks.sh" }) {
  const reduced = typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [n, setN] = useState(reduced ? text.length : 0);

  useEffect(() => {
    if (reduced || n >= text.length) return;
    const t = setTimeout(() => setN((v) => v + 1), 55);
    return () => clearTimeout(t);
  }, [n, reduced, text.length]);

  return (
    <span className="titlebar-name">
      {text.slice(0, n)}
      <span className={`type-caret ${n >= text.length ? "idle" : ""}`} />
    </span>
  );
}

/** v44: the tab bar moved to the bottom and became icons.
 *
 *  Inline SVG rather than a font or an image set: the service worker would
 *  otherwise have one more thing to precache, and an icon that 404s is a
 *  navigation bar with a hole in it. 24px viewBox, 1.8 stroke, currentColor
 *  so themes tint them for free.
 */
const TAB_ICONS = {
  today: "M4 7h16M4 12h16M4 17h10",
  tasks: "M9 6h11M9 12h11M9 18h11M4.5 6l1 1 2-2M4.5 12l1 1 2-2M4.5 18l1 1 2-2",
  routines: "M12 7v5l3 2M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9z",
  vault: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM12 9.5v5M9.5 12h5",
  quest: "M12 3l2.6 5.6 6.1.8-4.5 4.2 1.2 6.1L12 16.8 6.6 19.7l1.2-6.1L3.3 9.4l6.1-.8L12 3z",
  tools: "M14.7 6.3a4 4 0 0 1-5.4 5.4L4 17v3h3l5.3-5.3a4 4 0 0 1 5.4-5.4l-2.6 2.6 1.4 1.4 2.6-2.6a4 4 0 0 1-4.4-4.4z",
  pet: "M12 20s-7-4.4-7-9.2A4 4 0 0 1 12 8a4 4 0 0 1 7 2.8C19 15.6 12 20 12 20z",
};

function TabIcon({ id }) {
  const d = TAB_ICONS[id] || TAB_ICONS.today;
  return (
    <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" focusable="false">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8"
            strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function VersionBadge() {
  const version = useRunningVersion();
  if (!version) return null;
  return (
    <span className="version-badge" title={`running build ${version}`}>
      {version}
    </span>
  );
}

/**
 * One-shot "shake the composer" flag that cleans up after itself.
 *
 * The three composers each open-coded this as
 *   setFlash(true); setTimeout(() => setFlash(false), 420);
 * with no clearTimeout, so unmounting mid-animation (switch tabs right after a
 * failed submit) left a timer holding a setState on a dead component. Rapid
 * repeat submits also stacked overlapping timers, and the earliest one cut the
 * animation short.
 *
 * Returns [flash, trigger]. The pending timer is cleared on re-trigger and on
 * unmount, so the animation always runs its full duration exactly once.
 */
function useFlash(duration = 420) {
  const [flash, setFlash] = useState(false);
  const timer = useRef(null);

  const trigger = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setFlash(true);
    timer.current = setTimeout(() => {
      setFlash(false);
      timer.current = null;
    }, duration);
  }, [duration]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return [flash, trigger];
}

function useISTClock() {
  const [now, setNow] = useState(getISTParts());
  useEffect(() => {
    const t = setInterval(() => setNow(getISTParts()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

// figures out which routine is "current" and which is "next", handling
// midnight wraparound, given a sorted-by-time routine list
function useRoutineStatus(routines, nowMinutes) {
  return useMemo(() => {
    const sorted = [...routines].sort(
      (a, b) => timeToMinutes(a.time) - timeToMinutes(b.time)
    );
    if (sorted.length === 0) return { sorted, currentId: null, nextId: null };

    let currentIdx = sorted.length - 1;
    for (let i = 0; i < sorted.length; i++) {
      if (timeToMinutes(sorted[i].time) <= nowMinutes) currentIdx = i;
      else break;
    }
    const nextIdx = (currentIdx + 1) % sorted.length;
    return {
      sorted,
      currentId: sorted[currentIdx].id,
      nextId: sorted[nextIdx].id,
    };
  }, [routines, nowMinutes]);
}

export { TabIcon, TypedName, UPDATE_LOG, VersionBadge, cmpVersion, readUpdateSeen, recordUpdateSeen, useFlash, useISTClock, useRoutineStatus, useRunningVersion };
