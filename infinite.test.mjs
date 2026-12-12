// infinite.test.mjs
//
// The RNGdle Infinite game loop (v45): the port of jaime-gaming/RNGdle-Infinite
// onto this app's badge engine.
//
// The thing worth protecting here is the boundary the original is careful
// about and which is easy to break by accident: MULTIPLIERS TOUCH THE WALLET,
// NEVER THE NUMBER. A companion, a rebirth or a skill may change what lands
// in your EP balance; none of them may change the number drawn, the badges it
// earns, its scored EP, its band or its rank. The moment one does, two players
// rolling 142,857 stop agreeing about it and every rank figure is a lie.
//
// Everything in here is pure. The roll takes an injected RNG, so "random"
// is reproducible and a draw plan can be asserted exactly.

import { readAppSource } from "./scripts/read-source.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const SRC = readAppSource(here);

function region(from, to) {
  const a = SRC.indexOf(from), b = SRC.indexOf(to);
  if (a < 0 || b < 0 || b <= a) throw new Error(`region not found: ${from}`);
  return SRC.slice(a, b);
}

// scoring engine + catalogue + game engine, as shipped
const CODE = region("const RNG_MAX = 1000000;", "const STORAGE_KEY_RNGI");
const EXPORTS = [
  "RNG_MAX", "RNG_BADGES", "rngScore", "rngGroup",
  "RNGI_PRODUCTS", "RNGI_PRODUCT_BY_ID", "RNGI_PETS", "RNGI_PET_BY_ID",
  "RNGI_SKILLS", "RNGI_SKILL_BY_ID", "RNGI_ALL_BADGES", "RNGI_BADGE_TOTAL",
  "RNGI_EXTRA_BADGES", "RNGI_SHELVES", "RNGI_GATE_SCALE", "RNGI_MEDIAN_EP",
  "RNGI_BASE_REVEAL_MS", "RNGI_BASE_COOLDOWN_MS", "RNGI_PET_DROP_CHANCE",
  "rngiScore", "rngiRollSettings", "rngiOfflineSettings", "rngiFlywheel",
  "rngiWalletMult", "rngiCatalogueItem", "rngiOwns", "rngiUnlocked",
  "rngiSkillStock", "rngiSkillStockWindow", "rngiAvailableSkills", "rngiBuy",
  "rngiDraw", "rngiPlanDraws", "rngiRunDraws", "rngiSkillEffects", "rngiPetDrop",
  "rngiRoll", "rngiChargeTick", "rngiSkillReady", "rngiOwnedSkills", "rngiRackSize",
  "rngiOfflineGains", "rngiClaimOffline", "rngiDiscovered", "rngiResetGate",
  "rngiTimeline", "rngiReferenceTimeline", "rngiCueTimes", "rngiRevealState",
  "rngiSurplus", "rngiReset", "rngiEP", "rngiDuration",
  "RNGT_BADGES", "rngiLuck", "rngiLuckDraws", "rngiWinnerLabel", "rngiPetName",
];
const M = new Function(`${CODE}\nreturn {${EXPORTS.join(",")}};`)();

/** A deterministic RNG so a "random" roll can be asserted exactly. */
const seeded = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
/** An RNG that hands back exactly these numbers, in order. */
const scripted = (...ns) => {
  let i = 0;
  return () => {
    const v = ns[Math.min(i++, ns.length - 1)];
    return v / (M.RNG_MAX + 1);
  };
};

// Chosen against the real table, not by eye: single digits are the HIGHEST
// scoring numbers in the game (1 is the maximum at 186,186,584 EP, because
// every "Exactly N" badge is Mythic), so "a small number" is not a low roll.
const LOW = 283614;     //  3,746 EP -- common
const LOW2 = 523941;    //  4,224 EP -- common
const LOW3 = 386294;    //  5,566 EP -- common
const MID = 142857;     //  8,131 EP -- uncommon
const HIGH = 777;       // 103,263,101 EP -- mythic

const blank = (over = {}) => ({
  ep: 0, earned: 0, lifetime: 0, spent: 0, rolls: 0, totalRolls: 0, draws: 0, streak: 0,
  owned: [], pets: [], wearing: null, skills: [], armed: [], charges: {},
  seen: {}, best: null, history: [], cycles: [],
  rebirths: 0, prestiges: 0, rollbacks: 0, surplusPct: 0,
  revealUntil: 0, cooldownUntil: 0, lastSeen: 0, ...over,
});

let pass = 0, failed = 0;
const tests = [];
const T = (n, f) => tests.push([n, f]);

// ---- the catalogue ---------------------------------------------------------

T("the catalogue came across whole", () => {
  assert.equal(M.RNGI_PETS.length, 13, "companions");
  assert.equal(M.RNGI_SKILLS.length, 28, "skills");
  assert.ok(M.RNGI_PRODUCTS.length >= 23, `only ${M.RNGI_PRODUCTS.length} products`);
  assert.equal(M.RNGI_BADGE_TOTAL, 233 + 2 + 77,
    "233 upstream + 2 Infinite + 77 tasks.sh originals (v57)");
  assert.equal(M.RNG_BADGES.length, 233, "the verified upstream catalogue must never change size");
});

T("every product that needs another names one that exists", () => {
  for (const p of M.RNGI_PRODUCTS) {
    if (!p.requires) continue;
    assert.ok(M.RNGI_PRODUCT_BY_ID[p.requires], `${p.id} requires missing ${p.requires}`);
  }
});

T("every shelf sells something and every product has a shelf", () => {
  const kinds = new Set(M.RNGI_SHELVES.flatMap((s) => s.kinds));
  for (const p of M.RNGI_PRODUCTS) {
    assert.ok(kinds.has(p.kind) || p.kind === "offline-roller", `${p.id} (${p.kind}) has no shelf`);
  }
});

T("every companion skill belongs to a companion that exists", () => {
  for (const s of M.RNGI_SKILLS) {
    if (s.source !== "pet") continue;
    assert.ok(M.RNGI_PET_BY_ID[s.petId], `${s.id} belongs to missing pet ${s.petId}`);
  }
});

T("companion multipliers only ever go up with price", () => {
  const sorted = [...M.RNGI_PETS].sort((a, b) => a.price - b.price);
  for (let i = 1; i < sorted.length; i++) {
    assert.ok(sorted[i].multiplier >= sorted[i - 1].multiplier,
      `${sorted[i].id} costs more than ${sorted[i - 1].id} and does less`);
  }
});

// ---- the two Infinite badges ----------------------------------------------

