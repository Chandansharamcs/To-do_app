import React, { useState, useMemo, useRef, useEffect } from "react";
import { sound } from "./sound.jsx";
import { UPDATE_LOG, cmpVersion, readUpdateSeen, useRunningVersion } from "./chrome.jsx";
import { APP_VERSION } from "./questModel.jsx";
import { fmtAgo } from "./cloud.jsx";
import { lastErrors, lastStage } from "./shell.jsx";


// ============================================================
// APP UPDATE (v38)
// ============================================================
// The old registration was one line -- register("sw.js") and nothing more.
// A new worker would install and activate (sw.js calls skipWaiting), but the
// PAGE went on running the bundle.js already in memory, so the app looked
// unchanged until something forced a full navigation. An installed PWA
// resumed from the launcher often isn't one. The workaround people reach for
// is "clear site data", which also deletes localStorage: every task, habit
// and XP point, thrown away to fix a cache. Hence this.

function isTyping(doc) {
  const el = doc && doc.activeElement;
  if (!el) return false;
  const tag = String(el.tagName || "").toLowerCase();
  return tag === "input" || tag === "textarea" || el.isContentEditable === true;
}

/** Hidden and idle -> swap immediately, so the next look at the app is the
 *  new build. Otherwise ask: reloading under someone's fingers throws away
 *  whatever they were half-way through typing.
 *
 *  `hadController` is the one that isn't obvious. controllerchange also
 *  fires the FIRST time a worker claims an uncontrolled page -- i.e. on a
 *  brand-new install, where nothing has updated at all. Without this guard
 *  every first launch opens with "new build ready", which is both a lie and
 *  a reload loop waiting to happen. Caught in a screenshot, not a test. */
function decideUpdateAction(hidden, typing, hadController) {
  if (!hadController) return "ignore";
  return hidden && !typing ? "reload" : "prompt";
}

/** Drops the service worker and every cache, then reloads. localStorage is
 *  deliberately untouched -- this is the "clear site data" people reach for,
 *  minus the part that destroys the data. */
async function purgeAppCode() {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
  } catch { /* no SW support, or already gone */ }
  try {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
  } catch { /* no cache API */ }
  window.location.reload();
}

const UPDATE_POLL_MS = 30 * 60 * 1000;

function useAppUpdate() {
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const reloading = useRef(false);

  const mark = (v) => { pendingRef.current = v; setPending(v); };

  const apply = () => {
    if (reloading.current) return;
    reloading.current = true;
    window.location.reload();
  };

  const check = async () => {
    try {
      // index.html stashes the registration: getRegistration() races the
      // load-event listener on a cold start and returns undefined, which
      // makes the check a silent no-op exactly when it matters most.
      const reg = window.__swReg || await navigator.serviceWorker.getRegistration();
      if (reg) await reg.update();
      return true;
    } catch {
      return false;
    }
  };

  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;

    // Was this page under a worker's control BEFORE the change that just
    // fired? Not "at mount" -- a first visit loads uncontrolled, and reading
    // this once would then ignore every real update for the rest of that
    // session. It has to move with each event.
    let wasControlled = !!sw.controller;

    // A new worker took over. With skipWaiting in sw.js this fires as soon as
    // the new code is installed, while this page is still running the old.
    const onController = () => {
      const action = decideUpdateAction(document.hidden, isTyping(document), wasControlled);
      wasControlled = !!sw.controller;
      if (action === "ignore") return;
      if (action === "reload") apply();
      else mark(true);
    };

    const onVis = () => {
      if (document.hidden) {
        // Deferred from earlier: the moment the app is out of sight and
        // nothing is being typed, take the update.
        if (pendingRef.current && !isTyping(document)) apply();
      } else {
        check();
      }
    };

    sw.addEventListener("controllerchange", onController);
    document.addEventListener("visibilitychange", onVis);
    check();
    const poll = setInterval(check, UPDATE_POLL_MS);

    return () => {
      sw.removeEventListener("controllerchange", onController);
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(poll);
    };
  }, []);

  return { pending, apply, check };
}

/** v86: what shipped, when, and when this phone first ran it.
 *
 *  Three columns of truth on purpose. The version is what is running now
 *  (read from the live cache, not a constant), the date is when it shipped,
 *  and the "first ran" line is when THIS device saw it -- which is the only
 *  fact that answers "did my update go through".
 */
