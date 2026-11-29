// notif.test.mjs — v87
//
// Runs the REAL bridge against a fake notification plugin and checks what the
// phone is left holding afterwards. Source-text tests cannot catch "cancel was
// called but the shade was never emptied"; this can, because it inspects the
// state the fake plugin ends up in.
import fs from "fs";
import { execSync } from "child_process";

const SRC = fs.readFileSync(new URL("./native/bridge.src.mjs", import.meta.url), "utf8");
// strip the imports the real module has and the stubs it needs
let body = SRC.replace(/^import .*$/gm, "")
  .replace(/^const (\w+) = registerPlugin\(.+\);$/gm, "const $1 = {};");
body = `const Capacitor = { getPlatform: () => "android", isNativePlatform: () => true };
const App = { addListener() {}, removeAllListeners() {} };
const Filesystem = {}; const Directory = {}; const Encoding = {};
const LocalNotifications = globalThis.__LN;
` + body + "\nexport { scheduleAll, resyncRoutines, clearRoutineAlarms, clearTray, routineNotification };\n";
const TMP = new URL("./.bridge-under-test.mjs", import.meta.url);
fs.writeFileSync(TMP, body);

const h = (() => {
  const pending = new Map(), delivered = new Map();
  const LN = {
    async checkPermissions() { return { display: "granted" }; },
    async requestPermissions() { return { display: "granted" }; },
    async cancel({ notifications }) { for (const n of notifications) pending.delete(n.id); },
    async schedule({ notifications }) { for (const n of notifications) pending.set(n.id, n); },
    async getPending() { return { notifications: [...pending.values()] }; },
    async getDeliveredNotifications() { return { notifications: [...delivered.values()] }; },
    async removeDeliveredNotifications({ notifications }) { for (const n of notifications) delivered.delete(n.id); },
    async removeAllDeliveredNotifications() { delivered.clear(); },
  };
  globalThis.__LN = LN;
  return { pending, delivered };
})();

globalThis.Capacitor = { getPlatform: () => "android", isNativePlatform: () => true };
globalThis.App = { addListener() {}, removeAllListeners() {} };
globalThis.Filesystem = {}; globalThis.Directory = {}; globalThis.Encoding = {};
globalThis.window = { taskshNative: null };

const m = await import(TMP.href);

// what his phone actually had: two delivered cards from routines he deleted,
// and one stale pending alarm for the same dead routine
h.delivered.set(11, { id: 11, title: "Free period", body: "routine" });
h.delivered.set(12, { id: 12, title: "Rice / creative projects", body: "routine" });
h.pending.set(11, { id: 11, title: "Free period" });
h.pending.set(7303, { id: 7303, title: "the night check" });

const routines = [
  { id: 1, label: "Brush at night", time: "21:30", duration: 10 },
  { id: 2, label: "Deep work", time: "09:00", duration: 120 },
];
const out = await m.resyncRoutines(routines);

console.log("resync →", JSON.stringify({ ok: out.ok, cleared: out.cleared }));
console.log("pending:", [...h.pending.values()].map(n => `${n.id}:${n.title}`).join(" | "));
console.log("shade  :", [...h.delivered.values()].map(n => n.title).join(" | ") || "(empty)");
const one = [...h.pending.values()].find(n => n.id === 1);
console.log("alarm  :", JSON.stringify({ title: one.title, body: one.body, smallIcon: one.smallIcon, on: one.schedule.on }));

const checks = [
  ["dead routine gone from queue", !h.pending.has(11)],
  ["dead routine gone from shade", !h.delivered.has(11) && !h.delivered.has(12)],
  ["night check survived", h.pending.has(7303)],
  ["exactly two live alarms", [...h.pending.keys()].filter(id => id !== 7303).length === 2],
  ["every ROUTINE alarm has the tick", [...h.pending.values()].filter(n => n.id !== 7303).every(n => n.smallIcon === "ic_stat_icon")],
  ["no routine body is the word 'routine'", [...h.pending.values()].filter(n => n.id !== 7303).every(n => n.body && n.body !== "routine")],
  ["body carries the 12-hour clock", one.body.includes("9:30 PM")],
  ["body carries the duration", one.body.includes("10 min")],
];
let bad = 0;
for (const [name, ok] of checks) { if (!ok) bad++; console.log(ok ? "  PASS" : "  FAIL", name); }
process.exitCode = bad ? 1 : 0;
console.log("--- detail ---");
for (const n of h.pending.values()) console.log(JSON.stringify({id:n.id,title:n.title,body:n.body,smallIcon:n.smallIcon}));