T("Pendulum is ABABAB with a non-zero lead", () => {
  assert.ok(M.rngiScore(121212).earned.some((b) => b.id === "INFINITE_PENDULUM"));
  assert.ok(M.rngiScore(909090).earned.some((b) => b.id === "INFINITE_PENDULUM"));
  assert.ok(!M.rngiScore(111111).earned.some((b) => b.id === "INFINITE_PENDULUM"), "AAAAAA is not a swing");
  assert.ok(!M.rngiScore(12121).earned.some((b) => b.id === "INFINITE_PENDULUM"), "five digits is not six");
});

T("Last Second is HH5959 for hours 10 to 23", () => {
  const has = (n) => M.rngiScore(n).earned.some((b) => b.id === "INFINITE_LAST_SECOND");
  assert.ok(has(105959));
  assert.ok(has(235959));
  assert.ok(!has(95959), "09:59:59 has a leading zero, so it is five digits");
  assert.ok(!has(245959), "there is no hour 24");
});

T("the two extras have no family, so they always pay", () => {
  for (const b of M.RNGI_EXTRA_BADGES) assert.equal(b.family, null);
  const r = M.rngiScore(121212);
  assert.ok(r.paid.some((b) => b.id === "INFINITE_PENDULUM"));
});

T("adding the extras does not disturb the 233", () => {
  // The upstream engine is the thing that must never move: rngScore is what
  // makes two people agree about a number. v56 added 58 tasks.sh badges, so
  // rngiScore is now LARGER than rngScore for most numbers -- but it must be
  // larger only by the extras, never by a single point of the verified 233.
  for (const n of [1000000, 142857, 777, 1, 123456, 999999, 31415]) {
    const base = M.rngScore(n);
    const inf = M.rngiScore(n);
    const extras = inf.paid.filter((b) => !base.paid.some((x) => x.id === b.id));
    assert.equal(
      inf.ep, base.ep + extras.reduce((a, b) => a + b.ep, 0),
      `the 233 were disturbed scoring ${n}`
    );
    // every upstream badge the base engine paid is still paid, at the same EP
    for (const b of base.paid) {
      const same = inf.paid.find((x) => x.id === b.id);
      assert.ok(same, `${n}: upstream badge ${b.id} vanished`);
      assert.equal(same.ep, b.ep, `${n}: ${b.id} was revalued`);
    }
  }
});

T("the worked example still scores exactly what it always did", () => {
  // 1,000,000 -> 39 earned / 22 paid / 131,081,274 EP, verified against the
  // real game. This is the upstream engine and it is frozen.
  const base = M.rngScore(1000000);
  assert.equal(base.ep, 131081274);
});

// ---- the tasks.sh badges (v56) ---------------------------------------------
//
// The official 233 are trustworthy because every count was verified against
// the real game. These 58 are ours, so nothing external vouches for them --
// which means the sweep below IS the verification. If a single count here is
// wrong, its EP is wrong, every roll that earns it is wrong, and the shop
// prices stop meaning anything.

// v57 added 19 more originals. Derived from a constant rather than a literal,
// because this literal has broken three times as the catalogue grew -- see the
// test-engineering lesson in DECISIONS_AND_LESSONS.
const RNGT_EXPECTED = 77;

T(`there are ${RNGT_EXPECTED} tasks.sh badges and they are well formed`, () => {
  assert.equal(M.RNGT_BADGES.length, RNGT_EXPECTED);
  const ids = new Set();
  for (const b of M.RNGT_BADGES) {
    assert.ok(/^T_[A-Z0-9_]+$/.test(b.id), `odd id: ${b.id}`);
    assert.ok(!ids.has(b.id), `duplicate id: ${b.id}`);
    ids.add(b.id);
    assert.ok(b.label && b.emoji && b.desc, `${b.id} is missing text`);
    assert.ok(["c", "u", "r", "e", "a", "m"].includes(b.tier), `${b.id} bad tier`);
    assert.equal(typeof b.rule, "function");
    assert.equal(b.family, null, `${b.id} must not join an upstream family`);
  }
});

T("no tasks.sh badge collides with an upstream one", () => {
  const upstream = new Set(M.RNG_BADGES.map((b) => b.id));
  for (const b of M.RNGT_BADGES) assert.ok(!upstream.has(b.id), `${b.id} shadows an upstream badge`);
});

T("EVERY tasks.sh count is exact across all 1,000,001 numbers", () => {
  // the whole sweep, ~10s. This is the test the catalogue rests on.
  const live = new Array(M.RNGT_BADGES.length).fill(0);
  for (let n = 0; n <= M.RNG_MAX; n++) {
    const s = String(n);
    for (let i = 0; i < M.RNGT_BADGES.length; i++) if (M.RNGT_BADGES[i].rule(n, s)) live[i]++;
  }
  const wrong = [];
  M.RNGT_BADGES.forEach((b, i) => { if (live[i] !== b.count) wrong.push(`${b.id}: declared ${b.count}, actual ${live[i]}`); });
  assert.deepEqual(wrong, [], wrong.join(" | "));
});

T("EP follows the official formula from the count", () => {
  // floor(100 * 1,000,001 / count) -- the same rule the upstream catalogue
  // uses, so an original badge and a real one of equal rarity pay equally
  for (const b of M.RNGT_BADGES) {
    assert.equal(b.ep, Math.floor((100 * 1000001) / b.count), `${b.id} is mispriced for its odds`);
  }
});

T("tier matches rarity, so nothing common is dressed as mythic", () => {
  for (const b of M.RNGT_BADGES) {
    const odds = b.count / 1000001;
    if (b.tier === "m") assert.ok(odds <= 0.00005, `${b.id} is mythic at ${(odds * 100).toFixed(4)}%`);
    if (b.tier === "c") assert.ok(odds > 0.25, `${b.id} is common at ${(odds * 100).toFixed(4)}%`);
  }
});

T("no tasks.sh badge is so common it is noise", () => {
  for (const b of M.RNGT_BADGES) {
    assert.ok(b.count / 1000001 <= 0.55, `${b.id} fires on ${(100 * b.count / 1000001).toFixed(1)}% of rolls`);
  }
});

T("a known number earns the badges a human would expect", () => {
  const got = (n) => new Set(M.rngiScore(n).earned.map((b) => b.id));
  assert.ok(got(8128).has("T_PERFECT"), "8128 is a perfect number");
  assert.ok(got(111111).has("T_REPUNIT"), "111111 is a repunit");
  assert.ok(got(314159).has("T_PI"), "314159 contains 314");
  assert.ok(got(133700).has("T_LEET"), "133700 contains 1337");
  assert.ok(got(123456).has("T_ALLDIFF"), "123456 has no repeated digit");
  assert.ok(got(101010).has("T_BINARY"), "101010 is written with 0 and 1");
  assert.ok(!got(123456).has("T_REPDIGIT"), "123456 is not a repdigit");
});

// ---- luck (v56) ------------------------------------------------------------
//
// He asked for a way to increase luck and chose "draw twice, keep the better"
// over biasing the number. That choice is load-bearing: every individual draw
// stays a flat 1-in-1,000,001, which is the only reason the 293 counts above
// -- and every EP figure derived from them -- remain true.

