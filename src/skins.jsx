import React, { useEffect, useMemo, useRef, useState } from "react";
import { useShop } from "./shopState.jsx";
import { resolveSkins } from "./lib/skins.mjs";
import { APP_VERSION } from "./questModel.jsx";

const reduced = () => typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Writes the equipped (and owned) skins onto <html data-card/nav/head/scene/boot>.
 *  A "try it" preview (tasksh-skin-preview) overrides one slot for 10 seconds. */
function useSkinApply() {
  const [shop] = useShop();
  const [preview, setPreview] = useState(null);
  const timer = useRef(0);
  useEffect(() => {
    const on = (e) => {
      const d = e.detail;
      clearTimeout(timer.current);
      if (!d) { setPreview(null); return; }
      setPreview(d);
      timer.current = setTimeout(() => setPreview(null), 10000);
    };
    window.addEventListener("tasksh-skin-preview", on);
    return () => { window.removeEventListener("tasksh-skin-preview", on); clearTimeout(timer.current); };
  }, []);
  const skins = useMemo(() => {
    const r = resolveSkins(shop);
    return preview ? { ...r, ...preview } : r;
  }, [shop, preview]);
  useEffect(() => {
    const el = document.documentElement;
    for (const k of Object.keys(skins)) el.setAttribute("data-" + k, skins[k]);
  }, [skins]);
  return skins;
}

// ---- scenes: deterministic little SVG/CSS worlds ---------------------------
// seeded so the same scene looks the same on every render and in tests
const rnd = (i, salt) => { const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };
const range = (n) => Array.from({ length: n }, (_, i) => i);

function Rain() {
  return (
    <svg className="sc sc-rain" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {range(34).map((i) => (
        <line key={i} x1={rnd(i, 1) * 100} y1="-8" x2={rnd(i, 1) * 100 - 2} y2="2" className="sc-drop"
          style={{ animationDuration: `${0.9 + rnd(i, 2) * 0.9}s`, animationDelay: `${-rnd(i, 3) * 2}s` }} />
      ))}
    </svg>
  );
}
function Fireflies() {
  return (
    <div className="sc sc-fireflies" aria-hidden="true">
      {range(16).map((i) => (
        <i key={i} style={{ left: `${rnd(i, 1) * 100}%`, top: `${40 + rnd(i, 2) * 60}%`, animationDuration: `${9 + rnd(i, 3) * 9}s`, animationDelay: `${-rnd(i, 4) * 12}s`, "--dx": `${(rnd(i, 5) - 0.5) * 80}px` }} />
      ))}
    </div>
  );
}
function Embers() {
  return (
    <div className="sc sc-embers" aria-hidden="true">
      <div className="sc-hearth" />
      {range(22).map((i) => (
        <i key={i} style={{ left: `${rnd(i, 1) * 100}%`, animationDuration: `${5 + rnd(i, 2) * 6}s`, animationDelay: `${-rnd(i, 3) * 9}s`, "--dx": `${(rnd(i, 4) - 0.5) * 60}px`, width: `${2 + rnd(i, 5) * 3}px`, height: `${2 + rnd(i, 5) * 3}px` }} />
      ))}
    </div>
  );
}
function Stars() {
  return (
    <svg className="sc sc-stars" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {range(46).map((i) => (
        <circle key={i} cx={rnd(i, 1) * 100} cy={rnd(i, 2) * 100} r={0.12 + rnd(i, 3) * 0.28} className="sc-star"
          style={{ animationDuration: `${2 + rnd(i, 4) * 4}s`, animationDelay: `${-rnd(i, 5) * 5}s` }} />
      ))}
      <line className="sc-shoot" x1="80" y1="5" x2="68" y2="14" />
    </svg>
  );
}
function Petals() {
  return (
    <div className="sc sc-petals" aria-hidden="true">
      {range(14).map((i) => (
        <svg key={i} viewBox="0 0 10 10" style={{ left: `${rnd(i, 1) * 100}%`, width: `${10 + rnd(i, 2) * 10}px`, animationDuration: `${9 + rnd(i, 3) * 8}s`, animationDelay: `${-rnd(i, 4) * 14}s`, "--dx": `${40 + rnd(i, 5) * 80}px` }}>
          <path d="M5 0 C9 2 10 7 5 10 C0 7 1 2 5 0 Z" />
        </svg>
      ))}
    </div>
  );
}
const GLYPHS = "01ｱｲｳｴｵｶｷｸ{}<>/=+*#$";
function Matrix() {
  return (
    <div className="sc sc-matrix" aria-hidden="true">
      {range(14).map((i) => (
        <span key={i} style={{ left: `${(i / 14) * 100 + rnd(i, 1) * 3}%`, animationDuration: `${7 + rnd(i, 2) * 8}s`, animationDelay: `${-rnd(i, 3) * 10}s` }}>
          {range(18).map((j) => GLYPHS[Math.floor(rnd(i * 31 + j, 4) * GLYPHS.length)]).join("\n")}
        </span>
      ))}
    </div>
  );
}
function Aurora() {
  return (
    <div className="sc sc-aurora" aria-hidden="true"><i /><i /><i /></div>
  );
}
const SCENES = { rain: Rain, fireflies: Fireflies, embers: Embers, stars: Stars, petals: Petals, matrix: Matrix, aurora: Aurora };

/** Rendered once inside the app. Static (no motion) when the system asks for less. */
function SceneLayer({ scene }) {
  const C = SCENES[scene];
  if (!C) return null;
  return <div className={`scene-layer ${reduced() ? "still" : ""}`} aria-hidden="true"><C /></div>;
}

// ---- boot screens: a few typed lines, once per session, tap to skip --------
const BOOTS = {
  quick: { speed: 22, hold: 350, lines: ["tasks.sh ready ▌"] },
  bios: { speed: 10, hold: 500, lines: [`TASKS.SH BIOS v${APP_VERSION}`, "cpu ........ ok", "memory ..... ok", "streaks .... loaded", "reminders .. armed", "booting ▌"] },
  cozy: { speed: 16, hold: 600, lines: ["☕ putting the kettle on...", "🌱 watering the plants...", "🕯  lighting a candle...", "ready. take your time ▌"] },
  login: { speed: 14, hold: 500, lines: ["login: you", "last login: today, a little earlier", "welcome back ▌"] },
};
const BOOT_FLAG = "tasksh.boot.shown";

function BootSplash({ boot }) {
  const spec = BOOTS[boot];
  const [done, setDone] = useState(() => {
    try { return !spec || reduced() || sessionStorage.getItem(BOOT_FLAG) === "1"; } catch { return !spec || reduced(); }
  });
  const [text, setText] = useState("");
  useEffect(() => {
    if (done || !spec) return undefined;
    try { sessionStorage.setItem(BOOT_FLAG, "1"); } catch { /* private mode: it just plays again next launch */ }
    const full = spec.lines.join("\n");
    let i = 0;
    const id = setInterval(() => {
      i++; setText(full.slice(0, i));
      if (i >= full.length) { clearInterval(id); setTimeout(() => setDone(true), spec.hold); }
    }, spec.speed);
    const key = () => setDone(true);
    window.addEventListener("keydown", key);
    return () => { clearInterval(id); window.removeEventListener("keydown", key); };
  }, [done, spec]);
  if (done || !spec) return null;
  return (
    <div className="boot-splash" role="presentation" onClick={() => setDone(true)}>
      <pre className="boot-text">{text}</pre>
      <span className="boot-skip">tap to skip</span>
    </div>
  );
}

export { useSkinApply, SceneLayer, BootSplash, BOOTS };
