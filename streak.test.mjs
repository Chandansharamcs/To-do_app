// streak.test.mjs -- src/lib/streak.mjs must equal the original streakFreezeInfo
// when no shop freeze is involved, and honour protected days when one is.
import assert from "node:assert/strict";
import { streakInfo } from "./src/lib/streak.mjs";
import { addDays } from "./src/lib/ist.mjs";
let pass = 0;
const t = (n, f) => { try { f(); pass++; console.log("  ✓", n); } catch (e) { console.log("  ✗", n, "\n     ", e.message); process.exitCode = 1; } };

// the ORIGINAL implementation, verbatim apart from taking `today`
function original(history, today) {
  if (!history || history.length === 0) return { streak: 0, freezeUsed: false };
  const set = new Set(history); const at = (o) => addDays(today, o);
  let anchor; if (set.has(at(0))) anchor = 0; else if (set.has(at(-1))) anchor = -1; else return { streak: 0, freezeUsed: false };
  let streak = 0, offset = anchor, since = 0, avail = true, used = false, g = 0;
  while (g++ < 4000) {
    if (set.has(at(offset))) { streak++; since++; if (!avail && since >= 7) { avail = true; since = 0; } offset -= 1; }
    else if (avail) { avail = false; since = 0; used = true; offset -= 1; } else break;
  }
  return { streak, freezeUsed: used };
}
const TODAY = "2026-12-11";
let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

t("identical to the original on 3000 random histories (no protected days)", () => {
  for (let i = 0; i < 3000; i++) {
    const p = rnd(); const h = [];
    for (let d = 0; d < 60; d++) if (rnd() < p) h.push(addDays(TODAY, -d));
    assert.deepEqual(streakInfo(h, TODAY), original(h, TODAY), JSON.stringify(h));
  }
});

const days = (...offs) => offs.map((o) => addDays(TODAY, o));
t("a protected yesterday keeps the streak alive while today is pending", () => {
  const h = days(-2, -3, -4, -5);                      // missed yesterday, nothing today
  assert.equal(streakInfo(h, TODAY).streak, 0);
  assert.equal(streakInfo(h, TODAY, [addDays(TODAY, -1)]).streak, 4);
});
t("a protected day does not count, and leaves the free bridge for a later gap", () => {
  const h = days(0, -2, -4, -5);   // gaps at -1 and -3
  assert.equal(streakInfo(h, TODAY, [addDays(TODAY, -1)]).streak, 4);   // -1 bought, -3 free
  assert.equal(streakInfo(h, TODAY).streak, 2);                         // free bridge covers only one
});
t("protecting a day twice in a row works", () => {
  const h = days(-3, -4);
  assert.equal(streakInfo(h, TODAY, [addDays(TODAY, -1), addDays(TODAY, -2)]).streak, 2);
});
t("an empty history stays empty whatever is protected", () => assert.equal(streakInfo([], TODAY, [TODAY]).streak, 0));
t("protection with nothing before it is not a streak", () => assert.equal(streakInfo(days(-9), TODAY, [addDays(TODAY, -1)]).streak, 0));
console.log(`  streak.test.mjs — ${pass} passed`);