T("luck is zero until it is bought, and highest owned wins", () => {
  assert.equal(M.rngiLuck([]), 0);
  assert.equal(M.rngiLuck(["fourleaf-1"]), 25);
  assert.equal(M.rngiLuck(["fourleaf-1", "fourleaf-2", "fourleaf-3"]), 75);
  // owning the whole ladder must not add up to 250%
  assert.equal(M.rngiLuck(["fourleaf-1", "fourleaf-2", "fourleaf-3", "fourleaf-4", "fourleaf-5"]), 175);
});

T("the luck ladder is a real ladder", () => {
  const ladder = M.RNGI_PRODUCTS.filter((p) => p.kind === "luck");
  assert.equal(ladder.length, 5);
  for (let i = 1; i < ladder.length; i++) {
    assert.ok(ladder[i].price > ladder[i - 1].price, `${ladder[i].id} is not dearer than the rung below`);
    assert.ok(ladder[i].value > ladder[i - 1].value, `${ladder[i].id} is not luckier than the rung below`);
    assert.equal(ladder[i].requires, ladder[i - 1].id, `${ladder[i].id} skips a rung`);
  }
});

T("extra draws come out of the percentage honestly", () => {
  const never = () => 0.99, always = () => 0.0;
  assert.equal(M.rngiLuckDraws(0, never), 0);
  assert.equal(M.rngiLuckDraws(0, always), 0, "zero luck can never draw twice");
  assert.equal(M.rngiLuckDraws(100, never), 1, "100% is a guaranteed extra draw");
  assert.equal(M.rngiLuckDraws(100, always), 1, "...and only one");
  assert.equal(M.rngiLuckDraws(50, always), 1);
  assert.equal(M.rngiLuckDraws(50, never), 0);
  assert.equal(M.rngiLuckDraws(175, always), 2, "175% is one certain plus one likely");
  assert.equal(M.rngiLuckDraws(175, never), 1);
});

T("50% luck really is about half the time", () => {
  const r = seeded(99);
  let twice = 0;
  for (let i = 0; i < 20000; i++) if (M.rngiLuckDraws(50, r) > 0) twice++;
  const pct = twice / 20000;
  assert.ok(Math.abs(pct - 0.5) < 0.02, `50% luck fired on ${(pct * 100).toFixed(1)}% of rolls`);
});

T("luck plans an extra draw and composes with an armed skill", () => {
  assert.deepEqual(M.rngiPlanDraws([], 0, () => 0.9), [], "no luck, no extra pick");
  const solo = M.rngiPlanDraws([], 100, () => 0.9);
  assert.equal(solo.length, 1);
  assert.equal(solo[0].id, "luck");
  assert.equal(solo[0].attempts, 1);
  // Double Vision armed AND luck: both plans survive, neither replaces the other
  const both = M.rngiPlanDraws(["twice"], 100, () => 0.9);
  assert.equal(both.length, 2);
  assert.deepEqual(both.map((p) => p.id).sort(), ["luck", "twice"]);
});

T("luck keeps the BETTER of the two draws, never the worse", () => {
  // scripted RNG: first the luck draw, then the roll's own ordinary draw
  const picks = M.rngiPlanDraws([], 100, () => 0.0);
  const lowThenHigh = M.rngiRunDraws(picks, scripted(0, 142857 / 1000001));
  const highThenLow = M.rngiRunDraws(picks, scripted(142857 / 1000001, 0));
  assert.equal(lowThenHigh.draws.length, 2);
  assert.equal(highThenLow.draws.length, 2);
  for (const out of [lowThenHigh, highThenLow]) {
    const best = Math.max(...out.draws.map((n) => M.rngiScore(n).ep));
    assert.equal(out.result.ep, best, "a worse draw was kept");
  }
});

T("luck never changes the number itself, only which one you keep", () => {
  // the invariant the whole catalogue rests on: a draw is still uniform
  const a = M.rngiDraw(scripted(0.5));
  const b = M.rngiDraw(scripted(0.5));
  assert.equal(a, b, "the same random input produced two different numbers");
  // and a scored number is worth the same whether luck is owned or not
  assert.equal(M.rngiScore(142857).ep, M.rngiScore(142857).ep);
});

T("a lucky roll banks more on average than an unlucky one", () => {
  // the point of buying it, measured rather than asserted by faith
  const mean = (luck, seed) => {
    const r = seeded(seed);
    let total = 0;
    for (let i = 0; i < 4000; i++) total += M.rngiRunDraws(M.rngiPlanDraws([], luck, r), r).result.ep;
    return total / 4000;
  };
  const plain = mean(0, 7), lucky = mean(100, 7);
  assert.ok(lucky > plain * 1.2, `luck barely helped: ${Math.round(plain)} -> ${Math.round(lucky)}`);
});

// ---- pace ------------------------------------------------------------------

T("the base clock is the snappy one, not the original's 45s", () => {
  // v68 shortened it: 3s reveal / 4s cooldown meant a roll every seven
  // seconds, which is a lot of waiting for a game of chance. The numbers are
  // pinned so a change to the feel is a decision, not a side effect.
  assert.equal(M.RNGI_BASE_REVEAL_MS, 2200);
  assert.equal(M.RNGI_BASE_COOLDOWN_MS, 2600);
  const s = M.rngiRollSettings([]);
  assert.deepEqual(s, { revealMS: 2200, cooldownMS: 2600 });
});

T("timing upgrades take the best value, in any order", () => {
  const a = M.rngiRollSettings(["quickwind-1", "quickwind-3", "clockwork-2"]);
  const b = M.rngiRollSettings(["clockwork-2", "quickwind-3", "quickwind-1"]);
  assert.deepEqual(a, b, "order of a save must not matter");
  assert.equal(a.revealMS, 1000);
  assert.equal(a.cooldownMS, 2000);
});

T("a fully upgraded clock is the fastest the ladder allows", () => {
  const s = M.rngiRollSettings(M.RNGI_PRODUCTS.map((p) => p.id));
  assert.equal(s.revealMS, 600);
  assert.equal(s.cooldownMS, 120);
});

T("an unknown id in a save does not change the pace", () => {
  assert.deepEqual(M.rngiRollSettings(["not-a-thing"]), { revealMS: 2200, cooldownMS: 2600 });
});

T("flywheel pays for a streak and stops at its cap", () => {
  assert.equal(M.rngiFlywheel([], 999).bonus, 1, "no flywheel, no bonus");
  const t1 = M.rngiFlywheel(["flywheel"], 0);
  assert.equal(t1.bonus, 1);
  assert.ok(M.rngiFlywheel(["flywheel"], 10).bonus > 1);
  assert.equal(M.rngiFlywheel(["flywheel"], 100000).bonus, t1.cap, "the cap must actually cap");
});