function UpdateLogRow() {
  const version = useRunningVersion();          // e.g. "v85", from the live cache
  const seen = useMemo(() => readUpdateSeen(), []);
  const [open, setOpen] = useState(null);

  // the running build's full version, so the top row can say "you are here"
  const runningFull = APP_VERSION;

  return (
    <>
      <div className="section-header"><span>UPDATE-LOG</span></div>
      <div className="note-card update-card upd-card">
        <div className="note-head">
          <span className="note-prompt">~/whats-new</span>
          <span className="note-when">{runningFull}</span>
        </div>
        <pre className="note-body">
          every version this app has shipped, newest first. the phone writes the
          time it first ran one, so a build that is listed but has no time has
          not reached you yet.
        </pre>

        <div className="upd-list">
          {UPDATE_LOG.map((u) => {
            const isYours = u.version === runningFull;
            const at = seen[u.version];
            const isOpen = open === u.version;
            return (
              <div className={`upd-row ${isYours ? "is-now" : ""}`} key={u.version}>
                <button
                  className="upd-head"
                  onClick={() => { sound.click(); setOpen(isOpen ? null : u.version); }}
                  aria-expanded={isOpen}
                >
                  <span className="upd-dot" aria-hidden="true" />
                  <span className="upd-ver">{u.version}</span>
                  <span className="upd-title">{u.title}</span>
                  <span className="upd-date">{u.date.slice(5)}</span>
                </button>

                <div className="upd-meta">
                  {isYours ? (
                    <span className="upd-tag you">you are here</span>
                  ) : at ? (
                    <span className="upd-tag had">first ran {fmtAgo(at, Date.now())}</span>
                  ) : cmpVersion(u.version, runningFull) < 0 ? (
                    // older than what is running: it ran, but before this log
                    // existed to write the time down
                    <span className="upd-tag had">ran before logging</span>
                  ) : (
                    <span className="upd-tag not">not on this phone yet</span>
                  )}
                  {u.version === UPDATE_LOG[0].version && !at && (
                    <span className="upd-tag new">newest</span>
                  )}
                </div>

                {isOpen && (
                  <ul className="upd-items">
                    {u.items.map((it, i) => <li key={i}>{it}</li>)}
                  </ul>
                )}
              </div>
            );
          })}
        </div>

        <div className="note-actions">
          <span className="upd-cache">build in use: {version || "unknown"}</span>
        </div>
      </div>
    </>
  );
}

function AppUpdateRow() {
  const version = useRunningVersion();
  const [state, setState] = useState("idle");
  const [armed, setArmed] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const check = async () => {
    setState("checking");
    sound.click();
    try {
      const reg = window.__swReg || await navigator.serviceWorker.getRegistration();
      if (reg) await reg.update();
      // No callback tells you "already current", so this reports what it can:
      // the check ran. If a new worker was found, the update bar appears.
      setState("checked");
    } catch {
      setState("failed");
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { setState("idle"); timer.current = null; }, 4000);
  };

  return (
    <>
      <div className="section-header"><span>APP-UPDATE</span></div>
      <div className="note-card update-card">
        <div className="note-head">
          <span className="note-prompt">~/build</span>
          <span className="note-when">{version || "unknown"}</span>
        </div>
        <pre className="note-body">
          {state === "checking" ? "checking for a new build…"
            : state === "checked" ? "checked — a new build reloads on its own"
            : state === "failed" ? "couldn't reach the server"
            : "reload app code drops the cache and re-downloads. your tasks, habits and XP are not touched."}
        </pre>
        <div className="note-actions">
          <button className="note-btn" onClick={check}>check now</button>
          {armed ? (
            <>
              <button className="note-btn danger" onClick={() => { sound.click(); purgeAppCode(); }}>
                confirm reload
              </button>
              <button className="note-btn" onClick={() => { setArmed(false); sound.click(); }}>cancel</button>
            </>
          ) : (
            <button className="note-btn save" onClick={() => { setArmed(true); sound.click(); }}>
              reload app code
            </button>
          )}
        </div>
      </div>
    </>
  );
}

/** What the recorder caught, if anything.
 *
 *  v69: shown only when there is something to show, so it costs nothing on a
 *  healthy phone. If the screen ever goes black again, this row is the report
 *  -- the message, where it was thrown from, and the last roll stage reached.
 */
function LastCrashRow() {
  const [list, setList] = useState(() => lastErrors.read());
  const [stage, setStage] = useState(() => lastStage());
  const [copied, setCopied] = useState(false);

  // Quiet unless something actually went wrong: an idle stage with no
  // recorded error is a healthy phone.
  if (!list.length && (!stage || stage.name === "idle")) return null;
  const top = list[0];
  const when = top && top.at ? new Date(top.at) : null;
  const text = [
    top ? `${top.message}  [${top.where || "unknown"}]` : "no error recorded",
    stage ? `last stage: ${stage.name}` : "last stage: unknown",
    when ? `at: ${when.toISOString()}` : "",
  ].filter(Boolean).join("\n");

  return (
    <>
      <div className="section-header"><span>LAST-CRASH</span></div>
      <div className="note-card update-card">
        <div className="note-head">
          <span className="note-prompt">~/crash</span>
          <span className="note-when">{stage ? stage.name : "no stage"}</span>
        </div>
        <pre className="note-body">{text}</pre>
        <div className="note-actions">
          <button
            className="note-btn"
            onClick={() => {
              sound.click();
              try { navigator.clipboard.writeText(text); setCopied(true); } catch { /* denied */ }
            }}
          >{copied ? "copied" : "copy"}</button>
          <button
            className="note-btn danger"
            onClick={() => { sound.click(); lastErrors.clear(); setList([]); setStage(null); setCopied(false); }}
          >clear</button>
        </div>
      </div>
    </>
  );
}

export { AppUpdateRow, LastCrashRow, UpdateLogRow, useAppUpdate };
