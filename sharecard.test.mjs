import assert from "node:assert/strict";
import { drawShareCard } from "./src/lib/shareCard.mjs";
const calls = [];
const ctx = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : (...a) => calls.push([k, ...a])), set: (_, k, v) => { calls.push(["set:" + k, v]); return true; } });
const c = { bg: "#000", border: "#333", text: "#fff", muted: "#999", accent: "#0f0", accent2: "#0ff", danger: "#f00" };
const bars = Array.from({ length: 7 }, (_, i) => ({ label: "mo", value: i, hot: i === 6 }));
drawShareCard(ctx, { range: "7 dec - 13 dec", total: 42, delta: -3, bars, activeDays: 5, perfectDays: 2, streak: { label: "run", days: 9 }, focusMin: 125 }, c);
const texts = calls.filter((x) => x[0] === "fillText").map((x) => x[1]);
assert.ok(texts.includes("42")); assert.ok(texts.some((s) => s.includes("▼ 3"))); assert.ok(texts.some((s) => s.includes("2h 5m")));
assert.equal(calls.filter((x) => x[0] === "fillRect").length, 1 + 7);    // background + seven bars
drawShareCard(ctx, { range: "", total: 0, delta: 0, bars: bars.map((b) => ({ ...b, value: 0 })), activeDays: 0, perfectDays: 0 }, c);   // empty week must not throw
console.log("sharecard.test.mjs — 2 passed");