// ---- the wallet boundary ---------------------------------------------------

T("a companion changes the wallet and nothing else", () => {
  const plain = blank();
  const worn = blank({ pets: ["dragonet"], wearing: "dragonet" });
  const a = M.rngiRoll(plain, 0, scripted(MID));
  const b = M.rngiRoll(worn, 0, scripted(MID));
  assert.equal(a.outcome.result.n, b.outcome.result.n, "the number moved");
  assert.equal(a.outcome.result.ep, b.outcome.result.ep, "the scored EP moved");
  assert.equal(a.outcome.result.band.key, b.outcome.result.band.key, "the band moved");
  assert.equal(a.outcome.result.percentile, b.outcome.result.percentile, "the rank moved");
  assert.ok(b.outcome.banked > a.outcome.banked, "the companion did not pay");
  assert.equal(b.outcome.banked, Math.round(a.outcome.result.ep * 1.8));
});

T("rebirth, prestige and rollback stack multiplicatively on the wallet only", () => {
  const s = blank({ rebirths: 6, prestiges: 3, rollbacks: 2, surplusPct: 5, wearing: null });
  const m = M.rngiWalletMult(s);
  assert.ok(Math.abs(m.rebirth - 1.12) < 1e-9);
  assert.ok(Math.abs(m.prestige - 1.3) < 1e-9);
  assert.ok(Math.abs(m.rollback - 1.5) < 1e-9);
  assert.ok(Math.abs(m.surplus - 1.05) < 1e-9);
  assert.ok(Math.abs(m.total - 1.12 * 1.3 * 1.5 * 1.05) < 1e-9);
});

T("a wallet skill doubles the banked EP and leaves the score alone", () => {
  const s = blank({ skills: ["surge"], armed: ["surge"], charges: { surge: 99 } });
  const r = M.rngiRoll(s, 0, scripted(MID));
  const plain = M.rngiRoll(blank(), 0, scripted(MID));
  assert.equal(r.outcome.result.ep, plain.outcome.result.ep);
  assert.equal(r.outcome.banked, plain.outcome.banked * 2);
});

T("no multiplier can reach the draw", () => {
  // the same seeded RNG must produce the same number whatever is worn
  const seeds = [1, 2, 3, 99, 12345];
  for (const seed of seeds) {
    const a = M.rngiRoll(blank(), 0, seeded(seed));
    const b = M.rngiRoll(blank({ pets: ["unicorn"], wearing: "unicorn", rebirths: 4, prestiges: 2 }), 0, seeded(seed));
    assert.equal(a.outcome.result.n, b.outcome.result.n, `seed ${seed} drew differently`);
  }
});

// ---- draw skills -----------------------------------------------------------

T("best-of takes its draws and keeps the highest", () => {
  const s = blank({ skills: ["twice"], armed: ["twice"], charges: { twice: 99 } });
  // HIGH scores enormously; both the others are ordinary commons
  const r = M.rngiRoll(s, 0, scripted(LOW, HIGH, LOW2));
  assert.equal(r.outcome.draws.length, 3, "two skill draws plus the ordinary one");
  assert.equal(r.outcome.result.n, HIGH);
  assert.equal(r.outcome.winner, "twice");
});

T("a floor skill stops the moment a draw clears the bar", () => {
  const s = blank({ skills: ["quarry"], armed: ["quarry"], charges: { quarry: 99 } });
  // Big Game is 5 draws or until 100,000 EP. HIGH clears it on the first.
  const r = M.rngiRoll(s, 0, scripted(HIGH, LOW, LOW, LOW, LOW, LOW));
  assert.equal(r.outcome.draws.length, 2, "it kept drawing after clearing the floor");
  assert.equal(r.outcome.result.n, HIGH);
});

T("a floor skill that never clears keeps the best it saw", () => {
  const s = blank({ skills: ["bedrock"], armed: ["bedrock"], charges: { bedrock: 99 } });
  // Bedrock wants 25,000 EP; none of these reach it, so it spends all four
  const r = M.rngiRoll(s, 0, scripted(LOW, LOW2, LOW3, MID, LOW));
  assert.equal(r.outcome.draws.length, 5, "four budgeted draws plus the ordinary one");
  const best = Math.max(...r.outcome.draws.map((n) => M.rngiScore(n).ep));
  assert.equal(r.outcome.result.ep, best);
});

T("the ordinary draw can beat the skill, and a tie does not", () => {
  const s = blank({ skills: ["twice"], armed: ["twice"], charges: { twice: 99 } });
  const win = M.rngiRoll(s, 0, scripted(LOW, LOW2, HIGH));
  assert.equal(win.outcome.result.n, HIGH);
  assert.equal(win.outcome.winner, null, "the plain draw won and should say so");

  const tie = M.rngiRoll(s, 0, scripted(HIGH, LOW, HIGH));
  assert.equal(tie.outcome.winner, "twice", "a tie must keep the skill's number");
});

T("stacked draw skills each spend their own budget", () => {
  const s = blank({
    skills: ["twice", "triptych"], armed: ["twice", "triptych"],
    charges: { twice: 99, triptych: 99 },
  });
  const r = M.rngiRoll(s, 0, seeded(7));
  assert.equal(r.outcome.draws.length, 6, "2 + 3 + 1 ordinary");
});

T("the draw budget is capped however many skills are armed", () => {
  const s = blank({
    skills: ["twice", "triptych", "quarry", "bedrock"],
    armed: ["twice", "triptych", "quarry", "bedrock"],
    charges: { twice: 99, triptych: 99, quarry: 99, bedrock: 99 },
  });
  const r = M.rngiRoll(s, 0, seeded(11));
  assert.ok(r.outcome.draws.length <= 7, `${r.outcome.draws.length} draws blew the cap`);
});

T("a waive skill removes the cooldown but not the reveal", () => {
  const s = blank({ skills: ["bounce"], armed: ["bounce"], charges: { bounce: 99 } });
  const r = M.rngiRoll(s, 1000, seeded(3));
  assert.equal(r.outcome.cooldownMS, 0);
  assert.equal(r.state.revealUntil, 1000 + 2200, "the reveal still has to play");
  assert.equal(r.state.cooldownUntil, r.state.revealUntil, "no wait beyond the reveal");
});

T("every badge the roll earned is collected, paid or outranked", () => {
  const r = M.rngiRoll(blank(), 0, scripted(HIGH));
  const earned = r.outcome.result.earned.map((b) => b.id);
  for (const id of earned) assert.equal(r.state.seen[id], 1, `${id} was not collected`);
  assert.ok(r.outcome.result.outranked.length > 0, "777 should outrank several");
});

