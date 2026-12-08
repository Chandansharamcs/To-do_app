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
` + body + "\nexport { scheduleAll, resyncRoutines, clearRoutineAlarms, clearTray, sweepAlarms, routineNotification, foldByTime, timeAlarmId };\n";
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
// v90: an alarm is keyed by its TIME now, not by the row's id -- one minute
// can only begin once, so the alarm that belongs to 21:30 is found by 21:30.
const one = [...h.pending.values()].find(n => n.schedule && n.schedule.on.hour === 21 && n.schedule.on.minute === 30);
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
// ------------------------------------------------------------------ v90 ----
// His shade, reproduced: two routines starting in the same minute, and an
// alarm nobody can account for.
h.pending.clear(); h.delivered.clear();
h.pending.set(7303, { id: 7303, title: "the night check" });
h.pending.set(4110, { id: 4110, title: "Rice / creative projects" });  // phantom
const his = [
  { id: 101, label: "Free period", time: "18:13", duration: 30 },
  { id: 102, label: "Free period", time: "18:13", duration: 30 },   // same minute
  { id: 103, label: "Tv time", time: "19:00", duration: 60 },
  { id: 104, label: "Study", time: "20:00", duration: 45 },
];
const out2 = await m.resyncRoutines(his);
const cards = [...h.pending.values()].filter((n) => n.id !== 7303);
const perTime = new Map();
for (const c of cards) {
  const k = `${c.schedule.on.hour}:${c.schedule.on.minute}`;
  perTime.set(k, (perTime.get(k) || 0) + 1);
}
console.log("v90 →", JSON.stringify({ ok: out2.ok, pending: cards.length }), "per time:", JSON.stringify([...perTime]));

// a cold sweep: everything waiting that is not the night check or the test ping
const swept = await m.sweepAlarms();
const afterSweep = [...h.pending.keys()];
console.log("swept:", JSON.stringify(swept), "left:", JSON.stringify(afterSweep));

const checks90 = [
  ["one card per start minute", [...perTime.values()].every((n) => n === 1)],
  ["two routines at 18:13 became one card", perTime.get("18:13") === 1],
  // v91: two rows with the SAME NAME at the same minute are one duplicated
  // line, not two routines -- so the card carries the name, plain, once.
  ["a duplicated row does not repeat itself on the card", (cards.find((c) => c.schedule.on.hour === 18) || {}).title === "Free period"],
  ["the phantom is not scheduled", !cards.some((c) => /ric/i.test(c.title))],
  ["four rows made three alarms", cards.length === 3],
  ["the sweep kills stale alarms", swept.cleared >= 1 && !h.pending.has(4110)],
  ["the sweep spares the night check", afterSweep.includes(7303)],
  ["no alarm id can collide with the night check", m.timeAlarmId("03:00") !== 7303 && m.timeAlarmId("09:00") !== 9091],
  ["the same time always gets the same id", m.timeAlarmId("18:13") === m.timeAlarmId("18:13")],
  ["different times get different ids", m.timeAlarmId("18:13") !== m.timeAlarmId("18:14")],
];

// two DIFFERENT routines that happen to start together still name both
h.pending.clear();
await m.resyncRoutines([
  { id: 201, label: "Study", time: "20:40", duration: 30 },
  { id: 202, label: "Eat", time: "20:40", duration: 30 },
]);
const shared = [...h.pending.values()].find((n) => n.schedule && n.schedule.on.hour === 20);
const checksMulti = [
  ["two different routines at one minute name both", shared && shared.title === "Study · Eat"],
  ["and they are one alarm, not two", [...h.pending.values()].filter((n) => n.schedule && n.schedule.on.hour === 20).length === 1],
];

let bad = 0;
for (const [name, ok] of [...checks, ...checks90, ...checksMulti]) { if (!ok) bad++; console.log(ok ? "  PASS" : "  FAIL", name); }
process.exitCode = bad ? 1 : 0;
console.log("--- detail ---");
for (const n of h.pending.values()) console.log(JSON.stringify({id:n.id,title:n.title,body:n.body,smallIcon:n.smallIcon}));
