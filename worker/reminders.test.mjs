// worker/reminders.test.mjs
//
// The reminders endpoint and the worker copy of the due rules (v92).

import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const SRC = readFileSync(join(here, "src", "index.js"), "utf8");

function slice(name) {
  const fn = SRC.match(new RegExp("^(?:async )?function " + name + "\\(", "m"));
  const cn = SRC.match(new RegExp("^const " + name + "\\s*=", "m"));
  const m = fn || cn;
  if (!m) throw new Error("not found in worker: " + name);

  let i;
  if (fn) {
    i = SRC.indexOf("(", m.index);
    let d = 0;
    for (; i < SRC.length; i++) {
      if (SRC[i] === "(") d++;
      else if (SRC[i] === ")") { d--; if (d === 0) { i++; break; } }
    }
  } else {
    i = SRC.indexOf("=", m.index) + 1;
  }

  let dep = 0, seen = false, st = null, line = false, blk = false;
  for (; i < SRC.length; i++) {
    const c = SRC[i], p = SRC[i - 1];
    if (line) { if (c === "\n") line = false; continue; }
    if (blk) { if (c === "/" && p === "*") blk = false; continue; }
    if (st) { if (c === st && p !== "\\") st = null; continue; }
    if (c === "/" && SRC[i + 1] === "/") { line = true; continue; }
    if (c === "/" && SRC[i + 1] === "*") { blk = true; continue; }
    if (c === '"' || c === "'" || c === "`") { st = c; continue; }
    if (c === "{" || c === "[") { dep++; seen = true; continue; }
    if (c === "}" || c === "]") { dep--; if (seen && dep === 0) return SRC.slice(m.index, SRC.indexOf("\n", i)); continue; }
    if (c === ";" && dep === 0 && cn) return SRC.slice(m.index, i + 1);
  }
  throw new Error("unterminated slice: " + name);
}


import { istToMs } from "../src/lib/ist.mjs";
import * as R from "../src/lib/reminders.mjs";

const NAMES = ["CORS_HEADERS", "json", "REMINDERS_MAX", "REMINDERS_MAX_BYTES", "istDateParts", "reminderOccursNow", "dueReminders", "handleReminders"];
const W = new Function([...NAMES.map(slice), `return {${NAMES.join(",")}};`].join("\n\n"))();

function fakeKV() {
  const m = new Map();
  return { get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); }, _map: m };
}
const post = (body) => ({ json: async () => body });

let pass = 0;
const tests = [];
const T = (n, f) => tests.push([n, f]);

// ---- parity with the app's engine -------------------------------------------
// Every (reminder, minute) pair over two weeks: the worker says "due" exactly
// when the app's dueNow says "due" for a fresh, un-fired reminder.
T("the worker's due rule agrees with the app's, minute by minute", () => {
  const defs = [
    { mode: "days", days: [1, 3, 5], time: "07:30" }, { mode: "days", days: [0, 1, 2, 3, 4, 5, 6], time: "23:59" },
    { mode: "days", days: [6], time: "00:00" }, { mode: "once", date: "2026-12-14", time: "18:05" },
    { mode: "monthly", dom: 31, time: "09:00" }, { mode: "monthly", dom: 1, time: "00:01" },
  ];
  const start = istToMs("2026-12-10", "00:00");
  let checked = 0, fired = 0;
  for (const def of defs) {
    const app = R.makeReminder({ title: "x", ...def }, 1, 0);
    const wk = { id: 1, t: "x", n: "", ...{ time: def.time, mode: def.mode, days: def.days || [], date: def.date || "", dom: def.dom || 0, s: 0 } };
    for (let min = 0; min < 14 * 24 * 60; min++) {
      const ms = start + min * 60000;
      // the app fires on the exact occurrence; the worker's cron lands in the same minute
      const appDue = (() => { const d = R.dueNow(app, ms + 5000); return !!(d && d.ms === ms); })();
      const workerDue = W.dueReminders([wk], ms + 5000).length > 0;
      assert.equal(workerDue, appDue, `${JSON.stringify(def)} @ ${new Date(ms).toISOString()}`);
      checked++; if (workerDue) fired++;
    }
  }
  assert.ok(fired === 23 && checked > 80000, `${fired}/${checked}`);
});

T("a snoozed reminder rings once, in its own window", () => {
  const at = istToMs("2026-12-11", "12:00");
  const wk = { id: 9, t: "x", time: "07:30", mode: "days", days: [], date: "", dom: 0, s: at };
  assert.equal(W.dueReminders([wk], at + 30000).length, 1);
  assert.equal(W.dueReminders([wk], at - 1000).length, 0);
  assert.equal(W.dueReminders([wk], at + 4 * 60000).length, 0);
  assert.match(W.dueReminders([wk], at + 30000)[0].key, /^s\d+$/);
});

T("dedupe keys differ per minute and per day", () => {
  const wk = { id: 1, t: "x", time: "07:30", mode: "days", days: [0, 1, 2, 3, 4, 5, 6], date: "", dom: 0, s: 0 };
  const a = W.dueReminders([wk], istToMs("2026-12-11", "07:30") + 1000)[0].key;
  const b = W.dueReminders([wk], istToMs("2026-12-12", "07:30") + 1000)[0].key;
  assert.notEqual(a, b);
});

// ---- endpoint -------------------------------------------------------------
T("stores a cleaned list and drops malformed entries", async () => {
  const env = { TASKSH_KV: fakeKV() };
  const res = await W.handleReminders(post({ deviceId: "d1", reminders: [
    { id: 1, t: "ok", time: "07:30", mode: "days", days: [1, 9, "x"] },
    { id: 2, t: "bad time", time: "7:3", mode: "days", days: [1] },
    { id: 3, t: "bad mode", time: "07:30", mode: "weekly" },
  ] }), env);
  const out = await res.json();
  assert.equal(out.stored, 1);
  const saved = JSON.parse(env.TASKSH_KV._map.get("reminders:d1"));
  assert.deepEqual(saved[0].days, [1]);
});

T("an empty list clears the key; a missing device or list is a 400", async () => {
  const env = { TASKSH_KV: fakeKV() };
  await W.handleReminders(post({ deviceId: "d1", reminders: [{ id: 1, t: "a", time: "07:30", mode: "days", days: [1] }] }), env);
  await W.handleReminders(post({ deviceId: "d1", reminders: [] }), env);
  assert.equal(env.TASKSH_KV._map.has("reminders:d1"), false);
  assert.equal((await W.handleReminders(post({ reminders: [] }), env)).status, 400);
  assert.equal((await W.handleReminders(post({ deviceId: "d" }), env)).status, 400);
});

T("oversized lists are refused", async () => {
  const env = { TASKSH_KV: fakeKV() };
  const many = Array.from({ length: W.REMINDERS_MAX + 1 }, (_, i) => ({ id: i, t: "a", time: "07:30", mode: "days", days: [1] }));
  assert.equal((await W.handleReminders(post({ deviceId: "d", reminders: many }), env)).status, 413);
});

for (const [n, f] of tests) {
  try { await f(); pass++; console.log("  ✓", n); } catch (e) { console.log("  ✗", n, "\n     ", e.message); process.exitCode = 1; }
}
console.log(`  reminders.test.mjs (worker) — ${pass} passed`);