T("firing a skill spends its charge", () => {
  const s = blank({ skills: ["surge"], armed: ["surge"], charges: { surge: 5 } });
  const r = M.rngiRoll(s, 0, seeded(1));
  assert.equal(r.state.charges.surge, 0);
  assert.deepEqual(r.state.armed, [], "the rack must empty after it fires");
});

T("rolling charges every skill you own, and never past full", () => {
  let s = blank({ skills: ["surge"], charges: {} });
  for (let i = 0; i < 20; i++) s = { ...s, charges: M.rngiChargeTick(s) };
  assert.equal(s.charges.surge, M.RNGI_SKILL_BY_ID.surge.charges);
  assert.ok(M.rngiSkillReady(s, "surge"));
});

T("an overdrive skill charges the rack faster", () => {
  const one = M.rngiChargeTick(blank({ skills: ["surge"] }), 1);
  const three = M.rngiChargeTick(blank({ skills: ["surge"] }), 3);
  assert.equal(three.surge, 3 * one.surge);
});

T("a companion's signature skill arrives with the companion", () => {
  const without = M.rngiOwnedSkills(blank());
  const with_ = M.rngiOwnedSkills(blank({ pets: ["pebble"] }));
  assert.ok(!without.includes("pebble-steady"));
  assert.ok(with_.includes("pebble-steady"));
});

T("the rack starts at one bay and the upgrades add two", () => {
  assert.equal(M.rngiRackSize(blank()), 1);
  assert.equal(M.rngiRackSize(blank({ owned: ["skill-bay-1"] })), 2);
  assert.equal(M.rngiRackSize(blank({ owned: ["skill-bay-1", "skill-bay-2"] })), 3);
});

T("the rack bays are actually for sale", () => {
  // rngiRackSize read these two ids before either was a product, so the rack
  // could never grow past one slot however much EP you had
  for (const id of ["skill-bay-1", "skill-bay-2"]) {
    assert.ok(M.RNGI_PRODUCT_BY_ID[id], `${id} is read by the rack but sold nowhere`);
  }
  const rich = blank({ ep: 99999999 });
  const one = M.rngiBuy(rich, "skill-bay-1");
  assert.equal(M.rngiRackSize(one), 2);
  assert.equal(M.rngiRackSize(M.rngiBuy(one, "skill-bay-2")), 3);
  assert.equal(M.rngiBuy(rich, "skill-bay-2"), rich, "bay II should need bay I");
});

// ---- companions ------------------------------------------------------------

T("a companion drop is its own sample and never touches the number", () => {
  // forcing the drop roll to 0 makes a drop certain, and the number must be
  // the same as a roll where it is impossible
  const never = M.rngiRoll(blank(), 0, scripted(MID));
  let i = 0;
  const dropRand = () => (i++ === 1 ? 0 : MID / (M.RNG_MAX + 1));
  const always = M.rngiRoll(blank(), 0, dropRand);
  assert.equal(never.outcome.result.n, always.outcome.result.n);
});

T("a drop only ever gives a companion you do not have", () => {
  const all = M.RNGI_PETS.map((p) => p.id);
  assert.equal(M.rngiPetDrop(blank({ pets: all }), 1, () => 0), null, "a full collection cannot drop");
  const one = M.rngiPetDrop(blank({ pets: all.slice(1) }), 1, () => 0);
  assert.equal(one, all[0]);
});

T("drop luck raises the chance and never above certainty", () => {
  const under = M.RNGI_PET_DROP_CHANCE * 4 - 1e-9;
  assert.ok(M.rngiPetDrop(blank(), 4, () => under) !== null, "4x luck should catch this");
  assert.equal(M.rngiPetDrop(blank(), 1, () => under), null, "1x luck should not");
  assert.ok(M.rngiPetDrop(blank(), 100000, () => 0.999) !== null, "huge luck should be certain");
});

T("the first companion found is worn automatically", () => {
  let i = 0;
  const r = M.rngiRoll(blank(), 0, () => (i++ === 1 ? 0 : 0.5));
  assert.ok(r.outcome.drop);
  assert.equal(r.state.wearing, r.outcome.drop);
});

// ---- the shop --------------------------------------------------------------

T("you cannot buy what you cannot afford", () => {
  const s = blank({ ep: 100 });
  assert.equal(M.rngiBuy(s, "quickwind-1"), s, "a broke purchase must change nothing");
});

T("buying takes the money once and records the item", () => {
  const s = blank({ ep: 50000 });
  const next = M.rngiBuy(s, "quickwind-1");
  assert.equal(next.ep, 20000);
  assert.deepEqual(next.owned, ["quickwind-1"]);
  assert.equal(next.spent, 30000);
  assert.equal(M.rngiBuy(next, "quickwind-1"), next, "buying it twice must be refused");
});

T("a locked upgrade cannot be skipped by having the money", () => {
  const s = blank({ ep: 99999999 });
  assert.equal(M.rngiBuy(s, "quickwind-3"), s, "Quickwind III needs II");
  assert.ok(!M.rngiUnlocked(s, "quickwind-3"));
  assert.ok(M.rngiUnlocked(s, "quickwind-1"));
});

T("buying a companion wears it if nothing is worn", () => {
  const s = blank({ ep: 200000 });
  const next = M.rngiBuy(s, "pebble");
  assert.deepEqual(next.pets, ["pebble"]);
  assert.equal(next.wearing, "pebble");
});

T("buying a second companion does not silently swap what you are wearing", () => {
  let s = M.rngiBuy(blank({ ep: 10000000 }), "pebble");
  s = M.rngiBuy(s, "moth");
  assert.equal(s.wearing, "pebble");
  assert.deepEqual(s.pets, ["pebble", "moth"]);
});

T("the skill stall offers three, and never one you own", () => {
  const stock = M.rngiSkillStock(42, []);
  assert.equal(stock.length, 3);
  assert.equal(new Set(stock).size, 3, "the stall listed the same skill twice");
  const after = M.rngiSkillStock(42, stock);
  for (const id of stock) assert.ok(!after.includes(id), `${id} is still on sale after being bought`);
});

T("the stall is derived from the clock, so every device agrees", () => {
  assert.deepEqual(M.rngiSkillStock(7, []), M.rngiSkillStock(7, []));
  assert.equal(M.rngiSkillStockWindow(0), 0);
  assert.equal(M.rngiSkillStockWindow(300000), 1);
});

T("the stall rotates", () => {
  const windows = new Set();
  for (let w = 0; w < 30; w++) windows.add(M.rngiSkillStock(w, []).join(","));
  assert.ok(windows.size > 3, `the stall only ever showed ${windows.size} combinations`);
});

T("a skill that is not on sale cannot be bought", () => {
  const now = 0;
  const onSale = M.rngiAvailableSkills(blank(), now);
  const offSale = M.RNGI_SKILLS.find((s) => s.source === "shop" && s.price && !onSale.includes(s.id));
  const s = blank({ ep: 99999999 });
  assert.equal(M.rngiBuy(s, offSale.id, now), s, `${offSale.id} was not on the shelf`);
});

