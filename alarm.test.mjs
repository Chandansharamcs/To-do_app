import assert from "node:assert/strict";
import { cleanAlarmCfg, ALARM_DEFAULTS, ringCycle, RING_CYCLE_S, routinesDueNow } from "./src/lib/alarm.mjs";
import { istToMs } from "./src/lib/ist.mjs";
let n = 0; const t = (name, fn) => { fn(); n++; console.log("  ✓", name); };

t("config: defaults on, junk ignored, ranges clamped", () => {
  assert.deepEqual(cleanAlarmCfg(null), ALARM_DEFAULTS);
  const c = cleanAlarmCfg({ takeover: "yes", level: 500, maxMinutes: 7, loop: false });
  assert.equal(c.takeover, true); assert.equal(c.level, 100); assert.equal(c.maxMinutes, 10); assert.equal(c.loop, false);
  assert.equal(cleanAlarmCfg({ level: 1 }).level, 10);
});
t("ring cycle: fits its period, never clips, climbs then holds", () => {
  for (const lv of [10, 70, 100]) for (let r = 0; r < 30; r++) {
    const c = ringCycle(r, lv);
    assert.ok(c.length >= 4);
    for (const s of c) { assert.ok(s.start + s.dur <= RING_CYCLE_S, "note overruns the cycle"); assert.ok(s.gain > 0 && s.gain <= 0.18); }
  }
  assert.ok(ringCycle(5, 70)[0].gain > ringCycle(0, 70)[0].gain);
  assert.equal(ringCycle(20, 70)[0].gain, ringCycle(40, 70)[0].gain);
  assert.ok(ringCycle(0, 100)[0].gain > ringCycle(0, 10)[0].gain);
});
const day = "2026-12-16";
const R = (o) => ({ id: "r1", label: "stretch", time: "18:30", duration: 15, history: [], ...o });
t("routine due: only in the two minutes after its start", () => {
  const at = istToMs(day, "18:30");
  assert.equal(routinesDueNow([R()], at - 1000).length, 0);
  assert.equal(routinesDueNow([R()], at + 1000).length, 1);
  assert.equal(routinesDueNow([R()], at + 119000).length, 1);
  assert.equal(routinesDueNow([R()], at + 121000).length, 0);
});
t("routine due: not when done today, not twice, bad data ignored", () => {
  const at = istToMs(day, "18:30") + 5000;
  assert.equal(routinesDueNow([R({ history: [day] })], at).length, 0);
  const [d] = routinesDueNow([R()], at);
  assert.equal(routinesDueNow([R()], at, { [d.key]: 1 }).length, 0);
  assert.deepEqual(routinesDueNow([null, { id: 1 }, R({ time: "soon" }), R({ id: "" })], at), []);
  assert.deepEqual(routinesDueNow(undefined, at), []);
});
console.log(`\n  alarm.test.mjs — ${n} passed`);
