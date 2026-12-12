import React from "react";


// v71: nav order and one rename.
//
// The order is his: today > tasks > routines > quest > tools > pip > settings.
// The old bar put the vault in the middle, which meant the two most-used tabs
// sat on either side of a screen most people open about once a week.
//
// "vault" is now "settings" everywhere the user reads it. The id stays
// "vault" on purpose: it is in localStorage keys, in the backup payload and in
// a hundred test selectors, and renaming the id would be a migration for a
// word. Only the label changed.
const TAB_DEFS_BASE = [
  ["today", "today"],
  ["tasks", "tasks"],
  ["routines", "routines"],
  ["quest", "quest"],
  ["tools", "tools"],
  ["pet", "pet"],
  ["vault", "settings"],
];

const LAST_ERROR_KEY = "tasksh.lasterror.v1";
const STAGE_KEY = "tasksh.stage.v1";

/** Keeps the last few failures, newest first, in localStorage.
 *
 *  v69: the point is the NEXT black screen. Every write here is cheap and
 *  wrapped, and nothing reads it to make a decision -- it exists so that when
 *  the screen goes dark on his phone, the reload can come back with the stage
 *  it died on and the message it died with, instead of "it happened again".
 */
const lastErrors = {
  read() {
    try {
      const v = JSON.parse(localStorage.getItem(LAST_ERROR_KEY) || "null");
      if (!v) return [];
      return Array.isArray(v) ? v : [v];
    } catch { return []; }
  },
  add(message, where) {
    try {
      const list = lastErrors.read();
      list.unshift({ at: Date.now(), message: String(message || "unknown"), where: String(where || "").slice(0, 300) });
      localStorage.setItem(LAST_ERROR_KEY, JSON.stringify(list.slice(0, 5)));
    } catch { /* storage full or denied: the visible message still matters more */ }
  },
  clear() {
    try { localStorage.removeItem(LAST_ERROR_KEY); localStorage.removeItem(STAGE_KEY); } catch { /* nothing to clear */ }
  },
};

/** Records how far a roll got. */
function markStage(name) {
  try { localStorage.setItem(STAGE_KEY, JSON.stringify({ name, at: Date.now() })); }
  catch { /* see lastErrors.add */ }
}
function lastStage() {
  try { return JSON.parse(localStorage.getItem(STAGE_KEY) || "null"); }
  catch { return null; }
}

// Errors thrown outside a render -- an event handler, a timer, a promise --
// never reach the boundary, and on the phone they are invisible. They are
// recorded here so the next report carries the actual text.
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("error", (e) => {
    lastErrors.add((e && e.error && e.error.message) || (e && e.message) || "window error",
                   "window:error" + (e && e.filename ? " " + String(e.filename).split("/").pop() + ":" + e.lineno : ""));
  }, true);
  window.addEventListener("unhandledrejection", (e) => {
    const r = e && e.reason;
    lastErrors.add((r && r.message) || String(r || "unhandled rejection"), "unhandledrejection");
  });
}

/** Anything a render can throw lands here instead of taking the app with it.
 *
 *  v69: without this, a single throw anywhere in the tree unmounts React and
 *  leaves the page showing the bare background -- which is what "sometimes a
 *  black screen appears" actually was. A crash should be legible and
 *  recoverable, not a black rectangle.
 *
 *  The message is also written to localStorage so it survives the reload and
 *  can be read back out of the vault.
 */
// Crash-screen helpers: they touch only localStorage and the DOM, so they work
// even when the React tree (and the stylesheet with it) is gone.
function downloadAllData() {
  try {
    const store = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("tasksh.") && k !== PREMIGRATE_KEY) store[k] = localStorage.getItem(k); }
    const blob = new Blob([JSON.stringify({ app: "tasks.sh", kind: "crash-copy", exportedAt: new Date().toISOString(), store }, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "tasksh-data-copy.json"; document.body.appendChild(a); a.click(); a.remove();
  } catch {}
}
const hasPremigrate = () => { try { return !!localStorage.getItem(PREMIGRATE_KEY); } catch { return false; } };

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    lastErrors.add(
      (error && error.message) || error,
      "render" + (info && info.componentStack ? " " + String(info.componentStack).trim().split("\n")[0] : "")
    );
    markStage("crash-panel");
  }
  render() {
    if (!this.state.error) return this.props.children;
    const msg = String((this.state.error && this.state.error.message) || this.state.error);
    // Inline, not just classed. The app's whole stylesheet is rendered from
    // inside TodoApp's subtree -- when that crashes, its <style> unmounts with
    // it, and a class-only panel came back as unstyled text jammed against the
    // left edge of a black page (screenshot, v69). The fallback screen has to
    // survive the loss of the stylesheet, so it carries its own styling.
    const S = {
      wrap: {
        maxWidth: 520, margin: "12vh auto", padding: "20px 18px",
        border: "1px solid #F0576B", borderRadius: 12, background: "#14171C",
        textAlign: "left", color: "#E7EAEE",
        fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: 12, lineHeight: 1.5,
      },
      kicker: { fontSize: 9, letterSpacing: "0.3em", textTransform: "uppercase", color: "#F0576B" },
      title: { fontSize: 14, margin: "6px 0 12px", color: "#E7EAEE", fontFamily: "Inter, system-ui, sans-serif" },
      msg: {
        fontSize: 10, lineHeight: 1.5, color: "#F5A623", background: "#0B0D10",
        padding: 10, borderRadius: 8, whiteSpace: "pre-wrap", wordBreak: "break-word",
        margin: "0 0 12px", border: "1px solid #2A2F38",
      },
      hint: { fontSize: 10, color: "#9AA3AE", margin: "0 0 14px" },
      actions: { display: "flex", gap: 8 },
      btn: {
        flex: 1, padding: "10px", borderRadius: 8, cursor: "pointer",
        border: "1px solid #5EEAD4", background: "transparent", color: "#5EEAD4",
        fontFamily: "inherit", fontSize: 11, minHeight: 44,
      },
      btnGhost: {
        flex: 1, padding: "10px", borderRadius: 8, cursor: "pointer",
        border: "1px solid #2A2F38", background: "transparent", color: "#9AA3AE",
        fontFamily: "inherit", fontSize: 11, minHeight: 44,
      },
    };
    return (
      <div className="crash" style={S.wrap}>
        <div className="crash-kicker" style={S.kicker}>something broke</div>
        <div className="crash-title" style={S.title}>the app stopped drawing this screen</div>
        <pre className="crash-msg" style={S.msg}>{msg}</pre>
        <div className="crash-hint" style={S.hint}>
          your data is safe — it is in local storage and in your backups. this
          message is saved so it can be reported.
        </div>
        <div className="crash-actions" style={S.actions}>
          <button className="crash-btn" style={S.btn} onClick={() => { location.reload(); }}>reload</button>
          <button className="crash-btn" style={S.btnGhost} onClick={downloadAllData}>save a copy of my data</button>
          {hasPremigrate() && <button className="crash-btn" style={S.btnGhost} onClick={() => { if (restorePremigrate(localStorage)) location.reload(); }}>undo last upgrade</button>}
          <button
            className="crash-btn ghost"
            style={S.btnGhost}
            onClick={() => {
              try { navigator.clipboard.writeText(msg); } catch { /* denied */ }
            }}
          >copy error</button>
        </div>
      </div>
    );
  }
}

import { PREMIGRATE_KEY, restorePremigrate } from "./lib/schema.mjs";
export { AppErrorBoundary, TAB_DEFS_BASE, lastErrors, lastStage, markStage };