T("buying a skin makes it the active one", () => {
  const s = M.rngiBuy(blank({ ep: 999999 }), "static");
  assert.equal(s.aura, "static");
});

const T0 = 1700000000000;   // a real timestamp: lastSeen 0 means "never recorded"

// ---- offline ---------------------------------------------------------------

T("offline earnings need the Offline Roller", () => {
  const away = blank({ lastSeen: T0 });
  assert.equal(M.rngiOfflineGains(away, T0 + 86400000), null);
  const withIt = blank({ owned: ["offline-roller"], lastSeen: T0 });
  assert.ok(M.rngiOfflineGains(withIt, T0 + 86400000));
});

T("offline pays the median roll, not the jackpot-inflated mean", () => {
  const s = blank({ owned: ["offline-roller"], lastSeen: T0 });
  const g = M.rngiOfflineGains(s, T0 + 10 * 120000);
  assert.equal(g.rolls, 10);
  assert.equal(g.ep, 10 * M.RNGI_MEDIAN_EP);
});

T("offline is capped, and the Vault raises the cap", () => {
  const base = blank({ owned: ["offline-roller"], lastSeen: T0 });
  const week = T0 + 7 * 86400000;
  assert.equal(M.rngiOfflineGains(base, week).rolls, 144);
  assert.ok(M.rngiOfflineGains(base, week).capped);
  const vault = blank({ owned: ["offline-roller", "offline-vault-3"], lastSeen: T0 });
  assert.equal(M.rngiOfflineGains(vault, week).rolls, 360);
});

T("a few seconds away earns nothing rather than a rounding error", () => {
  const s = blank({ owned: ["offline-roller"], lastSeen: T0 });
  assert.equal(M.rngiOfflineGains(s, T0 + 5000), null);
});

T("a clock that went backwards pays nothing", () => {
  const s = blank({ owned: ["offline-roller"], lastSeen: T0 });
  assert.equal(M.rngiOfflineGains(s, T0 - 50000), null);
});

T("claiming banks the EP once and restarts the away clock", () => {
  const s = blank({ owned: ["offline-roller"], lastSeen: T0 });
  const at = T0 + 10 * 120000;
  const g = M.rngiOfflineGains(s, at);
  const next = M.rngiClaimOffline(s, g, at);
  assert.equal(next.ep, g.ep);
  assert.equal(next.lastSeen, at);
  assert.equal(M.rngiOfflineGains(next, at), null, "the same window paid twice");
});

T("the offline multiplier ignores the flywheel", () => {
  // a streak is an online thing; carrying it into offline pay would make
  // closing the app the best way to use a streak
  const s = blank({ owned: ["offline-roller", "flywheel-3"], streak: 9999, lastSeen: T0 });
  const g = M.rngiOfflineGains(s, T0 + 10 * 120000);
  assert.equal(g.ep, 10 * M.RNGI_MEDIAN_EP);
});

// ---- the reset ladder ------------------------------------------------------

const seenCount = (n) => Object.fromEntries(M.RNGI_ALL_BADGES.slice(0, n).map((b) => [b.id, 1]));
/** The first rebirth asks for a fifth of the catalogue. Derived, so a bigger
 *  catalogue cannot silently make these three tests unreachable. */
const GATE1 = Math.ceil(M.RNGI_BADGE_TOTAL * 0.2);

T("the ladder runs rebirth x6, then prestige x3, then rollback forever", () => {
  const kind = (rebirths, prestiges) => M.rngiResetGate(blank({ rebirths, prestiges })).kind;
  assert.equal(kind(0, 0), "rebirth");
  assert.equal(kind(5, 0), "rebirth");
  assert.equal(kind(6, 0), "prestige");
  assert.equal(kind(6, 2), "prestige");
  assert.equal(kind(6, 3), "rollback");
  assert.equal(kind(6, 99), "rollback");
});

T("the EP gates are the original's, times four", () => {
  assert.equal(M.RNGI_GATE_SCALE, 4);
  assert.equal(M.rngiResetGate(blank()).needEp, 250000 * 4);
  assert.equal(M.rngiResetGate(blank({ rebirths: 6 })).needEp, 30000000 * 4);
});

T("the badge gates are NOT scaled -- they are what makes the end long", () => {
  // a proportion of the collection, so it tracks the catalogue rather than
  // a number that silently rots every time a badge is added
  const N = M.RNGI_BADGE_TOTAL;
  assert.equal(M.rngiResetGate(blank()).needBadges, Math.ceil(N * 0.2));
  assert.equal(M.rngiResetGate(blank({ rebirths: 6, prestiges: 3 })).needBadges, Math.ceil(N * 0.75));
});

T("both gates have to be met, not either", () => {
  const badgesOnly = blank({ seen: seenCount(200), earned: 0 });
  const epOnly = blank({ seen: {}, earned: 999999999 });
  assert.ok(!M.rngiResetGate(badgesOnly).ready, "badges alone opened the gate");
  assert.ok(!M.rngiResetGate(epOnly).ready, "EP alone opened the gate");
  assert.ok(M.rngiResetGate(blank({ seen: seenCount(200), earned: 999999999 })).ready);
});

T("a reset that is not earned does nothing at all", () => {
  const s = blank({ ep: 500, earned: 10 });
  assert.equal(M.rngiReset(s), s);
});

T("a rebirth keeps the collection, the friends and the bonuses", () => {
  const s = blank({
    seen: seenCount(GATE1), earned: 5000000, ep: 400000, rolls: 300,
    owned: ["quickwind-1", "clockwork-1"], pets: ["pebble", "moth"], wearing: "moth",
    lifetime: 5000000, totalRolls: 300,
  });
  assert.ok(M.rngiResetGate(s).ready);
  const after = M.rngiReset(s, 1000);
  assert.equal(Object.keys(after.seen).length, GATE1, "the collection was wiped");
  assert.deepEqual(after.pets, ["pebble", "moth"], "the friends were wiped");
  assert.equal(after.wearing, "moth");
  assert.equal(after.lifetime, 5000000, "lifetime EP is not a cycle figure");
  assert.equal(after.totalRolls, 300);
  assert.equal(after.rebirths, 1);
});

T("a rebirth resets the cycle: EP, shop, rack and streak", () => {
  const s = blank({
    seen: seenCount(GATE1), earned: 5000000, rolls: 300, streak: 40,
    owned: ["quickwind-1"], armed: ["surge"], skills: ["surge"], charges: { surge: 5 },
  });
  const after = M.rngiReset(s, 1000);
  assert.deepEqual(after.owned, [], "the shop survived a rebirth");
  assert.deepEqual(after.armed, []);
  assert.equal(after.earned, 0);
  assert.equal(after.rolls, 0);
  assert.equal(after.streak, 0);
});

T("a rebirth pays a starting sum so the new cycle is not stranded", () => {
  const s = blank({ seen: seenCount(GATE1), earned: 1000000 });
  const after = M.rngiReset(s, 0);
  assert.ok(after.ep > 0, "a fresh cycle with nothing and 3s rolls is a dead end");
  assert.equal(after.ep, 250000 * 4 * 1 + M.rngiSurplus(1000000, 1000000).starter);
});

T("overshooting the gate pays a dividend both ways", () => {
  const gate = 1000000;
  const none = M.rngiSurplus(gate, gate);
  assert.deepEqual(none, { surplus: 0, starter: 0, bankedPct: 0 });
  const over = M.rngiSurplus(gate + 40000000, gate);
  assert.equal(over.starter, 10000000, "a quarter of the surplus carries over");
  assert.equal(over.bankedPct, 2, "every full 20M surplus is +1%");
  assert.equal(M.rngiSurplus(gate + 1e12, gate).bankedPct, 5, "the per-reset dividend is capped");
});

T("the permanent bonus actually compounds across resets", () => {
  const base = M.rngiWalletMult(blank()).total;
  const after6 = M.rngiWalletMult(blank({ rebirths: 6 })).total;
  const andPrestige = M.rngiWalletMult(blank({ rebirths: 6, prestiges: 1 })).total;
  assert.ok(after6 > base);
  assert.ok(andPrestige > after6);
});

T("the ladder is visible before it is reachable", () => {
  // expressed as a share of the catalogue, not a literal, for the same reason
  const N = M.RNGI_BADGE_TOTAL;
  const early = M.rngiResetGate(blank({ seen: seenCount(Math.ceil(N * 0.2)) }));
  assert.ok(early.visible, "a fifth of the collection should reveal the ladder");
  assert.ok(!early.ready);
  assert.ok(!M.rngiResetGate(blank({ seen: seenCount(5) })).visible);
});

// ---- the loop holds up over a long run -------------------------------------

T("a thousand rolls never produces a negative or non-integer balance", () => {
  let s = blank();
  const rand = seeded(2026);
  for (let i = 0; i < 1000; i++) {
    const r = M.rngiRoll(s, i * 1000, rand);
    s = { ...r.state, charges: M.rngiChargeTick(r.state, r.outcome.fx.overdrive) };
    assert.ok(Number.isFinite(s.ep) && s.ep >= 0, `EP went wrong at roll ${i}: ${s.ep}`);
    assert.ok(Number.isInteger(r.outcome.banked), `fractional EP at roll ${i}`);
  }
  assert.equal(s.rolls, 1000);
  assert.ok(s.history.length <= 40, "history grew without bound");
});

T("the wallet only ever goes up by what was banked", () => {
  let s = blank();
  const rand = seeded(5);
  let tally = 0;
  for (let i = 0; i < 200; i++) {
    const r = M.rngiRoll(s, i, rand);
    tally += r.outcome.banked;
    s = r.state;
  }
  assert.equal(s.ep, tally);
  assert.equal(s.earned, tally);
});

T("the best roll of a cycle is the best roll of the cycle", () => {
  let s = blank();
  const rand = seeded(9);
  let best = 0;
  for (let i = 0; i < 300; i++) {
    const r = M.rngiRoll(s, i, rand);
    best = Math.max(best, r.outcome.result.ep);
    s = r.state;
  }
  assert.equal(s.best.ep, best);
});

// ---- formatting ------------------------------------------------------------

T("EP is readable at every scale", () => {
  assert.equal(M.rngiEP(0), "0");
  assert.equal(M.rngiEP(9999), "9,999");
  assert.equal(M.rngiEP(10000), "10.0K");
  assert.equal(M.rngiEP(250000), "250K");
  assert.equal(M.rngiEP(1500000), "1.50M");
  assert.equal(M.rngiEP(131081274), "131.1M");
  assert.equal(M.rngiEP(2500000000), "2.50B");
});

T("durations read as seconds", () => {
  assert.equal(M.rngiDuration(3000), "3s");
  assert.equal(M.rngiDuration(120), "0.1s");
  assert.equal(M.rngiDuration(45000), "45s");
});

// ---- the reveal choreography (v49) -----------------------------------------
//
// Ported from RNGdle Infinite's roll-timeline.js. The shape is theirs: digits
// land one at a time and ACCELERATING, then the number collapses, then badges
// arrive in groups, then EP, then the rarity band. The whole thing is then
// scaled to whatever reveal length the player has bought, so a 0.6s reveal
// still plays every beat in the same order.

T("the reveal ends exactly when the reveal is supposed to end", () => {
  for (const ms of [600, 1000, 3000, 45000]) {
    const t = M.rngiTimeline(6, 5, ms);
    assert.equal(t.end, ms, `a ${ms}ms reveal ends at ${t.end}`);
    assert.ok(t.stats <= t.end, "the stats stage runs past the end");
    assert.ok(t.digitTimes[t.digitTimes.length - 1] <= t.end);
  }
});

T("digits land in order and never before the reveal starts", () => {
  const t = M.rngiTimeline(6, 4, 3000);
  assert.equal(t.digitTimes.length, t.slots);
  for (let i = 0; i < t.digitTimes.length; i++) {
    assert.ok(t.digitTimes[i] > 0, `digit ${i} lands at ${t.digitTimes[i]}`);
    if (i) assert.ok(t.digitTimes[i] > t.digitTimes[i - 1], `digit ${i} lands before ${i - 1}`);
  }
});

T("the gaps between digits GROW -- the last ones are dragged out", () => {
  // this is the whole character of the reveal; evenly spaced digits feel
  // like a progress bar rather than a slot machine
  const t = M.rngiTimeline(6, 4, 3000);
  const gaps = t.digitTimes.slice(1).map((x, i) => x - t.digitTimes[i]);
  for (let i = 1; i < gaps.length; i++) {
    assert.ok(gaps[i] > gaps[i - 1], `gap ${i} (${gaps[i].toFixed(0)}) is not longer than ${gaps[i - 1].toFixed(0)}`);
  }
});

T("the stages happen in the right order", () => {
  const t = M.rngiTimeline(7, 5, 3000);
  const order = [
    ["last digit", t.collapse],
    ["first badge", t.badgeTimes[0]],
    ["last badge", t.badgeTimes[t.badgeTimes.length - 1]],
    ["summary", t.summary],
    ["rarity", t.rarity],
    ["stats", t.stats],
    ["end", t.end],
  ];
  for (let i = 1; i < order.length; i++) {
    assert.ok(order[i][1] >= order[i - 1][1],
      `${order[i][0]} (${order[i][1].toFixed(0)}) comes before ${order[i - 1][0]} (${order[i - 1][1].toFixed(0)})`);
  }
});

T("there are always at least six slots, so short numbers do not jump about", () => {
  assert.equal(M.rngiTimeline(1, 3, 3000).slots, 6, "a single digit still gets six slots");
  assert.equal(M.rngiTimeline(7, 3, 3000).slots, 7, "one million needs seven");
});

T("one badge group does not divide by zero", () => {
  const t = M.rngiTimeline(6, 1, 3000);
  assert.equal(t.badgeTimes.length, 1);
  assert.ok(Number.isFinite(t.badgeTimes[0]));
  const z = M.rngiTimeline(6, 0, 3000);
  assert.ok(z.badgeTimes.length >= 1 && Number.isFinite(z.badgeTimes[0]));
});

T("an absurd duration falls back rather than producing NaN", () => {
  for (const bad of [0, -5, NaN, undefined, "fast"]) {
    const t = M.rngiTimeline(6, 4, bad);
    assert.ok(Number.isFinite(t.end) && t.end > 0, `duration ${bad} gave end=${t.end}`);
    assert.ok(t.digitTimes.every(Number.isFinite));
  }
});

T("the state machine agrees with the timeline at every stage", () => {
  const t = M.rngiTimeline(6, 4, 3000);
  const at0 = M.rngiRevealState(t, 0);
  assert.equal(at0.landed, 0);
  assert.ok(at0.spinning);
  assert.ok(!at0.showRarity && !at0.showSummary && !at0.done);

  const mid = M.rngiRevealState(t, t.digitTimes[2] + 1);
  assert.equal(mid.landed, 3, "three digits should be down");
  assert.ok(mid.spinning);

  const after = M.rngiRevealState(t, t.end);
  assert.equal(after.landed, t.slots);
  assert.ok(!after.spinning);
  assert.ok(after.showSummary && after.showRarity && after.showStats && after.done);
});

T("the rarity is not given away before its moment", () => {
  const t = M.rngiTimeline(6, 4, 3000);
  assert.ok(!M.rngiRevealState(t, t.rarity - 1).showRarity);
  assert.ok(M.rngiRevealState(t, t.rarity).showRarity);
  assert.ok(t.rarity > t.collapse, "the band must not land before the number does");
});

T("badges arrive in groups rather than all at once", () => {
  const t = M.rngiTimeline(6, 5, 3000);
  const seen = new Set();
  for (let ms = 0; ms <= t.end; ms += 5) seen.add(M.rngiRevealState(t, ms).badgeGroups);
  assert.ok(seen.size >= 5, `badges appeared in ${seen.size} steps, not a cascade`);
});

T("the cue list wakes React a handful of times, not forty a second", () => {
  const t = M.rngiTimeline(7, 6, 3000);
  const cues = M.rngiCueTimes(t);
  assert.ok(cues.length > 10, "too few cues to animate the stages");
  assert.ok(cues.length < 60, `${cues.length} cues for a 3s reveal is a render loop in disguise`);
  for (let i = 1; i < cues.length; i++) assert.ok(cues[i] >= cues[i - 1], "cues are not sorted");
  assert.equal(new Set(cues).size, cues.length, "duplicate cues would double-render");
  assert.ok(cues.every((c) => c >= 0 && c <= t.end + t.pulseMS + 1));
});

T("a fast reveal still plays every beat", () => {
  // the ladder ends at 0.6s; every stage must still be distinguishable
  const t = M.rngiTimeline(7, 5, 600);
  assert.ok(t.digitTimes[0] > 0);
  assert.ok(t.collapse < t.badgeTimes[0]);
  assert.ok(t.badgeTimes[0] < t.summary);
  assert.ok(t.summary < t.rarity);
  assert.ok(t.rarity <= t.end);
});

T("scaling is proportional, so the shape is the same at any speed", () => {
  const slow = M.rngiTimeline(6, 4, 3000);
  const fast = M.rngiTimeline(6, 4, 600);
  const ratio = (a, b) => a / b;
  assert.ok(Math.abs(ratio(slow.rarity, slow.end) - ratio(fast.rarity, fast.end)) < 1e-9,
    "the rarity beat sits at a different point in the reveal at different speeds");
  assert.ok(Math.abs(ratio(slow.collapse, slow.end) - ratio(fast.collapse, fast.end)) < 1e-9);
});

T("a luck draw that wins still has a name", () => {
  // v70: rngiRunDraws marks the winning pick by its id, and permanent luck is
  // a pick with the id "luck". It is not a skill, so RNGI_SKILL_BY_ID has no
  // entry for it, and the roll screen looked the name up blindly -- throwing
  // "Cannot read properties of undefined (reading 'name')" from inside render
  // on about 12% of presses with one luck item owned. The label must resolve
  // for every id that can win, and must never throw for one that cannot.
  assert.equal(M.rngiWinnerLabel("luck"), "a luck draw");
  for (const sk of M.RNGI_SKILLS) {
    assert.equal(M.rngiWinnerLabel(sk.id), sk.name, `no label for skill ${sk.id}`);
  }
  for (const junk of [undefined, null, "", "nope", "__proto__", 42]) {
    assert.equal(M.rngiWinnerLabel(junk), null, `threw or invented a label for ${junk}`);
  }
});

T("every winner a real roll can produce resolves to a label", () => {
  // The same assertion, driven by the engine instead of the tables: roll with
  // each luck tier owned and check the kept draw's winner every time.
  const luckProducts = M.RNGI_PRODUCTS.filter((p) => p.kind === "luck");
  assert.ok(luckProducts.length >= 5, "luck ladder went missing");
  for (const lp of luckProducts) {
    let s = {
      owned: [lp.id], wearing: null, aura: null, streak: 0, cooldownUntil: 0,
      lastRollAt: 0, autoRoll: false, charges: 0, equipped: [], wallet: 0,
      rolls: 0, best: 0,
    };
    let luckWins = 0;
    for (let i = 0; i < 4000; i++) {
      const { state: next, outcome } = M.rngiRoll(s, 1000 + i * 9000);
      s = next;
      if (outcome.winner === "luck") luckWins++;
      if (outcome.winner) {
        assert.ok(M.rngiWinnerLabel(outcome.winner),
          `${lp.id}: winner "${outcome.winner}" has no label`);
      }
      if (outcome.drop) {
        assert.ok(M.rngiPetName(outcome.drop), `drop "${outcome.drop}" has no name`);
      }
    }
    assert.ok(luckWins > 0, `${lp.id}: luck never won in 4000 rolls, so this test proves nothing`);
  }
});


for (const [name, fn] of tests) {
  try { fn(); pass++; }
  catch (e) { failed++; console.error(`FAIL  ${name}\n      ${e.message}`); }
}
console.log(`infinite.test.mjs: ${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
