import React, { useState, useMemo, useEffect, useCallback } from "react";
import { sound } from "./sound.jsx";
import { pickRandom } from "./daily.jsx";
import { burnCaptions, chunkWords, codecSelfTest, encodeProbeClip, probeVideo } from "./captions.jsx";
import { markStage } from "./shell.jsx";


// Exposed deliberately: when an export fails on a device I cannot hold, the
// difference between "it broke" and a fix is being able to run these three
// from the address bar.
if (typeof window !== "undefined") {
  window.__tasksh = { burnCaptions, chunkWords, encodeProbeClip, probeVideo, codecSelfTest };
}

// ============================================================
// RNGDLE -- one number a day, scored against every other number
// that could have come up.
//
// The whole engine is offline and exact. 233 badge rules, 39 families, and
// an EP->percentile curve measured by sweeping all 1,000,001 possible rolls
// rather than sampled: every `count` below is the real figure, and the test
// suite re-derives them from the rules so a broken rule cannot pass quietly.
// ============================================================

const RNG_MAX = 1000000;

// ---- helpers ---------------------------------------------------------------
const rngDigits = (s) => [...s].map(Number);
const rngSumD = (s) => rngDigits(s).reduce((a, b) => a + b, 0);
const rngProdD = (s) => rngDigits(s).reduce((a, b) => a * b, 1);
const rngTally = (s) => { const c = {}; for (const ch of s) c[ch] = (c[ch] || 0) + 1; return c; };
const rngMaxRepeat = (s) => Math.max(...Object.values(rngTally(s)));
const rngDistinct = (s) => Object.keys(rngTally(s)).length;
const rngHas = (sub) => (n, s) => s.includes(sub);
const rngExact = (v) => (n, s) => s === v;
const rngAnyRun = (k) => (n, s) => { for (let i = 0; i + k <= s.length; i++) { let ok = true; for (let j = 1; j < k; j++) if (s[i + j] !== s[i]) { ok = false; break; } if (ok) return true; } return false; };
const rngEnds = (sub) => (n, s) => s.endsWith(sub);
const rngIsPal = (x) => { for (let i = 0, j = x.length - 1; i < j; i++, j--) if (x[i] !== x[j]) return false; return true; };

const rngPowerSet = (e) => { const out = new Set(); for (let b = 0; ; b++) { const v = Math.pow(b, e); if (v > RNG_MAX) break; out.add(v); } return out; };
const rngExpSet = (b) => { const out = new Set(); let v = 1; while (v <= RNG_MAX) { out.add(v); v *= b; } return out; };

const RNG_SQ = rngPowerSet(2), CUBES = rngPowerSet(3), P4 = rngPowerSet(4), P5 = rngPowerSet(5),
      P6 = rngPowerSet(6), P7 = rngPowerSet(7), P8 = rngPowerSet(8), P9 = rngPowerSet(9),
      P10 = rngPowerSet(10), P11 = rngPowerSet(11), P13 = rngPowerSet(13), P17 = rngPowerSet(17), P19 = rngPowerSet(19);
const RNG_P2 = rngExpSet(2), POW3 = rngExpSet(3), POW5 = rngExpSet(5), POW7 = rngExpSet(7);
const RNG_OURO = new Set([1, 4, 27, 256, 3125, 46656, 823543]);
const RNG_FACT = (() => { const o = new Set(); let v = 1, i = 1; o.add(1); while (v <= RNG_MAX) { v *= i; if (v <= RNG_MAX) o.add(v); i++; } return o; })();
const RNG_FIB = (() => { const o = new Set([0, 1]); let a = 0, b = 1; while (b <= RNG_MAX) { o.add(b); [a, b] = [b, a + b]; } return o; })();
const RNG_PRONIC = (() => { const o = new Set(); for (let i = 0; i * (i + 1) <= RNG_MAX; i++) o.add(i * (i + 1)); return o; })();
// 1 MB of sieve is not worth paying for at boot when most sessions never
// open the tool, so it is built on the first prime question and then kept.
function rngPrimes(n) {
  if (!rngPrimes.sieve) {
    const sieve = new Uint8Array(RNG_MAX + 1);
    sieve[0] = sieve[1] = 1;
    for (let i = 2; i * i <= RNG_MAX; i++) if (!sieve[i]) for (let j = i * i; j <= RNG_MAX; j += i) sieve[j] = 1;
    rngPrimes.sieve = sieve;
  }
  return n >= 2 && !rngPrimes.sieve[n];
}

// strict monotone helpers
const rngUp = (d) => d.length >= 2 && d.every((v, i) => i === 0 || v > d[i - 1]);
const rngDown = (d) => d.length >= 2 && d.every((v, i) => i === 0 || v < d[i - 1]);
const rngNonDec = (d) => d.every((v, i) => i === 0 || v >= d[i - 1]);
const rngNonInc = (d) => d.every((v, i) => i === 0 || v <= d[i - 1]);

// "rises to a peak then falls" with flats allowed (MESA) and strict (MOUNTAIN)
function rngUnimodal(d, dir, strict) {
  // dir=+1 -> up then down (peak); dir=-1 -> down then up (valley)
  if (d.length < 3) return false;
  const cmp = [];
  for (let i = 1; i < d.length; i++) {
    const diff = d[i] - d[i - 1];
    if (diff === 0) { if (strict) return false; cmp.push(0); }
    else cmp.push(diff > 0 ? 1 : -1);
  }
  const nz = cmp.filter((c) => c !== 0);
  if (nz.length < 2) return false;
  const first = dir, second = -dir;
  let i = 0;
  while (i < nz.length && nz[i] === first) i++;
  if (i === 0) return false;              // never went the first way
  const rest = nz.slice(i);
  if (rest.length === 0) return false;    // never turned
  return rest.every((c) => c === second);
}


// A part is valid when it has no leading zero ("0" alone is fine).
const rngOkPart = (p) => !(p.length > 1 && p[0] === "0");
// RNGdle requires at least one of the parts to be 2+ digits long, so
// "12" is not scored as 1 and 2 unless a longer token is involved.
const rngSomeLong = (parts) => parts.some((p) => p.length >= 2);

// every split of s into k valid parts, values consecutive when sorted.
// ordered===true  -> the parts run in order (ascending OR descending)
// ordered===false -> they do not
function rngSplitConsec(s, k, ordered) {
  const rec = (i, parts) => {
    if (parts.length === k - 1) {
      const tail = s.slice(i);
      if (!tail || !rngOkPart(tail)) return false;
      const all = [...parts, tail];
      if (!rngSomeLong(all)) return false;
      const nums = all.map(Number);
      const sorted = [...nums].sort((a, b) => a - b);
      for (let x = 1; x < sorted.length; x++) if (sorted[x] !== sorted[x - 1] + 1) return false;
      const inOrder = nums.every((v, x) => x === 0 || v > nums[x - 1]) ||
                      nums.every((v, x) => x === 0 || v < nums[x - 1]);
      if (ordered === true && !inOrder) return false;
      if (ordered === false && inOrder) return false;
      return true;
    }
    for (let j = i + 1; j <= s.length - (k - parts.length - 1); j++) {
      const p = s.slice(i, j);
      if (!rngOkPart(p)) continue;
      if (rec(j, [...parts, p])) return true;
    }
    return false;
  };
  return rec(0, []);
}

// k adjacent substrings that are consecutive integers, somewhere inside s
// (but not spanning the whole of it -- that is the "rngExact" badge's job)
function rngContainsConsec(s, k) {
  for (let o = 0; o < s.length; o++) {
    for (let t = 1; o + t <= s.length; t++) {
      const head = s.slice(o, o + t);
      if (!rngOkPart(head)) continue;
      for (const dir of [1, -1]) {
        let at = o + t;
        const toks = [head];
        let ok = true;
        for (let c = 1; c < k; c++) {
          const want = String(Number(head) + c * dir);
          if (at + want.length > s.length || s.slice(at, at + want.length) !== want) { ok = false; break; }
          toks.push(want);
          at += want.length;
        }
        if (ok && !(o === 0 && at === s.length) && rngSomeLong(toks)) return true;
      }
    }
  }
  return false;
}

// two substrings one apart in value that are nested or separated by a gap --
// touching ones are CONSEC_PAIR_ADJACENT's business, overlaps count as neither
function rngNearbyConsec(s) {
  const toks = [];
  for (let o = 0; o < s.length; o++) for (let t = 1; o + t <= s.length; t++) {
    const p = s.slice(o, o + t);
    if (rngOkPart(p)) toks.push({ v: Number(p), from: o, to: o + t, text: p });
  }
  for (let a = 0; a < toks.length; a++) for (let b = a + 1; b < toks.length; b++) {
    const x = toks[a], y = toks[b];
    if (Math.abs(x.v - y.v) !== 1) continue;
    if (!rngSomeLong([x.text, y.text])) continue;
    if (x.to === y.from || y.to === x.from) continue;
    const nested = (x.from <= y.from && y.to <= x.to) || (y.from <= x.from && x.to <= y.to);
    const apart = x.to < y.from || y.to < x.from;
    if (nested || apart) return true;
  }
  return false;
}

// two touching substrings that are consecutive integers
function rngAdjConsec(s) {
  for (let e = 0; e < s.length; e++) {
    for (let o = 1; e + o < s.length; o++) {
      const t = s.slice(e, e + o);
      if (!rngOkPart(t)) continue;
      const n = Number(t);
      for (const v of [n + 1, n - 1]) {
        if (v < 0) continue;
        const l = String(v);
        if (s.slice(e + o, e + o + l.length) !== l) continue;
        const u = e + o + l.length;
        if (!(e === 0 && u === s.length) && rngSomeLong([t, l])) return true;
      }
    }
  }
  return false;
}

// the whole number splits into two consecutive integers
function rngSplitTwo(s) {
  for (let e = 1; e < s.length; e++) {
    const a = s.slice(0, e), b = s.slice(e);
    if (!rngOkPart(a) || !rngOkPart(b) || !rngSomeLong([a, b])) continue;
    if (Math.abs(Number(a) - Number(b)) === 1) return true;
  }
  return false;
}

// insert one operator and an equals sign: a ? b = c
function rngEquation(s) {
  for (let e = 1; e < s.length - 1; e++) for (let o = e + 1; o < s.length; o++) {
    const parts = [s.slice(0, e), s.slice(e, o), s.slice(o)];
    if (parts.some((p) => !rngOkPart(p))) continue;
    const [a, b, c] = parts.map(Number);
    if (a === 0 || b === 0 || c === 0) continue;
    if (a + b === c || a - b === c || a * b === c || a / b === c) return true;
  }
  return false;
}

// splits into >=3 parts with a constant difference (not 0, +1 or -1) or a
// constant ratio. The +-1 exclusion is the game's: 123 is a sequence badge,
// not a progression one.
function rngProgression(s, kind) {
  const good = (nums) => {
    if (nums.length < 3) return false;
    if (kind === "arith") {
      const step = nums[1] - nums[0];
      if (step === 0 || step === 1 || step === -1) return false;
      return nums.every((v, i) => i === 0 || v - nums[i - 1] === step);
    }
    if (nums.some((v) => v <= 0) || nums[0] === nums[1]) return false;
    for (let i = 0; i + 2 < nums.length; i++) if (nums[i + 1] * nums[i + 1] !== nums[i] * nums[i + 2]) return false;
    return true;
  };
  const rec = (i, parts) => {
    if (i >= s.length) return good(parts.map(Number));
    for (let j = i + 1; j <= s.length; j++) {
      const p = s.slice(i, j);
      if (!rngOkPart(p)) continue;
      if (rec(j, [...parts, p])) return true;
    }
    return false;
  };
  return rec(0, []);
}

// sequence of k consecutive digits (ascending or descending) as a substring
const rngSeqRun = (k) => (n, s) => {
  for (let i = 0; i + k <= s.length; i++) {
    let up = true, down = true;
    for (let j = 1; j < k; j++) {
      if (+s[i + j] !== +s[i + j - 1] + 1) up = false;
      if (+s[i + j] !== +s[i + j - 1] - 1) down = false;
    }
    if (up || down) return true;
  }
  return false;
};

const rngParityRun = (n, s) => {
  for (let i = 0; i + 5 <= s.length; i++) {
    const w = s.slice(i, i + 5);
    if (w === "02468" || w === "13579" || w === "86420" || w === "97531") return true;
  }
  return false;
};

const RNG_STROBO = { "0": "0", "1": "1", "6": "9", "8": "8", "9": "6" };
const rngIsStrobo = (s) => {
  let out = "";
  for (let i = s.length - 1; i >= 0; i--) { const c = RNG_STROBO[s[i]]; if (c === undefined) return false; out += c; }
  return out === s;
};

// HILLS / DUNES: four or more turns' worth of alternating rises and falls.
// DUNES collapses flat stretches first; HILLS forbids them outright.
function rngHills(d, collapseFlats) {
  let v = d;
  if (collapseFlats) v = d.filter((x, i) => i === 0 || x !== d[i - 1]);
  else { for (let i = 1; i < v.length; i++) if (v[i] === v[i - 1]) return false; }
  if (v.length < 4) return false;
  for (let i = 2; i < v.length; i++) if ((v[i] - v[i - 1]) * (v[i - 1] - v[i - 2]) > 0) return false;
  return true;
}

// contiguous-run helpers
const rngContigRuns = (s) => { const r = []; let i = 0; while (i < s.length) { let j = i; while (j < s.length && s[j] === s[i]) j++; r.push({ ch: s[i], len: j - i, at: i }); i = j; } return r; };

const rngContigBoat = (s) => {
  const r = rngContigRuns(s);
  for (let i = 0; i + 1 < r.length; i++) {
    if (r[i].len >= 3 && r[i + 1].len >= 2) return true;
    if (r[i].len >= 2 && r[i + 1].len >= 3) return true;
  }
  return false;
};

const rngContigTwoPair = (s) => {
  for (let i = 0; i + 4 <= s.length; i++)
    if (s[i] === s[i + 1] && s[i + 2] === s[i + 3] && s[i] !== s[i + 2]) return true;
  return false;
};

const rngContigThreePair = (s) => {
  for (let i = 0; i + 6 <= s.length; i++) {
    const a = s[i], b = s[i + 2], c = s[i + 4];
    if (s[i + 1] === a && s[i + 3] === b && s[i + 5] === c && a !== b && b !== c && a !== c) return true;
  }
  return false;
};




const rngPalSub = (s, minLen) => {
  for (let L = minLen; L <= s.length; L++) for (let i = 0; i + L <= s.length; i++) if (rngIsPal(s.slice(i, i + L))) return true;
  return false;
};

const rngWindowRun = (s, minLen) => {
  for (let L = minLen; L <= s.length; L++) for (let i = 0; i + L <= s.length; i++) {
    const w = rngDigits(s.slice(i, i + L)).sort((a, b) => a - b);
    let ok = true;
    for (let k = 1; k < w.length; k++) if (w[k] !== w[k - 1] + 1) { ok = false; break; }
    if (ok) return true;
  }
  return false;
};

const rngEvenSpacing = (d, abs) => {
  if (d.length < 3) return false;
  if (!abs) { const step = d[1] - d[0]; return d.every((v, i) => i === 0 || v - d[i - 1] === step); }
  const step = Math.abs(d[1] - d[0]);
  return d.every((v, i) => i === 0 || Math.abs(v - d[i - 1]) === step);
};

const rngZipper = (s) => {
  if (s.length < 2) return false;
  if (rngDistinct(s) !== 2) return false;
  for (let i = 2; i < s.length; i++) if (s[i] !== s[i - 2]) return false;
  return s[0] !== s[1];
};


// ---- the table -------------------------------------------------------------
const RNG_RULES = {
  // --- counting / shape
  ONE_DIGIT: (n, s) => s.length === 1,
  TWO_DIGITS: (n, s) => s.length === 2,
  THREE_DIGITS: (n, s) => s.length === 3,
  FOUR_DIGITS: (n, s) => s.length === 4,
  FIVE_DIGITS: (n, s) => s.length === 5,
  SIX_DIGITS: (n, s) => s.length === 6,
  COLOSSAL: (n) => n > 999000,
  ONE_MILLION: (n) => n === 1000000,

  // --- single digits
  DIGIT_ZERO: rngExact("0"), DIGIT_ONE: rngExact("1"), DIGIT_TWO: rngExact("2"), DIGIT_THREE: rngExact("3"),
  DIGIT_FOUR: rngExact("4"), DIGIT_FIVE: rngExact("5"), DIGIT_SIX: rngExact("6"), DIGIT_SEVEN: rngExact("7"),
  DIGIT_EIGHT: rngExact("8"), DIGIT_NINE: rngExact("9"),

  // --- parity / divisibility
  EVEN: (n) => n % 2 === 0,
  ODD: (n) => n % 2 === 1,
  LUCKY_SEVEN_DIV: (n) => n > 0 && n % 7 === 0,
  ELEVEN: (n) => n > 0 && n % 11 === 0,
  DOZEN: (n) => n > 0 && n % 12 === 0,
  HARSHAD: (n, s) => { const d = rngSumD(s); return n > 0 && d > 0 && n % d === 0; },
  PRIME: (n) => rngPrimes(n),
  DIVISIBLE_BY_THREE: (n, s) => [...s].every((c) => +c % 3 === 0),

  // --- digit counts
  HYDROGEN: (n, s) => rngTally(s)["1"] === 1,
  HELIUM: (n, s) => rngTally(s)["2"] === 1,
  LITHIUM: (n, s) => rngTally(s)["3"] === 1,
  BERYLLIUM: (n, s) => rngTally(s)["4"] === 1,
  BORON: (n, s) => rngTally(s)["5"] === 1,
  CARBON: (n, s) => rngTally(s)["6"] === 1,
  NITROGEN: (n, s) => rngTally(s)["7"] === 1,
  OXYGEN: (n, s) => rngTally(s)["8"] === 1,
  FLUORINE: (n, s) => rngTally(s)["9"] === 1,
  GHOST: (n, s) => rngTally(s)["0"] === 1,

  // --- composition
  VOID: (n, s) => !s.includes("0"),
  DEEP_VOID: rngHas("00"),
  DEEP_VOID_THREE: rngHas("000"),
  DEEP_VOID_FOUR: rngHas("0000"),
  DEEP_VOID_FIVE: rngHas("00000"),
  CLEAN: rngEnds("0"),
  SEMI_CLEAN: rngEnds("5"),
  CENTURY: rngEnds("00"),
  SEMI_CENTURY: rngEnds("50"),
  QUARTER_CENTURY: rngEnds("25"),
  THREE_QUARTER_CENTURY: rngEnds("75"),
  MILLENNIUM: rngEnds("000"),
  SEMI_MILLENNIUM: rngEnds("500"),
  EPOCH: rngEnds("0000"),
  SEMI_EPOCH: rngEnds("5000"),
  EON: rngEnds("00000"),
  SEMI_EON: rngEnds("50000"),
  DOUBLE_NINE: rngEnds("99"),
  TRIPLE_NINE: rngEnds("999"),
  QUAD_NINE: rngEnds("9999"),
  QUINT_NINE: rngEnds("99999"),

  HETEROGENEOUS: (n, s) => rngDistinct(s) === s.length,
  HOMOGENEOUS: (n, s) => s.length >= 2 && rngDistinct(s) === 1,
  DUALITY: (n, s) => rngDistinct(s) === 2,
  TRINITY: (n, s) => rngDistinct(s) === 3,
  QUARTET: (n, s) => rngDistinct(s) === 4,
  BINARY_SOUL: (n, s) => [...s].every((c) => c === "0" || c === "1"),
  LOW_BALL: (n, s) => [...s].every((c) => +c <= 4),
  HIGH_ROLLER: (n, s) => [...s].every((c) => +c >= 5),
  FLUSH: (n, s) => [...s].every((c) => +c % 2 === 0) || [...s].every((c) => +c % 2 === 1),
  ALTERNATOR: (n, s) => s.length >= 2 && [...s].every((c, i) => i === 0 || (+c % 2) !== (+s[i - 1] % 2)),
  NEIGHBORS: (n, s) => { for (let i = 1; i < s.length; i++) if (Math.abs(+s[i] - +s[i - 1]) === 1) return true; return false; },

  // --- sums
  BLACKJACK: (n, s) => rngSumD(s) === 21,
  FEATHER: (n, s) => rngSumD(s) < 15,
  HEAVY: (n, s) => rngSumD(s) > 45,
  BALANCED: (n, s) => s.length % 2 === 0 && rngSumD(s.slice(0, s.length / 2)) === rngSumD(s.slice(s.length / 2)),
  SPY: (n, s) => n !== 1 && n !== 2 && rngSumD(s) === rngProdD(s),
  EQUATION: (n, s) => rngEquation(s),

  // --- ends
  LIFTOFF: (n, s) => +s[0] > +s[s.length - 1],
  GROUNDED: (n, s) => +s[0] < +s[s.length - 1],
  EQUILIBRIUM: (n, s) => s.length >= 2 && s[0] === s[s.length - 1],
  SANDWICH: (n, s) => s.length >= 2 && s[0] === s[s.length - 1] && rngDistinct(s) > 1,
  GAP_ONE: (n, s) => Math.abs(+s[0] - +s[s.length - 1]) === 1,
  BOOKENDS: (n, s) => s.length >= 4 && s.slice(0, 2) === s.slice(-2),
  MIRROR_BOOKENDS: (n, s) => s.length >= 4 && s[0] === s[s.length - 1] && s[1] === s[s.length - 2],
  PAIRED_BOOKENDS: (n, s) => s.length >= 4 && s[0] === s[1] && s[s.length - 1] === s[s.length - 2] && s[0] !== s[s.length - 1],

  // --- of a kind / pairs
  PAIR: (n, s) => rngMaxRepeat(s) >= 2,
  TWO_PAIR: (n, s) => Object.values(rngTally(s)).filter((c) => c >= 2).length >= 2,
  THREE_PAIR: (n, s) => Object.values(rngTally(s)).filter((c) => c >= 2).length >= 3,
  TRIPS: (n, s) => Object.values(rngTally(s)).some((c) => c === 3),
  QUADS: (n, s) => rngMaxRepeat(s) >= 4,
  FIVE_OF_A_KIND: (n, s) => rngMaxRepeat(s) >= 5,
  BOAT: (n, s) => { const v = Object.values(rngTally(s)).sort((a, b) => b - a); return v[0] >= 3 && v[1] >= 2; },
  SNAKE_EYES: (n, s) => { const t = rngTally(s); return t["1"] === 2 && Object.entries(t).every(([k, c]) => k === "1" || c < 2); },
  CONTIGUOUS_PAIR: rngAnyRun(2),
  CONTIGUOUS_TRIPS: rngAnyRun(3),
  CONTIGUOUS_QUADS: rngAnyRun(4),
  CONTIGUOUS_FIVES: rngAnyRun(5),
  CONTIGUOUS_SIXES: rngAnyRun(6),
  CONTIGUOUS_TWO_PAIR: (n, s) => rngContigTwoPair(s),
  CONTIGUOUS_THREE_PAIR: (n, s) => rngContigThreePair(s),
  CONTIGUOUS_BOAT: (n, s) => rngContigBoat(s),
  FRAMED_PAIR: (n, s) => s.length === 4 && s[1] === s[2] && s[1] !== s[0] && s[1] !== s[3],
  FRAMED_TRIPLE: (n, s) => s.length === 5 && s[1] === s[2] && s[2] === s[3] && s[1] !== s[0] && s[1] !== s[4],
  FRAMED_QUAD: (n, s) => s.length === 6 && s[1] === s[2] && s[2] === s[3] && s[3] === s[4] && s[1] !== s[0] && s[1] !== s[5],
  FRAMED_DOUBLE: (n, s) => s.length === 6 && s[1] === s[2] && s[3] === s[4] && s[1] !== s[3] && s[0] !== s[1] && s[5] !== s[4],
  FIREFLY: (n, s) => { if (s.length < 4) return false; const v = Object.values(rngTally(s)); return v.length === 2 && v.includes(1); },

  // --- monotone / shape
  STEPS: (n, s) => s.length >= 2 && rngNonDec(rngDigits(s)) && rngDistinct(s) > 1,
  SLOPES: (n, s) => s.length >= 2 && rngNonInc(rngDigits(s)) && rngDistinct(s) > 1,
  ASCENSION: (n, s) => rngUp(rngDigits(s)),
  DECAY: (n, s) => rngDown(rngDigits(s)),
  MOUNTAIN: (n, s) => rngUnimodal(rngDigits(s), 1, true),
  VALLEY: (n, s) => rngUnimodal(rngDigits(s), -1, true),
  MESA: (n, s) => rngUnimodal(rngDigits(s), 1, false),
  CANYON: (n, s) => rngUnimodal(rngDigits(s), -1, false),
  HILLS: (n, s) => rngHills(rngDigits(s), false),
  DUNES: (n, s) => rngHills(rngDigits(s), true),
  TURTLE: (n, s) => s.length >= 2 && rngDigits(s).every((v, i) => i === 0 || Math.abs(v - rngDigits(s)[i - 1]) <= 1),
  CASCADE: (n, s) => s.length >= 2 && rngDigits(s).every((v, i) => i === 0 || v === +s[i - 1] + 1),
  WATERFALL: (n, s) => s.length >= 2 && rngDigits(s).every((v, i) => i === 0 || v === +s[i - 1] - 1),
  ZIPPER: (n, s) => rngZipper(s),
  EVEN_SPACING: (n, s) => rngEvenSpacing(rngDigits(s), false),
  EVEN_SPACING_ABS: (n, s) => rngEvenSpacing(rngDigits(s), true),
  HOPSCOTCH: (n, s) => { if (s.length < 3 || rngDistinct(s) < 2) return false; for (let o = 0; o + 3 <= s.length; o++) { if (s[o] !== s[o + 2]) continue; if (!((o + 4 < s.length && s[o + 4] === s[o]) || (o >= 2 && s[o - 2] === s[o]))) return true; } return false; },
  DOUBLE_HOP: (n, s) => { if (s.length < 5 || rngDistinct(s) < 2) return false; for (let o = 0; o + 5 <= s.length; o++) if (s[o + 2] === s[o] && s[o + 4] === s[o]) return true; return false; },

  // --- sequences
  SEQUENCE_3: rngSeqRun(3),
  SEQUENCE_4: rngSeqRun(4),
  SEQUENCE_6: rngSeqRun(6),
  STRAIGHT: rngSeqRun(5),
  ROYAL_FLUSH: rngHas("56789"),
  STRAIGHT_FLUSH: rngParityRun,
  MINI_SCRAMBLE: (n, s) => rngWindowRun(s, 3),
  SCRAMBLE: (n, s) => { const d = rngDigits(s).sort((a, b) => a - b); if (d.length < 2) return false; for (let i = 1; i < d.length; i++) if (d[i] !== d[i - 1] + 1) return false; return true; },
  ARITHMETIC: (n, s) => rngProgression(s, "arith"),
  GEOMETRIC: (n, s) => rngProgression(s, "geom"),

  // --- consecutive integers
  CONSEC_PAIR_EXACT: (n, s) => rngSplitTwo(s),
  CONSEC_PAIR_ADJACENT: (n, s) => rngAdjConsec(s),
  CONSEC_PAIR_NEARBY: (n, s) => rngNearbyConsec(s),
  CONSEC_TRIPLE_EXACT: (n, s) => rngSplitConsec(s, 3, true),
  CONSEC_TRIPLE_SCRAMBLED: (n, s) => rngSplitConsec(s, 3, false),
  CONSEC_TRIPLE_CONTAINS: (n, s) => rngContainsConsec(s, 3),
  CONSEC_QUAD_EXACT: (n, s) => rngSplitConsec(s, 4, true),
  CONSEC_QUAD_SCRAMBLED: (n, s) => rngSplitConsec(s, 4, false),
  CONSEC_QUAD_CONTAINS: (n, s) => rngContainsConsec(s, 4),

  // --- mirrors / repeats
  PALINDROME: (n, s) => rngIsPal(s),
  POCKET_MIRROR: (n, s) => rngPalSub(s, 4),
  STROBOGRAMMATIC: (n, s) => rngIsStrobo(s),
  ECHO: (n, s) => s.length % 2 === 0 && s.slice(0, s.length / 2) === s.slice(s.length / 2),
  RHYME: (n, s) => { if (s.length < 4) return false; for (let L = 2; L <= Math.floor(s.length / 2); L++) for (let i = 0; i + L <= s.length; i++) if (s.indexOf(s.slice(i, i + L), i + L) !== -1) return true; return false; },
  MINI_ECHO: (n, s) => { for (let i = 0; i + 4 <= s.length; i++) if (s.slice(i, i + 2) === s.slice(i + 2, i + 4)) return true; return false; },

  // --- powers
  SQUARE: (n) => RNG_SQ.has(n),
  CUBE: (n) => CUBES.has(n),
  FOURTH_POWER: (n) => P4.has(n),
  FIFTH_POWER: (n) => P5.has(n),
  SIXTH_POWER: (n) => P6.has(n),
  SEVENTH_POWER: (n) => P7.has(n),
  EIGHTH_POWER: (n) => P8.has(n),
  NINTH_POWER: (n) => P9.has(n),
  TENTH_POWER: (n) => P10.has(n),
  ELEVENTH_POWER: (n) => P11.has(n),
  THIRTEENTH_POWER: (n) => P13.has(n),
  SEVENTEENTH_POWER: (n) => P17.has(n),
  NINETEENTH_POWER: (n) => P19.has(n),
  POWER_OF_TWO: (n) => RNG_P2.has(n),
  POWER_OF_THREE: (n) => POW3.has(n),
  POWER_OF_FIVE: (n) => POW5.has(n),
  POWER_OF_SEVEN: (n) => POW7.has(n),
  OUROBOROS: (n) => RNG_OURO.has(n),
  FACTORIAL: (n) => RNG_FACT.has(n),
  FIBONACCI: (n) => RNG_FIB.has(n),
  PRONIC: (n) => RNG_PRONIC.has(n),

  // --- culture
  LUCKY_7: rngHas("7"),
  JACKPOT: rngHas("777"),
  JACKPOT_FOUR: rngHas("7777"),
  JACKPOT_FIVE: rngHas("77777"),
  JACKPOT_SIX: rngHas("777777"),
  JACKPOT_EXACT: rngExact("777"),
  DEVIL: rngHas("666"),
  DEVIL_EXACT: rngExact("666"),
  INFERNAL: rngExact("666666"),
  NICE: rngHas("69"),
  VERY_NICE: rngHas("6969"),
  NICE_EXACT: rngExact("69"),
  VERY_VERY_NICE: rngExact("696969"),
  MEANING: rngHas("42"),
  DEEPER_MEANING: rngHas("4242"),
  MEANING_EXACT: rngExact("42"),
  UNIVERSAL_ANSWER: rngExact("424242"),
  BOTANIST: rngHas("420"),
  BOTANIST_EXACT: rngExact("420"),
  HOTBOX: rngExact("420420"),
  LEET: rngHas("1337"),
  LEET_EXACT: rngExact("1337"),
  SIXTY_SEVEN: rngHas("67"),
  SIXTY_SEVEN_DOUBLE: rngHas("6767"),
  SIXTY_SEVEN_EXACT: rngExact("67"),
  BRAINROT: rngExact("676767"),
  EIGHTY_SIX: rngHas("86"),
  EIGHTY_SIX_EXACT: rngExact("86"),
  BIG_BROTHER: rngHas("1984"),
  BIG_BROTHER_EXACT: rngExact("1984"),
  ERROR: rngHas("404"),
  ERROR_EXACT: rngExact("404"),
  ORIENTATION: rngHas("101"),
  ORIENTATION_EXACT: rngExact("101"),
  EMERGENCY: rngHas("911"),
  EMERGENCY_EXACT: rngExact("911"),
  MAYDAY: rngExact("911911"),
  CALENDAR: rngHas("365"),
  CALENDAR_EXACT: rngExact("365"),
  GROUNDHOG_DAY: rngExact("365365"),
  ALWAYS: (n, s) => s === "247365" || s === "365247",
  SECRET_AGENT: rngHas("007"),
  HELL: rngHas("7734"),
  EXACT_HELL: rngExact("7734"),
  HELLO: rngHas("07734"),
  BOOB_8008: rngHas("8008"),
  BOOB_58008: rngHas("58008"),
  BOOB_80085: rngHas("80085"),
  EXACT_BOOB: (n, s) => s === "8008" || s === "58008",
  EXACT_BOOB_80085: rngExact("80085"),
  ULTIMEME: (n, s) => s.includes("69") && s.includes("420"),
  ULTIMEME_EXACT: (n, s) => s === "69420" || s === "42069",
  FOOTBALL_17776: rngExact("17776"),
  FULL_DAY: rngExact("86400"),

  // --- constants
  PI: (n, s) => ["314", "3141", "31415", "314159"].includes(s),
  PI_CONTAINS_3: rngHas("314"),
  PI_CONTAINS_4: rngHas("3141"),
  PI_CONTAINS_5: rngHas("31415"),
  E: (n, s) => ["271", "2718", "27182", "271828"].includes(s),
  E_CONTAINS_3: rngHas("271"),
  E_CONTAINS_4: rngHas("2718"),
  E_CONTAINS_5: rngHas("27182"),
  TAU: (n, s) => ["6283", "62831", "628318"].includes(s),
  TAU_SLICE_4: rngHas("6283"),
  TAU_SLICE_5: rngHas("62831"),
  GOLDEN_RATIO: (n, s) => ["1618", "16180", "161803"].includes(s),
};

/** The 233 badge definitions, rarest first.
 *  [id, label, emoji, tier, ep, count, family, rule-in-words]
 *  `count` is how many of the 1,000,001 possible rolls earn it -- measured by
 *  sweeping the whole range, not estimated. EP is the game's own price and
 *  works out to roughly 100 EP per roll whatever the badge, so a Mythic is
 *  not better value than a Common, only rarer.
 */
const RNG_BADGE_ROWS = [
  ["BIG_BROTHER_EXACT","Orwellian","👁️","m",100000100,1,"BIG_BROTHER","exactly \"1984\""],
  ["BOTANIST_EXACT","Exact Botanist","🌿","m",100000100,1,"BOTANIST","exactly \"420\""],
  ["BRAINROT","Brainrot","🫠","m",100000100,1,"SIXTY_SEVEN","exactly \"676767\""],
  ["CALENDAR_EXACT","Exact Calendar","📅","m",100000100,1,"CALENDAR","exactly \"365\""],
  ["DEVIL_EXACT","Exact Devil","😈","m",100000100,1,"DEVIL","exactly \"666\""],
  ["DIGIT_EIGHT","Eight","8️⃣","m",100000100,1,"SINGLE_DIGIT","the number eight"],
  ["DIGIT_FIVE","Five","5️⃣","m",100000100,1,"SINGLE_DIGIT","the number five"],
  ["DIGIT_FOUR","Four","4️⃣","m",100000100,1,"SINGLE_DIGIT","the number four"],
  ["DIGIT_NINE","Nine","9️⃣","m",100000100,1,"SINGLE_DIGIT","the number nine"],
  ["DIGIT_ONE","One","1️⃣","m",100000100,1,"SINGLE_DIGIT","the number one"],
  ["DIGIT_SEVEN","Seven","7️⃣","m",100000100,1,"SINGLE_DIGIT","the number seven"],
  ["DIGIT_SIX","Six","6️⃣","m",100000100,1,"SINGLE_DIGIT","the number six"],
  ["DIGIT_THREE","Three","3️⃣","m",100000100,1,"SINGLE_DIGIT","the number three"],
  ["DIGIT_TWO","Two","2️⃣","m",100000100,1,"SINGLE_DIGIT","the number two"],
  ["DIGIT_ZERO","Zero","0️⃣","m",100000100,1,"SINGLE_DIGIT","the number zero"],
  ["EIGHTY_SIX_EXACT","Exact Eighty-Six","🍽️","m",100000100,1,"EIGHTY_SIX","exactly \"86\""],
  ["EMERGENCY_EXACT","Exact Emergency","🚑","m",100000100,1,"EMERGENCY","exactly \"911\""],
  ["ERROR_EXACT","Not Found","🚫","m",100000100,1,"ERROR","exactly \"404\""],
  ["EXACT_BOOB_80085","Exact 80085","💎","m",100000100,1,"BOOB","exactly \"80085\""],
  ["EXACT_HELL","Exact Hell","👹","m",100000100,1,"HELL","exactly \"7734\""],
  ["FOOTBALL_17776","17776","🏈","m",100000100,1,"","exactly \"17776\""],
  ["FULL_DAY","Full Day","⏳","m",100000100,1,"","exactly \"86400\", the number of seconds in a day"],
  ["GROUNDHOG_DAY","Groundhog Day","📅","m",100000100,1,"CALENDAR","exactly \"365365\""],
  ["HOTBOX","Hotbox","🌿","m",100000100,1,"BOTANIST","exactly \"420420\""],
  ["INFERNAL","Infernal","🔱","m",100000100,1,"DEVIL","exactly \"666666\""],
  ["JACKPOT_EXACT","Exact Jackpot","💰","m",100000100,1,"JACKPOT","exactly \"777\""],
  ["JACKPOT_SIX","Jackpot Six","🏦","m",100000100,1,"JACKPOT","contains six 7s in a row"],
  ["LEET_EXACT","Exact Leet","💻","m",100000100,1,"LEET","exactly \"1337\""],
  ["MAYDAY","Mayday","🚑","m",100000100,1,"EMERGENCY","exactly \"911911\""],
  ["MEANING_EXACT","Exact Meaning","🌌","m",100000100,1,"BOTANIST","exactly \"42\""],
  ["NICE_EXACT","Exact Nice","😏","m",100000100,1,"NICE","exactly \"69\""],
  ["ONE_MILLION","One Million","🐐","m",100000100,1,"","the number one million"],
  ["ORIENTATION_EXACT","Exact Orientation","🧭","m",100000100,1,"ORIENTATION","exactly \"101\""],
  ["SIXTY_SEVEN_EXACT","Exact Six-Seven","🫠","m",100000100,1,"SIXTY_SEVEN","exactly \"67\""],
  ["UNIVERSAL_ANSWER","Universal Answer","🌌","m",100000100,1,"MEANING","exactly \"424242\""],
  ["VERY_VERY_NICE","Very Very Nice","😏","m",100000100,1,"NICE","exactly \"696969\""],
  ["ALWAYS","Always","♾️","m",50000050,2,"CALENDAR","exactly \"247365\" or \"365247\" (24/7, 365)"],
  ["EXACT_BOOB","Exact Boob","🍈","m",50000050,2,"BOOB","exactly \"8008\" or \"58008\""],
  ["ULTIMEME_EXACT","Funny Number","😂","m",50000050,2,"ULTIMEME","exactly \"69420\" or \"42069\""],
  ["GOLDEN_RATIO","Golden Ratio","🐚","m",33333367,3,"","exactly φ (1618, 16180, or 161803)"],
  ["NINETEENTH_POWER","19th Power","🌑","m",33333367,3,"POWER","a perfect nineteenth power (n¹⁹)"],
  ["SEVENTEENTH_POWER","17th Power","🧙","m",33333367,3,"POWER","a perfect seventeenth power (n¹⁷)"],
  ["TAU","Tau","🌀","m",33333367,3,"TAU","exactly τ (6283, 62831, or 628318)"],
  ["THIRTEENTH_POWER","13th Power","💀","m",33333367,3,"POWER","a perfect thirteenth power (n¹³)"],
  ["CONSEC_QUAD_EXACT","4 Consecutive Numbers","⛓️","m",25000025,4,"CONSECUTIVE","the entire number splits into four consecutive integers in order"],
  ["E","Euler's Number","📈","m",25000025,4,"E","the number e (271, 2718, 27182, or 271828)"],
  ["ELEVENTH_POWER","11th Power","🕚","m",25000025,4,"POWER","a perfect eleventh power (n¹¹)"],
  ["PI","Pi","🥧","m",25000025,4,"PI","exactly π (314, 3141, 31415, or 314159)"],
  ["TENTH_POWER","10th Power","🔟","m",25000025,4,"POWER","a perfect tenth power (n¹⁰)"],
  ["NINTH_POWER","9th Power","☁️","m",20000020,5,"POWER","a perfect ninth power (n⁹)"],
  ["EIGHTH_POWER","8th Power","🎱","m",16666683,6,"POWER","a perfect eighth power (n⁸)"],
  ["OUROBOROS","Ouroboros","🐍","m",14285729,7,"POWER","a number raised to itself: nⁿ (1¹, 2², ... 7⁷)"],
  ["POWER_OF_SEVEN","Power of Seven","7️⃣","m",12500013,8,"","a power of 7 (7ⁿ)"],
  ["SEVENTH_POWER","7th Power","🌈","m",12500013,8,"POWER","a perfect seventh power (n⁷)"],
  ["FACTORIAL","Factorial","❗","m",11111122,9,"","a factorial number (n!)"],
  ["HELLO","Hello","👋","m",11111122,9,"","contains \"07734\" (spells HELLO upside-down)"],
  ["POWER_OF_FIVE","Power of Five","5️⃣","m",11111122,9,"","a power of 5 (5ⁿ)"],
  ["SEQUENCE_6","Sequence (6)","🔢","m",11111122,9,"PROGRESSION","contains a sequence of 6 consecutive digits"],
  ["CONTIGUOUS_SIXES","Contiguous Sixes","➖➖➖➖","m",10000010,10,"CONTIGUOUS_RUN","six identical consecutive digits"],
  ["DEEP_VOID_FIVE","Deep Void (5)","⚫","m",10000010,10,"VOID_DEPTH","contains \"00000\""],
  ["EON","Eon","🗿","m",10000010,10,"VOID_DEPTH","ends in five zeros"],
  ["ONE_DIGIT","Single Digit","☝️","m",10000010,10,"SINGLE_DIGIT","has exactly one digit"],
  ["QUINT_NINE","Quint Nine","🥳","m",10000010,10,"NINE_ENDING","ends in 99999"],
  ["SEMI_EON","Semi-Eon","🦴","m",10000010,10,"VOID_DEPTH","ends in \"50000\""],
  ["SIXTH_POWER","6th Power","🎲","a",9090918,11,"POWER","a perfect sixth power (n⁶)"],
  ["POWER_OF_THREE","Power of Three","🔺","a",7692315,13,"","a power of 3 (3ⁿ)"],
  ["FIFTH_POWER","5th Power","🖐️","a",6250006,16,"POWER","a perfect fifth power (n⁵)"],
  ["JACKPOT_FIVE","Jackpot Five","💰💰💰","a",5263163,19,"JACKPOT","contains five 7s in a row"],
  ["BOOB_58008","58008","🔠","a",5000005,20,"BOOB","contains \"58008\" (spells BOOBS upside-down)"],
  ["BOOB_80085","80085","🅱️","a",5000005,20,"BOOB","contains \"80085\" (spells BOOBS)"],
  ["E_CONTAINS_5","E Slice (5)","📈","a",5000005,20,"E","contains \"27182\""],
  ["PI_CONTAINS_5","Pi Slice (5)","🥧","a",5000005,20,"PI","contains \"31415\""],
  ["POWER_OF_TWO","Power of Two","💾","a",5000005,20,"","a power of 2 (2ⁿ)"],
  ["ROYAL_FLUSH","Royal Flush","👑","a",5000005,20,"STRAIGHT","contains 56789 — the highest possible straight"],
  ["TAU_SLICE_5","Tau Slice (5)","🌀","a",5000005,20,"TAU","contains \"62831\""],
  ["CASCADE","Cascade","🌊","a",3333337,30,"PROGRESSION","every digit increases by exactly 1 from the previous"],
  ["FIBONACCI","Fibonacci Number","🐚","a",3333337,30,"","part of the golden ratio sequence found in nature"],
  ["FOURTH_POWER","4th Power","📦","a",3125003,32,"POWER","a perfect fourth power (n⁴)"],
  ["WATERFALL","Waterfall","🚿","a",2857146,35,"PROGRESSION","every digit decreases by exactly 1 from the previous"],
  ["CONSEC_QUAD_CONTAINS","4 Consecutive Numbers (Contains)","🔗","a",2631582,38,"CONSECUTIVE","contains four adjacent consecutive integers"],
  ["CONSEC_QUAD_SCRAMBLED","4 Consecutive Numbers (Scrambled)","🔀","a",2272730,44,"CONSECUTIVE","the entire number splits into four consecutive integers, but not in order"],
  ["HOMOGENEOUS","Homogeneous","🥛","a",2222224,45,"","all digits are the same"],
  ["ULTIMEME","Funny Numbers","😂","a",1666668,60,"ULTIMEME","contains both \"69\" and \"420\""],
  ["BINARY_SOUL","Binary Soul","🤖","a",1538463,65,"","only 0s and 1s"],
  ["STRAIGHT_FLUSH","Straight Flush","🃏","a",1449277,69,"STRAIGHT","contains 5 consecutive same-parity digits (02468, 13579, or their reverse)"],
  ["TWO_DIGITS","Two Digits","✌️","a",1111112,90,"","has exactly two digits"],
  ["SPY","Spy Number","🕵️","a",1030929,97,"","the sum of its digits equals the product of its digits"],
  ["EPOCH","Epoch","🏛️","a",1000001,100,"VOID_DEPTH","ends in four zeros"],
  ["QUAD_NINE","Quad Nine","🎊","a",1000001,100,"NINE_ENDING","ends in 9999"],
  ["SEMI_EPOCH","Semi-Epoch","⌛","a",1000001,100,"VOID_DEPTH","ends in \"5000\""],
  ["CUBE","3rd Power","🧊","e",990100,101,"POWER","a perfect cube (n³)"],
  ["EVEN_SPACING","Even Spacing","📏","e",862070,116,"PROGRESSION","all digits are evenly spaced in an arithmetic sequence"],
  ["CONSEC_TRIPLE_EXACT","3 Consecutive Numbers","⛓️","e",555556,180,"CONSECUTIVE","the entire number splits into three consecutive integers in order"],
  ["CONTIGUOUS_FIVES","Contiguous Fives","➖➖➖","e",552487,181,"CONTIGUOUS_RUN","five identical consecutive digits"],
  ["DEEP_VOID_FOUR","Deep Void (4)","🌌","e",552487,181,"VOID_DEPTH","contains \"0000\""],
  ["STROBOGRAMMATIC","Strobogrammatic","🙃","e",502513,199,"","looks the same when rotated 180 degrees"],
  ["STRAIGHT","Straight","📏","e",454546,220,"STRAIGHT","contains a sequence of 5 consecutive digits (ascending or descending)"],
  ["JACKPOT_FOUR","Jackpot Four","💰💰","e",357143,280,"JACKPOT","contains four 7s in a row"],
  ["DEEPER_MEANING","Deeper Meaning","🌌","e",334448,299,"MEANING","contains \"4242\""],
  ["SIXTY_SEVEN_DOUBLE","6767","🫠","e",334448,299,"SIXTY_SEVEN","contains \"6767\""],
  ["VERY_NICE","Very Nice","🥵","e",334448,299,"NICE","contains \"6969\""],
  ["BIG_BROTHER","Big Brother","👁️","e",333334,300,"BIG_BROTHER","contains \"1984\""],
  ["BOOB_8008","8008","🔢","e",333334,300,"BOOB","contains \"8008\" (spells BOOB upside-down)"],
  ["E_CONTAINS_4","E Slice (4)","📈","e",333334,300,"E","contains \"2718\""],
  ["HELL","Hell","🔥","e",333334,300,"HELL","contains \"7734\" (spells HELL upside-down)"],
  ["LEET","Leet","💻","e",333334,300,"LEET","contains \"1337\""],
  ["PI_CONTAINS_4","Pi Slice (4)","🥧","e",333334,300,"PI","contains \"3141\""],
  ["TAU_SLICE_4","Tau Slice (4)","🌀","e",333334,300,"TAU","contains \"6283\""],
  ["CONSEC_TRIPLE_SCRAMBLED","3 Consecutive Numbers (Scrambled)","🔀","e",277778,360,"CONSECUTIVE","the entire number splits into three consecutive integers, but not in order"],
  ["ZIPPER","Zipper","🤐","e",246914,405,"","two digits alternating perfectly"],
  ["ASCENSION","Ascension","📈","e",219298,456,"MONOTONIC","every digit is strictly larger than the previous"],
  ["GEOMETRIC","Crescendo","🔊","e",208334,480,"PROGRESSION","splits into three or more numbers with a constant ratio"],
  ["FIVE_OF_A_KIND","Five of a Kind","🃏","e",198020,505,"OF_A_KIND","contains five identical digits"],
  ["CONSEC_TRIPLE_CONTAINS","3 Consecutive Numbers (Contains)","🔗","e",157978,633,"CONSECUTIVE","contains three adjacent consecutive integers"],
  ["CONTIGUOUS_THREE_PAIR","Contiguous Three Pair","👨‍👩‍👧‍👦👯","e",154321,648,"PAIRS","contains three adjacent contiguous pairs"],
  ["FRAMED_PAIR","Framed Pair","🖼️","e",137174,729,"PAIRS","a 4-digit number where the middle two digits match each other but differ from both end digits"],
  ["FRAMED_QUAD","Framed Quad","🪟","e",137174,729,"OF_A_KIND","four of a kind in the middle, bookended by different digits"],
  ["FRAMED_TRIPLE","Framed Triple","🖼️🖼️","e",137174,729,"OF_A_KIND","a triple in the middle, bookended by different digits"],
  ["DECAY","Decay","📉","e",119474,837,"MONOTONIC","every digit is strictly smaller than the previous"],
  ["THREE_DIGITS","Three Digits","🤟","e",111111,900,"","has exactly three digits"],
  ["ECHO","Echo","📣","e",100100,999,"","the first half repeats as the second half"],
  ["COLOSSAL","Colossal","🪨","e",100000,1000,"","a number greater than 999,000"],
  ["MILLENNIUM","Millennium","🗓️","e",100000,1000,"VOID_DEPTH","ends in triple zeros"],
  ["PRONIC","Pronic Number","🧮","e",100000,1000,"","the product of two consecutive integers (n * n+1)"],
  ["SEMI_MILLENNIUM","Semi-Millennium","📜","e",100000,1000,"VOID_DEPTH","ends in \"500\""],
  ["TRIPLE_NINE","Triple Nine","🎉","e",100000,1000,"NINE_ENDING","ends in 999"],
  ["SQUARE","2nd Power","🟦","r",99900,1001,"POWER","a perfect square (n²)"],
  ["EVEN_SPACING_ABS","Even Spacing (Absolute)","📐","r",90992,1099,"PROGRESSION","all digits have the same absolute spacing (e.g., ±2 each time)"],
  ["FIREFLY","Firefly","🪲","r",82237,1216,"DUALITY","one unique digit among identical others"],
  ["CONSEC_PAIR_EXACT","2 Consecutive Numbers","🔗","r",50505,1980,"CONSECUTIVE","the entire number splits into two consecutive integers"],
  ["PALINDROME","Palindrome","🪞","r",50025,1999,"PALINDROME","reads the same forwards and backwards"],
  ["CONTIGUOUS_QUADS","Contiguous Quads","➖➖","r",37023,2701,"CONTIGUOUS_RUN","four identical consecutive digits"],
  ["DEEP_VOID_THREE","Deep Void (3)","🌑","r",37023,2701,"VOID_DEPTH","contains \"000\""],
  ["TURTLE","Turtle","🐢","r",36049,2774,"PROGRESSION","all consecutive digits differ by at most 1"],
  ["SECRET_AGENT","Secret Agent","🕶️","r",34614,2889,"","contains \"007\""],
  ["HEAVY","Heavy","🧱","r",33300,3003,"","the sum of its digits exceeds 45"],
  ["CONTIGUOUS_BOAT","Contiguous Full House","🏰","r",30111,3321,"BOAT","contains a contiguous set of three adjacent to a contiguous set of two"],
  ["DEVIL","Devil","😈","r",27027,3700,"DEVIL","contains \"666\""],
  ["JACKPOT","Jackpot","💰","r",27027,3700,"JACKPOT","contains \"777\""],
  ["SEQUENCE_4","Sequence (4)","🔢","r",25907,3860,"PROGRESSION","contains a sequence of 4 consecutive digits"],
  ["ERROR","Error 404","🚫","r",25132,3979,"ERROR","contains \"404\""],
  ["ORIENTATION","Orientation","🧭","r",25132,3979,"ORIENTATION","contains \"101\" (intro course number)"],
  ["BOTANIST","Botanist","🌿","r",25006,3999,"BOTANIST","contains \"420\""],
  ["CALENDAR","Calendar","📅","r",25006,3999,"CALENDAR","contains \"365\" (days in a year)"],
  ["E_CONTAINS_3","E Slice (3)","📈","r",25006,3999,"E","contains \"271\""],
  ["EMERGENCY","Emergency","🚑","r",25006,3999,"EMERGENCY","contains \"911\""],
  ["PI_CONTAINS_3","Pi Slice (3)","🥧","r",25006,3999,"PI","contains \"314\""],
  ["DIVISIBLE_BY_THREE","Divisible by Three","🔺","r",24414,4096,"","every digit is divisible by 3"],
  ["SCRAMBLE","Scramble","🔀","r",22722,4401,"PROGRESSION","all digits form a consecutive sequence when sorted"],
  ["DUALITY","Duality","☯️","r",21654,4618,"DUALITY","uses exactly two different digits"],
  ["STEPS","Steps","🪜","r",20202,4950,"MONOTONIC","digits never decrease"],
  ["ARITHMETIC","Metronome","🎼","r",17784,5623,"PROGRESSION","splits into three or more numbers with a constant difference"],
  ["FRAMED_DOUBLE","Framed Double","🖼️🖼️🖼️","r",15242,6561,"PAIRS","two pairs in the middle, bookended by different digits"],
  ["SLOPES","Slopes","🛝","r",12582,7948,"MONOTONIC","digits never increase"],
  ["PAIRED_BOOKENDS","Paired Bookends","👐","r",11122,8991,"BOOKENDS","starts with a pair and ends with a different pair"],
  ["FOUR_DIGITS","Four Digits","🍀","r",11111,9000,"","has exactly four digits"],
  ["THREE_PAIR","Three Pair","👯‍♀️👯","r",10288,9720,"PAIRS","contains three distinct pairs of matching digits"],
  ["BOOKENDS","Bookends","📚","r",10010,9990,"BOOKENDS","the first two digits match the last two"],
  ["MIRROR_BOOKENDS","Mirror Bookends","📖","r",10010,9990,"BOOKENDS","first two digits are reversed as the last two"],
  ["CENTURY","Century","💯","r",10000,10000,"VOID_DEPTH","ends in double zeros"],
  ["DOUBLE_NINE","Double Nine","🎈","r",10000,10000,"NINE_ENDING","ends in 99"],
  ["QUARTER_CENTURY","Quarter-Century","🪙","r",10000,10000,"","ends in \"25\""],
  ["SEMI_CENTURY","Semi-Century","🗓️","r",10000,10000,"VOID_DEPTH","ends in \"50\""],
  ["THREE_QUARTER_CENTURY","Three-Quarter Century","🕰️","r",10000,10000,"","ends in \"75\""],
  ["QUADS","Four of a Kind","🍀","u",8436,11854,"OF_A_KIND","contains four identical digits"],
  ["EQUATION","Equation","🟰","u",7720,12954,"","insert one of + − × ÷ and an equals sign to make a true equation"],
  ["LOW_BALL","Low Ball","📉","u",6400,15626,"","contains only digits from 0 to 4"],
  ["MOUNTAIN","Mountain","🏔️","u",5885,16992,"PEAK","digits ascend to a peak and then descend"],
  ["DOUBLE_HOP","Double Hop","🦘🦘","u",5321,18793,"HOPSCOTCH","a digit appears at every other position (3 times)"],
  ["HIGH_ROLLER","High Roller","🤑","u",5120,19530,"","contains only digits from 5 to 9"],
  ["VALLEY","Valley","🏜️","u",4199,23817,"PEAK","digits descend to a trough and then ascend"],
  ["CONTIGUOUS_TWO_PAIR","Contiguous Two Pair","👨‍👩‍👧‍👦","u",3957,25272,"PAIRS","contains two adjacent contiguous pairs"],
  ["MINI_ECHO","Mini Echo","🔂","u",3704,27001,"REPEAT","contains an adjacent 2-digit repeat"],
  ["ALTERNATOR","Alternator","⚡","u",2845,35145,"","digits strictly alternate between even and odd"],
  ["FLUSH","Flush","🎨","u",2845,35155,"","all digits are either all even or all odd"],
  ["CONTIGUOUS_TRIPS","Contiguous Trips","➖","u",2784,35920,"CONTIGUOUS_RUN","three identical consecutive digits"],
  ["DEEP_VOID","Deep Void","🕳️","u",2784,35920,"VOID_DEPTH","contains \"00\""],
  ["FEATHER","Feather","🪶","u",2667,37501,"","the sum of its digits is less than 15"],
  ["BLACKJACK","Blackjack","♠️","u",2521,39662,"","digits sum exactly to 21"],
  ["BOAT","Full House","🏠","u",2397,41715,"BOAT","contains a set of three and a set of two"],
  ["POCKET_MIRROR","Pocket Mirror","🪞","u",2124,47089,"PALINDROME","contains a palindrome of 4 or more digits"],
  ["SNAKE_EYES","Snake Eyes","🎲","u",2121,47139,"","contains a single pair of ones and no other pairs"],
  ["EIGHTY_SIX","Eighty-Six","🍽️","u",2024,49401,"EIGHTY_SIX","contains \"86\" (restaurant slang for \"out of\")"],
  ["MEANING","Meaning of Life","🌌","u",2024,49401,"BOTANIST","contains \"42\""],
  ["NICE","Nice","😏","u",2024,49401,"NICE","contains the number 69"],
  ["SIXTY_SEVEN","Six-Seven","🫠","u",2024,49401,"SIXTY_SEVEN","contains \"67\""],
  ["BALANCED","Balanced","⚖️","u",1959,51036,"","sum of first half of digits equals sum of second half"],
  ["RHYME","Rhyme","🎶","u",1872,53407,"REPEAT","contains the same 2+ digit substring twice"],
  ["SEQUENCE_3","Sequence (3)","🔢","u",1716,58287,"PROGRESSION","contains a sequence of 3 consecutive digits"],
  ["CONSEC_PAIR_ADJACENT","2 Consecutive Numbers (Contains)","🔗","u",1659,60270,"CONSECUTIVE","contains two adjacent substrings that are consecutive integers"],
  ["CONSEC_PAIR_NEARBY","2 Consecutive Numbers (Nearby)","🔗","u",1575,63491,"CONSECUTIVE","contains two non-adjacent substrings that are consecutive integers"],
  ["MESA","Mesa","🗻","u",1568,63762,"PEAK","digits rise to a peak, then fall (flat stretches allowed)"],
  ["PRIME","Prime Number","💎","u",1274,78498,"","divisible only by 1 and itself"],
  ["TRINITY","Trinity","⚜️","u",1265,79056,"","uses exactly three different digits"],
  ["DOZEN","Dozen","🍩","u",1200,83333,"","divisible by 12"],
  ["CANYON","Canyon","🌄","u",1184,84432,"PEAK","digits fall to a floor, then rise (flat stretches allowed)"],
  ["FIVE_DIGITS","Five Digits","🖐️","u",1111,90000,"","has exactly five digits"],
  ["ELEVEN","Eleven","🕚","u",1100,90909,"","divisible by 11"],
  ["HARSHAD","Harshad Number","🤝","u",1048,95428,"","divisible by the sum of its own digits"],
  ["SANDWICH","Sandwich","🥪","u",1000,99954,"EQUILIBRIUM","first and last digits match, with at least one different digit between them"],
  ["EQUILIBRIUM","Equilibrium","🧘","u",1000,99999,"EQUILIBRIUM","the first and last digits are identical"],
  ["SEMI_CLEAN","Semi-Clean","🧹","u",1000,100000,"","ends in a 5"],
  ["CLEAN","Clean","🧼","u",1000,100001,"VOID_DEPTH","ends in a zero"],
  ["HILLS","Hills","🏞️","c",733,136425,"HILLS","digits strictly alternate between rising and falling"],
  ["TRIPS","Three of a Kind","🎰","c",724,138033,"OF_A_KIND","contains three identical digits"],
  ["LUCKY_SEVEN_DIV","Lucky Seven (Divisible)","🎰","c",700,142857,"","divisible by 7"],
  ["HETEROGENEOUS","Heterogeneous","🥗","c",593,168571,"","no repeated digits"],
  ["MINI_SCRAMBLE","Mini Scramble","🧩","c",579,172847,"PROGRESSION","contains 3 or more adjacent digits that form a run when sorted"],
  ["GAP_ONE","Gap One","↕️","c",529,188888,"","the first and last digits differ by exactly 1"],
  ["TWO_PAIR","Two Pair","👯‍♀️","c",377,265518,"PAIRS","contains two distinct pairs of matching digits"],
  ["DUNES","Dunes","🐫","c",364,274590,"HILLS","rises and falls keep alternating (flat stretches allowed)"],
  ["HOPSCOTCH","Hopscotch","🦘","c",312,320193,"HOPSCOTCH","a digit appears at every other position (2 times)"],
  ["GHOST","Ghost","👻","c",309,323848,"","contains exactly one \"0\""],
  ["QUARTET","Quartet","🎻","c",290,344736,"","uses exactly four different digits"],
  ["BERYLLIUM","Beryllium (4)","💎","c",282,354294,"","contains exactly one \"4\""],
  ["BORON","Boron (5)","🧼","c",282,354294,"","contains exactly one \"5\""],
  ["CARBON","Carbon (6)","✏️","c",282,354294,"","contains exactly one \"6\""],
  ["FLUORINE","Fluorine (9)","🦷","c",282,354294,"","contains exactly one \"9\""],
  ["HELIUM","Helium (2)","🎈","c",282,354294,"","contains exactly one \"2\""],
  ["LITHIUM","Lithium (3)","🔋","c",282,354294,"","contains exactly one \"3\""],
  ["NITROGEN","Nitrogen (7)","❄️","c",282,354294,"","contains exactly one \"7\""],
  ["OXYGEN","Oxygen (8)","💨","c",282,354294,"","contains exactly one \"8\""],
  ["HYDROGEN","Hydrogen (1)","💧","c",282,354295,"","contains exactly one \"1\""],
  ["GROUNDED","Grounded","⚓","c",250,399996,"","the first digit is smaller than the last"],
  ["CONTIGUOUS_PAIR","Contiguous Pair","🫂","c",249,402130,"PAIRS","contains a contiguous pair of matching digits"],
  ["LUCKY_7","Lucky Seven","7️⃣","c",213,468559,"","contains the number 7"],
  ["LIFTOFF","Liftoff","🚀","c",200,499996,"","the first digit is larger than the last"],
  ["ODD","Odd","🦄","c",200,500000,"","not divisible by 2"],
  ["EVEN","Even","⚖️","c",200,500001,"","divisible by 2"],
  ["VOID","Void","🕳️","c",167,597870,"","contains no zeros"],
  ["NEIGHBORS","Neighbors","🏘️","c",161,620689,"","contains two digits that are adjacent in value"],
  ["PAIR","Pair","👯","c",120,831430,"PAIRS","contains a pair of matching digits"],
  ["SIX_DIGITS","Six Digits","🐝","c",111,900000,"","has exactly six digits"],
];

const RNG_CURVE = [[1759,0],[1915,0.182],[1976,0.486],[2081,0.999],[2210,1.988],[2300,2.839],[2432,3.994],[2542,4.981],[2666,5.978],[2797,6.996],[2879,7.969],[2968,8.997],[3033,9.991],[3099,10.996],[3174,11.999],[3226,12.963],[3295,13.989],[3366,14.982],[3445,15.98],[3522,16.974],[3606,17.999],[3673,18.991],[3737,19.998],[3799,20.997],[3866,21.959],[3925,22.967],[3980,23.989],[4040,24.999],[4105,25.989],[4169,26.997],[4234,27.995],[4296,28.984],[4360,29.988],[4426,30.985],[4486,31.984],[4551,32.994],[4622,33.991],[4683,34.986],[4754,35.981],[4826,36.984],[4893,37.971],[4962,38.996],[5027,39.99],[5095,40.997],[5161,41.99],[5229,42.996],[5304,43.997],[5381,44.994],[5464,45.988],[5547,46.976],[5635,47.998],[5718,48.994],[5801,49.993],[5889,50.99],[5972,51.991],[6060,52.997],[6151,53.994],[6250,54.992],[6355,55.995],[6467,56.992],[6582,57.998],[6693,58.987],[6810,59.999],[6929,60.992],[7061,61.999],[7201,62.999],[7351,63.998],[7509,64.995],[7677,65.996],[7859,66.999],[8042,67.997],[8243,68.996],[8485,69.997],[8744,70.996],[9015,71.999],[9322,72.996],[9691,73.999],[10073,75],[10527,75.998],[11021,76.999],[11628,77.999],[12218,79],[12833,79.998],[13413,80.999],[13993,82],[14565,82.998],[15169,84],[15869,84.999],[16722,85.999],[17686,86.999],[18871,87.999],[20366,88.997],[22292,90],[25465,91],[28158,91.999],[29803,93],[31929,93.999],[35468,94.999],[41348,96],[51811,97],[94666,98],[162291,99],[337578,99.5],[514418,99.8],[1053947,99.9],[2278448,99.95],[13933656,99.99],[112146596,99.999],[186186584,100]];

const RNG_TIER_NAMES = { c: "common", u: "uncommon", r: "rare", e: "epic", a: "anomaly", m: "mythic" };
const RNG_TIER_ORDER = ["c", "u", "r", "e", "a", "m"];
/** Tier -> the class that colours it. One place, so a chip, a collection
 *  cell and a filter button can never disagree about what "rare" looks like. */
const RNG_TIER_CLASS = { c: "t-common", u: "t-uncommon", r: "t-rare", e: "t-epic", a: "t-anomaly", m: "t-mythic" };

const RNG_BADGES = RNG_BADGE_ROWS.map(([id, label, emoji, tier, ep, count, family, desc]) => ({
  id, label, emoji, tier, ep, count, family: family || null, desc,
  odds: count / (RNG_MAX + 1),
}));
const RNG_BY_ID = Object.fromEntries(RNG_BADGES.map((b) => [b.id, b]));

/** Roll-level rarity bands. These are percentile slices of the EP
 *  distribution over every possible roll, so "mythic" really is the top 1%
 *  and not a guess. Measured, then pinned here as constants so scoring works
 *  offline and costs nothing.
 */
const RNG_BANDS = [
  { key: "mythic",   min: 162292, label: "MYTHIC",   note: "top 1%",       coins: 60 },
  { key: "anomaly",  min: 35469,  label: "ANOMALY",  note: "top 5%",       coins: 30 },
  { key: "epic",     min: 22293,  label: "EPIC",     note: "top 10%",      coins: 15 },
  { key: "rare",     min: 10074,  label: "RARE",     note: "top 25%",      coins: 8 },
  { key: "uncommon", min: 5802,   label: "UNCOMMON", note: "top half",     coins: 4 },
  { key: "common",   min: 2087,   label: "COMMON",   note: "bottom half",  coins: 2 },
  { key: "trash",    min: 0,      label: "TRASH",    note: "bottom 1%",    coins: 1 },
];

/** Scores one roll.
 *
 *  The family rule is the part everyone gets wrong: 168 of the 233 badges sit
 *  in one of 39 families, and inside a family only the highest-EP badge you
 *  matched is paid. Adding up every badge on screen gives a bigger number
 *  than the game's, which is why two calculators disagree about the same roll.
 */
function rngScore(n) {
  const s = String(n);
  const earned = [];
  for (let i = 0; i < RNG_BADGES.length; i++) {
    const b = RNG_BADGES[i];
    const rule = RNG_RULES[b.id];
    if (rule && rule(n, s)) earned.push(b);
  }
  const best = {};
  for (const b of earned) {
    if (!b.family) continue;
    if (!best[b.family] || b.ep > best[b.family].ep) best[b.family] = b;
  }
  const paid = [], outranked = [];
  for (const b of earned) {
    if (!b.family || best[b.family].id === b.id) paid.push(b);
    else outranked.push(b);
  }
  const ep = paid.reduce((a, b) => a + b.ep, 0);
  paid.sort((a, b) => b.ep - a.ep);
  outranked.sort((a, b) => b.ep - a.ep);
  return { n, ep, earned, paid, outranked, band: rngBand(ep), percentile: rngPercentile(ep) };
}

function rngBand(ep) {
  for (const b of RNG_BANDS) if (ep >= b.min) return b;
  return RNG_BANDS[RNG_BANDS.length - 1];
}

/** Where this EP total lands against every other possible roll.
 *  RNG_CURVE is 109 measured quantile points; linear interpolation between
 *  them is within 0.3 percentile points of the true answer everywhere.
 */
function rngPercentile(ep) {
  const c = RNG_CURVE;
  if (ep <= c[0][0]) return c[0][1];
  if (ep >= c[c.length - 1][0]) return c[c.length - 1][1];
  let lo = 0, hi = c.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (c[mid][0] <= ep) lo = mid; else hi = mid;
  }
  const [x0, y0] = c[lo], [x1, y1] = c[hi];
  if (x1 === x0) return y1;
  return y0 + ((ep - x0) * (y1 - y0)) / (x1 - x0);
}

/** One roll a day, and the same roll all day.
 *
 *  Seeded from the date plus a per-install salt: re-opening the app must not
 *  reshuffle the number, and two phones should not get the same one. Nothing
 *  here talks to a server, so the seed is all there is.
 */
function rngDailyNumber(dayStr, salt) {
  let h = 2166136261;
  const key = `rngdle|${dayStr}|${salt || ""}`;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * (RNG_MAX + 1));
}

/** Formats 1000000 as 1,000,000 without pulling in Intl on every render. */
function rngGroup(n) {
  const s = String(n);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 === 0) out += ",";
    out += s[i];
  }
  return out;
}

const RNGI_PRODUCT_ROWS = [
  ["skill-bay-1","skill-slot","Skill Bay I",1000000,0,0,"","a second slot on the rack, so two skills can fire on one roll."],
  ["skill-bay-2","skill-slot","Skill Bay II",4000000,0,0,"skill-bay-1","a third slot. three skills, one roll."],
  ["quickwind-1", "roll", "Quickwind I", 30000, 2200, 3000, "", "a tighter spring on the reveal. every digit still gets its moment, just sooner."],
  ["quickwind-2", "roll", "Quickwind II", 110000, 1600, 2200, "quickwind-1", "fine-tunes the mechanism. the badges still land in order."],
  ["quickwind-3", "roll", "Quickwind III", 380000, 1000, 1600, "quickwind-2", "a brisk reveal with the whole sequence intact."],
  ["quickwind-4", "roll", "Quickwind IV", 1200000, 600, 1000, "quickwind-3", "the fastest reveal the mechanism allows."],
  ["clockwork-1", "cooldown", "Clockwork I", 50000, 3000, 4000, "", "a stronger spring brings the next roll round sooner."],
  ["clockwork-2", "cooldown", "Clockwork II", 180000, 2000, 3000, "clockwork-1", "rewound harder. less standing about between numbers."],
  ["clockwork-3", "cooldown", "Clockwork III", 620000, 1000, 2000, "clockwork-2", "the wait stops being a wait."],
  ["clockwork-4", "cooldown", "Clockwork IV", 1700000, 600, 1000, "clockwork-3", "barely a pause now."],
  ["clockwork-5", "cooldown", "Clockwork V", 3800000, 300, 600, "clockwork-4", "a blink between rolls."],
  ["clockwork-6", "cooldown", "Clockwork VI", 9000000, 120, 300, "clockwork-5", "as close to continuous as the ladder goes."],
  ["flywheel", "pace", "Flywheel", 450000, 0, 0, "", "rolling without stopping builds momentum: +2% banked every 10 rolls in a row, up to +30%. breaking the run resets it."],
  ["flywheel-2", "pace", "Flywheel II", 1500000, 0, 0, "flywheel", "a heavier wheel. +3% every 8 rolls, up to +60%."],
  ["flywheel-3", "pace", "Flywheel III", 3600000, 0, 0, "flywheel-2", "+5% every 6 rolls, up to double. the reward for not putting the phone down."],
  ["glitch", "aura", "Glitchwave", 1650000, 0, 0, "", "The digits tear and re-register on every rarity change."],
  ["monolith", "aura", "Monolith", 2700000, 0, 0, "", "A single flat slab, no gradient, no glow. Just the number."],
  ["blueprint", "aura", "Blueprint", 1450000, 0, 0, "", "Draughting-paper grid behind the number, in cold cyan."],
  ["static", "aura", "Scanline", 260000, 0, 0, "", "Horizontal sweep across the rarity box, like a CRT refreshing."],
  ["scramble", "aura", "Scramble", 1800000, 0, 0, "", "Unresolved digits churn through glyphs before they settle."],
  ["hexdump", "aura", "Hex Dump", 3000000, 0, 0, "", "Faint hexadecimal spill behind the result, like a memory view."],
  ["offline-roller", "utility", "Offline Roller", 2600000, 0, 0, "", "keeps rolling while the app is shut. pays the median roll, not the jackpot one — closing the app must never beat opening it."],
  ["offline-clock-1", "offline", "Offline Clock I", 3600000, 90000, 120000, "offline-roller", "the offline mechanism ticks over faster."],
  ["offline-clock-2", "offline", "Offline Clock II", 5400000, 60000, 90000, "offline-clock-1", "faster still."],
  ["offline-clock-3", "offline", "Offline Clock III", 8500000, 36000, 60000, "offline-clock-2", "the quickest the offline clock runs."],
  ["offline-vault-1", "offline-cap", "Offline Vault I", 6000000, 216, 144, "offline-clock-1", "a bigger store, so a long absence is not wasted."],
  ["offline-vault-2", "offline-cap", "Offline Vault II", 11000000, 288, 216, "offline-vault-1", "bigger again."],
  ["offline-vault-3", "offline-cap", "Offline Vault III", 18000000, 360, 288, "offline-vault-2", "the largest store. a weekend away still fills it."],
  ["auto-roll", "utility", "Auto-Roll", 0, 0, 0, "", "included in this build: fires the next roll as soon as the cooldown clears. off by default — an idle game that plays itself is a screensaver."],
  ["persistence-core", "utility", "Persistence Core", 4800000, 0, 0, "auto-roll", "auto-roll keeps running while you are on another tab of the app."],
  ["archive-lens", "utility", "Archive Lens", 120000, 0, 0, "", "keeps a longer history of your rolls on the stats page."],

  // ---- luck (v56) ----
  // The one upgrade the user asked for by name. It buys EXTRA DRAWS, not a
  // thumb on the scale: at 60% luck, 60% of rolls are drawn twice and the
  // better of the two is kept. Every individual draw stays a flat 1-in-
  // 1,000,001, so the 293 badge counts -- and therefore every EP figure in
  // this file -- stay exactly true. Biasing the number itself would have
  // made the whole catalogue a lie.
  ["fourleaf-1", "luck", "Fourleaf I",   240000,   25, 0, "", "a quarter of your rolls are drawn twice, and you keep the better one."],
  ["fourleaf-2", "luck", "Fourleaf II",  900000,   50, 0, "fourleaf-1", "half of them now."],
  ["fourleaf-3", "luck", "Fourleaf III", 2600000,  75, 0, "fourleaf-2", "three rolls in four get a second draw."],
  ["fourleaf-4", "luck", "Fourleaf IV",  6500000, 100, 0, "fourleaf-3", "every roll is drawn twice. the better one is always the one that counts."],
  ["fourleaf-5", "luck", "Fourleaf V",  15000000, 175, 0, "fourleaf-4", "always twice, and three times on three rolls in four."],

  // ---- roll slots (v57) ----
  // A slot is a SECOND PANEL on the roll screen, permanently. Every slot draws
  // its own ordinary number and all of them are shown; only the highest-EP one
  // is the roll and only that one is paid -- the same best-of rule the armed
  // skills already use, made permanent and visible. Each individual draw stays
  // a flat 1-in-1,000,001, so the badge counts and every EP figure derived
  // from them stay true.
  //
  // Prices are measured, not felt. Expected EP per roll was swept across all
  // 1,000,001 numbers: 27,348 for one slot, 47,861 for two, 66,779 for three,
  // 84,751 for four, 102,050 for five, 118,834 for six. Each rung is priced at
  // about 59 rolls of the income it buys you, so payback is flat up the ladder
  // instead of the last rung being a wall.
  ["slot-2", "draw-slot", "Second Slot", 2800000, 2, 0, "", "the roll is drawn on two panels at once. both numbers show, the better one is kept and paid."],
  ["slot-3", "draw-slot", "Third Slot",  4000000, 3, 0, "slot-2", "a third panel. three ordinary draws, one winner."],
  ["slot-4", "draw-slot", "Fourth Slot", 5000000, 4, 0, "slot-3", "four panels across the stage. the spread is starting to show."],
  ["slot-5", "draw-slot", "Fifth Slot",  6000000, 5, 0, "slot-4", "five. at this width the losing panels are worth reading too."],
  ["slot-6", "draw-slot", "Sixth Slot",  7000000, 6, 0, "slot-5", "the widest rack the mechanism takes. six draws, one number kept."],
];

const RNGI_PET_ROWS = [
  ["pebble", "Pebble", "#a8a29e", 1.05, 125000, 40, "a small loyal rock. does very little, extremely reliably."],
  ["moth", "Lumen Moth", "#fbbf24", 1.09, 300000, 30, "drawn to bright numbers. flutters round the reveal."],
  ["kit", "Static Kit", "#fb923c", 1.13, 600000, 22, "a fox with a permanent case of bed-hair."],
  ["snail", "Lunar Snail", "#a78bfa", 1.17, 900000, 16, "crosses the whole screen during a single cooldown."],
  ["jelly", "Tide Jelly", "#38bdf8", 1.21, 1250000, 12, "drifts through the cooldown without a care."],
  ["bee", "Amber Bee", "#facc15", 1.26, 1650000, 9, "busy. audibly so."],
  ["corvid", "Ledger Corvid", "#818cf8", 1.31, 2050000, 7, "keeps a ledger of everything you have rolled. will not show you."],
  ["owl", "Archive Owl", "#f59e0b", 1.37, 2500000, 5, "has read the whole badge catalogue. mentions it."],
  ["turtle", "Patient Turtle", "#34d399", 1.43, 3100000, 4, "in no hurry. gets there anyway."],
  ["griffin", "Storm Griffin", "#60a5fa", 1.5, 3800000, 3, "arrives with weather."],
  ["unicorn", "Astral Unicorn", "#f472b6", 1.6, 5000000, 2, "improbable, which is rather the point."],
  ["serpent", "Void Serpent", "#8b5cf6", 1.7, 7000000, 1, "swallows the numbers you did not keep."],
  ["dragonet", "Ember Dragonet", "#ef4444", 1.8, 10000000, 1, "small, extremely warm, sits on the wallet."],
];

const RNGI_SKILL_ROWS = [
  ["surge", "shop", "", "Surge", "wallet", 2, 0, 0, 5, 180000, "the next roll banks double EP. the number, its badges and its scored EP are untouched."],
  ["trail", "shop", "", "Trail", "pet-luck", 4, 0, 0, 5, 160000, "a friend is four times as likely to turn up on the next roll. their luck is its own draw."],
  ["bounce", "shop", "", "Bounce", "waive", 0, 0, 0, 4, 500000, "the next roll has no cooldown after its reveal."],
  ["twice", "shop", "", "Double Vision", "best-of", 0, 2, 0, 7, 900000, "the next roll is drawn twice; you keep whichever scores more. both draws are ordinary."],
  ["bedrock", "shop", "", "Bedrock", "floor", 0, 4, 25000, 6, 1600000, "redraws until the roll clears 25,000 EP, up to four draws. keeps the best if none do."],
  ["turbo", "shop", "", "Turbo", "overdrive", 3, 0, 0, 7, 2600000, "the next roll counts triple towards the flywheel and every skill's charge."],
  ["quarry", "shop", "", "Big Game", "floor", 0, 5, 100000, 11, 6000000, "redraws until the roll clears 100,000 EP, up to five draws."],
  ["miser", "shop", "", "Miser", "wallet", 3, 0, 0, 7, 9000000, "the next roll banks triple EP."],
  ["triptych", "shop", "", "Triptych", "best-of", 0, 3, 0, 6, 12000000, "drawn three times; you keep the highest."],
  ["pebble-steady", "pet", "pebble", "Steady Step", "floor", 0, 3, 8000, 5, 0, "redraws until the roll clears 8,000 EP, up to three draws."],
  ["moth-glow", "pet", "moth", "Glow", "wallet", 1.5, 0, 0, 4, 0, "the next roll banks 50% more."],
  ["kit-spark", "pet", "kit", "Static Spark", "waive", 0, 0, 0, 5, 0, "the next roll has no cooldown after its reveal."],
  ["snail-shell", "pet", "snail", "Shell", "best-of", 0, 2, 0, 6, 0, "drawn twice; you keep the better one."],
  ["jelly-drift", "pet", "jelly", "Drift", "pet-luck", 3, 0, 0, 4, 0, "friends are likelier to turn up on the next roll."],
  ["bee-swarm", "pet", "bee", "Swarm", "wallet", 1.75, 0, 0, 5, 0, "the next roll banks more."],
  ["corvid-ledger", "pet", "corvid", "Ledger", "overdrive", 2, 0, 0, 6, 0, "the next roll counts double towards every charge."],
  ["owl-lore", "pet", "owl", "Lore", "floor", 0, 4, 20000, 7, 0, "redraws until the roll clears its bar."],
  ["turtle-long", "pet", "turtle", "Long Game", "floor", 0, 5, 15000, 6, 0, "redraws patiently, several times, for a floor."],
  ["griffin-dive", "pet", "griffin", "Dive", "best-of", 0, 3, 0, 8, 0, "drawn twice; the better one is kept."],
  ["unicorn-wish", "pet", "unicorn", "Wish", "wallet", 2.5, 0, 0, 7, 0, "the next roll banks considerably more."],
  ["serpent-maw", "pet", "serpent", "Maw", "floor", 0, 5, 60000, 8, 0, "redraws hard for a high floor."],
  ["dragonet-pyre", "pet", "dragonet", "Pyre", "floor", 0, 6, 150000, 8, 0, "redraws for the highest floor any friend offers."],
  ["reborn-drive", "rebirth", "", "Reborn Drive", "wallet", 1.5, 0, 0, 5, 0, "a rebirth's own skill: the next roll banks more."],
  ["reborn-tempo", "rebirth", "", "Reborn Tempo", "waive", 0, 0, 0, 4, 0, "a rebirth's own skill: no cooldown on the next roll."],
  ["reborn-depth", "rebirth", "", "Reborn Depth", "best-of", 0, 2, 0, 6, 0, "a rebirth's own skill: an extra draw, best kept."],
  ["reborn-vault", "rebirth", "", "Reborn Vault", "floor", 0, 4, 30000, 7, 0, "a rebirth's own skill: redraws for a floor."],
  ["reborn-omen", "rebirth", "", "Reborn Omen", "best-of", 0, 3, 0, 9, 0, "a rebirth's own skill: several draws, best kept."],
  ["reborn-paragon", "rebirth", "", "Reborn Paragon", "floor", 0, 6, 75000, 10, 0, "a rebirth's own skill: the highest floor on the ladder."],
];

// ============================================================
// RNGDLE INFINITE
//
// A port of jaime-gaming/RNGdle-Infinite's game loop onto the badge engine
// above. Credit: the original game is by jaime-gaming, itself a recreation of
// RNGdle by Cam / sparrowpatch, scored from the RNGdle Tools badge catalogue.
//
// What changed on the way in, and why:
//
//   * THE CLOCK IS 15x FASTER. The original is an idle game: a 45-second
//     reveal and a 60-second cooldown, upgradeable to 10s/2s. Inside a task
//     app nobody is going to watch a phone for 45 seconds, so the base roll
//     is 3s + 4s and the ladder ends at 0.6s + 0.12s.
//   * PRICES ARE UNTOUCHED. Their economy is balanced and audited; rescaling
//     it would be guessing. The measured consequence of the faster clock is
//     stated plainly: the whole 195,300,000 EP catalogue is about 9,000 rolls,
//     which was ~260 hours at the original pace and is ~18 here.
//   * EP IS ITS OWN WALLET. It never touches the app's coins, so no amount of
//     rolling can buy a real-world reward.
//   * DROPPED: 20 of the 26 cosmetic auras, device-link sync, the PWA shell,
//     the goals/tasks page and the changelog -- tasks.sh already has its own
//     versions of all of those, or they make no sense inside one tool.
// ============================================================

const RNGI_BASE_REVEAL_MS = 2200;
const RNGI_BASE_COOLDOWN_MS = 2600;
const RNGI_BASE_OFFLINE_MS = 120000;     // one offline roll every two minutes
const RNGI_BASE_OFFLINE_CAP = 144;       // ...up to this many while away
const RNGI_PET_DROP_CHANCE = 0.004;      // 1 in 250 rolls
const RNGI_SKILL_MAX_DRAWS = 6;
/** The widest the roll stage goes: one panel plus five bought slots. Kept
 *  separate from RNGI_SKILL_MAX_DRAWS so a permanent purchase is never eaten
 *  by the armed-skill budget. Measured cost of the full ladder: 4.35x EP per
 *  roll (27,348 -> 118,834), which is why the last rung is not cheap. */
const RNGI_MAX_SLOTS = 6;
const RNGI_SKILL_STOCK_MS = 300000;      // the skill shelf rotates every 5 min
const RNGI_SKILL_STOCK_SIZE = 3;
const RNGI_HISTORY_MAX = 40;

/** Two badges the Infinite fork adds on top of the 233. Their numbers are
 *  enumerated rather than ruled, because both sets are tiny and a literal
 *  list cannot drift from its own description. */
const RNGI_PENDULUMS = (() => {
  const out = [];
  for (let a = 1; a <= 9; a++) for (let b = 0; b <= 9; b++) if (a !== b) out.push(Number(`${a}${b}${a}${b}${a}${b}`));
  return out;
})();
const RNGI_LAST_SECONDS = Array.from({ length: 14 }, (_, i) => (i + 10) * 10000 + 5959);

const RNGI_EXTRA_BADGES = [
  {
    id: "INFINITE_PENDULUM", label: "Pendulum", emoji: "↕", tier: "a",
    ep: 25000, count: RNGI_PENDULUMS.length, family: null,
    desc: "six digits swinging between two values: ABABAB",
    set: new Set(RNGI_PENDULUMS),
  },
  {
    id: "INFINITE_LAST_SECOND", label: "Last Second", emoji: "⏳", tier: "m",
    ep: 75000, count: RNGI_LAST_SECONDS.length, family: null,
    desc: "a 24-hour time at its final second: HH5959, hours 10 to 23",
    set: new Set(RNGI_LAST_SECONDS),
  },
].map((b) => ({ ...b, odds: b.count / (RNG_MAX + 1) }));


// ---- tasks.sh original badges (v56) ---------------------------------------
//
// The official catalogue is 233 and has not grown. These 58 are ours, built
// to the same contract and held to the same standard: every `count` below was
// produced by sweeping all 1,000,001 numbers and counting real matches, and
// `rngdle.test.mjs` re-derives every one of them. A badge whose odds are a
// guess is a badge that makes the whole EP economy a guess.
//
// EP uses the official formula, floor(100 * 1,000,001 / count), so a tasks.sh
// badge and a real one of the same rarity are worth the same.
//
// None of them carry a family, so they always pay -- they are additive to the
// verified 233 rather than competing with them.

/** Number-theory helpers, built once on first use.
 *
 *  Lazily, because a 1,000,001-entry sieve at module load is a megabyte and
 *  several milliseconds spent on a tab most launches never open. */
let _rngMath = null;
function rngMath() {
  if (_rngMath) return _rngMath;
  const N = 1000001;
  const isComp = new Uint8Array(N + 1);
  for (let i = 2; i * i <= N; i++) if (!isComp[i]) for (let j = i * i; j <= N; j += i) isComp[j] = 1;
  const isPrime = (n) => n >= 2 && !isComp[n];
  const tri = new Set(); for (let k = 1; (k * (k + 1)) / 2 <= 1000000; k++) tri.add((k * (k + 1)) / 2);
  const lucas = new Set(); { let a = 2, b = 1; while (a <= 1000000) { lucas.add(a); const t = a + b; a = b; b = t; } }
  const catalan = new Set(); { let c = 1; for (let n = 0; n < 22 && c <= 1000000; n++) { catalan.add(c); c = (c * 2 * (2 * n + 1)) / (n + 2); } }
  const perfect = new Set([6, 28, 496, 8128]);
  const mersenne = new Set(); for (let k = 2; k < 21; k++) { const v = 2 ** k - 1; if (v <= 1000000) mersenne.add(v); }
  const repunit = new Set(); { let v = 1; while (v <= 1000000) { repunit.add(v); v = v * 10 + 1; } }
  const happy = (n) => { const seen = new Set(); while (n !== 1 && !seen.has(n)) { seen.add(n); n = String(n).split("").reduce((a, d) => a + d * d, 0); } return n === 1; };
  const sopfr = (n) => { let s = 0, m = n; for (let p = 2; p * p <= m; p++) while (m % p === 0) { s += p; m /= p; } if (m > 1) s += m; return s; };
  const nfactors = (n) => { let c = 0, m = n; for (let p = 2; p * p <= m; p++) while (m % p === 0) { c++; m /= p; } if (m > 1) c++; return c; };
  _rngMath = { isPrime, tri, lucas, catalan, perfect, mersenne, repunit, happy, sopfr, nfactors };
  return _rngMath;
}
const rngDigs = (s) => { const o = []; for (let i = 0; i < s.length; i++) o.push(s.charCodeAt(i) - 48); return o; };
const rngSum = (a) => a.reduce((x, y) => x + y, 0);
const rngProd = (a) => a.reduce((x, y) => x * y, 1);
const rngRev = (s) => s.split("").reverse().join("");

const RNGT_BADGE_ROWS = [
  ["T_PERFECT","Perfect Number","💎","m",25000025,4,"equals the sum of its own divisors",(n)=>rngMath().perfect.has(n)],
  ["T_REPUNIT","Repunit","1️⃣","m",16666683,6,"nothing but ones",(n)=>rngMath().repunit.has(n)],
  ["T_STAIRCASE","Counting Up","🔼","m",16666683,6,"the digits 1,2,3… in order from the start",(n,s)=>"123456789".startsWith(s)],
  ["T_COUNTDOWN","Counting Down","🔽","m",16666683,6,"the digits 9,8,7… in order from the start",(n,s)=>"987654321".startsWith(s)],
  ["T_SUMONE","Minimal","🫙","m",14285728,7,"digits add up to 1",(n,s)=>rngSum(rngDigs(s))===1],
  ["T_AUTOMORPHIC","Automorphic","🪆","m",8333341,12,"its square ends with itself",(n,s)=>String(n*n).endsWith(s)],
  ["T_CATALAN","Catalan","🧩","m",7692315,13,"a Catalan number",(n)=>rngMath().catalan.has(n)],
  ["T_MERSENNE","Mersenne","🎺","m",5555561,18,"one less than a power of two",(n)=>rngMath().mersenne.has(n)],
  ["T_ARMSTRONG","Armstrong","💪","m",4761909,21,"equals the sum of its digits each raised to the digit count",(n,s)=>n===rngDigs(s).reduce((a,d)=>a+d**s.length,0)],
  ["T_LUCAS","Lucas","🦁","m",3448279,29,"a Lucas number: 2, 1, 3, 4, 7, 11…",(n)=>rngMath().lucas.has(n)],
  ["T_REPDIGIT","Repdigit","♻️","m",2222224,45,"every digit is the same",(n,s)=>s.length>1&&new Set(s).size===1],
  ["T_TRIMORPHIC","Trimorphic","🧊","m",2000002,50,"its cube ends with itself",(n,s)=>String(n*n*n).endsWith(s)],
  ["T_BINARY","Binary Look","💻","a",1538463,65,"written with nothing but 0 and 1",(n,s)=>/^[01]+$/.test(s)],
  ["T_PALPRIME","Palindromic Prime","🔁","a",884956,113,"a prime that reads the same backwards",(n,s)=>rngMath().isPrime(n)&&s===rngRev(s)],
  ["T_SUMMAX","Maxed Out","🧨","a",476190,210,"digits add up to 50 or more",(n,s)=>rngSum(rngDigs(s))>=50],
  ["T_LEET","Leet","🕶️","a",333333,300,"contains 1337",(n,s)=>s.includes("1337")],
  ["T_SUMDIV","Digit-Sum Divides","🧮","a",323624,309,"divisible by the sum of its digits and by their product",(n,s)=>{const a=rngDigs(s),p=rngProd(a);return p>0&&n%rngSum(a)===0&&n%p===0;}],
  ["T_SUMEQLEN","Featherweight","🪶","a",284900,351,"digits add up to how many digits there are",(n,s)=>rngSum(rngDigs(s))===s.length],
  ["T_TERNARY","Ternary Look","🔢","e",136986,730,"written with nothing but 0, 1 and 2",(n,s)=>/^[012]+$/.test(s)],
  ["T_ZEROHEAVY","Mostly Void","🕳️","e",130548,766,"more than half its digits are zero",(n,s)=>s.length>=3&&[...s].filter((c)=>c==="0").length*2>s.length],
  ["T_SUM7","Lucky Sum","🍀","e",126262,792,"digits add up to 7",(n,s)=>rngSum(rngDigs(s))===7],
  ["T_CLOCK","On The Clock","⏰","e",119047,840,"four digits that read as a valid 24-hour time",(n,s)=>s.length===4&&+s.slice(0,2)<24&&+s.slice(2)<60],
  ["T_MIRRORHALF","Mirrored Halves","🪟","e",101010,990,"the second half is the first half reversed",(n,s)=>s.length%2===0&&s.length>=4&&s.slice(s.length/2)===rngRev(s.slice(0,s.length/2))],
  ["T_ASCENDPAIR","Twin Steps","👯","e",101010,990,"made of pairs of equal digits, like 112233",(n,s)=>s.length%2===0&&s.length>=4&&[...Array(s.length/2)].every((_,i)=>s[2*i]===s[2*i+1])],
  ["T_DOUBLED","Doubled","✖️","e",100100,999,"the same block of digits written twice",(n,s)=>s.length%2===0&&s.slice(0,s.length/2)===s.slice(s.length/2)],
  ["T_ROUNDK","Round Thousand","🎯","e",100000,1000,"a whole number of thousands",(n)=>n>0&&n%1000===0],
  ["T_TRIANGLE","Triangular","🔺","e",70771,1413,"a triangular number: 1, 3, 6, 10, 15…",(n)=>rngMath().tri.has(n)],
  ["T_NINEHEAVY","Nearly Nine","9️⃣","e",47483,2106,"more than half its digits are nines",(n,s)=>s.length>=3&&[...s].filter((c)=>c==="9").length*2>s.length],
  ["T_CONSEC_RUN","Long Run","🏃","e",37023,2701,"four or more identical digits in a row",(n,s)=>/(\d)\1{3,}/.test(s)],
  ["T_PI","Pi Inside","🥧","e",25006,3999,"contains 314",(n,s)=>s.includes("314")],
  ["T_E","Euler Inside","🧑‍🔬","e",25006,3999,"contains 271",(n,s)=>s.includes("271")],
  ["T_SQUAREDIGITS","Square Digits","🟦","e",24408,4097,"every digit is a perfect square: 0, 1, 4 or 9",(n,s)=>/^[0149]+$/.test(s)],
  ["T_ONEUNIQUE","Two Faces","🎭","e",23288,4294,"uses exactly two different digits, 4 digits or more",(n,s)=>s.length>=4&&new Set(s).size===2],
  ["T_NONDESC","Staircase Up","🪜","e",20020,4995,"never decreases from one digit to the next",(n,s)=>s.length>1&&rngDigs(s).every((d,i,a)=>i===0||d>=a[i-1])],
  ["T_PRIMEDIGITS","Prime Digits","🧿","r",18315,5460,"every digit is 2, 3, 5 or 7",(n,s)=>/^[2357]+$/.test(s)],
  ["T_SUM42","Answer Sum","🛸","r",16496,6062,"digits add up to 42",(n,s)=>rngSum(rngDigs(s))===42],
  ["T_NONASC","Staircase Down","🛝","r",12510,7993,"never increases from one digit to the next",(n,s)=>s.length>1&&rngDigs(s).every((d,i,a)=>i===0||d<=a[i-1])],
  ["T_TWIN","Twin Prime","👬","r",12241,8169,"prime, and so is the number two above it",(n)=>rngMath().isPrime(n)&&rngMath().isPrime(n+2)],
  ["T_SUM13","Unlucky Sum","🐈‍⬛","r",12147,8232,"digits add up to 13",(n,s)=>rngSum(rngDigs(s))===13],
  // ---- v57: three more families, every count swept over all 1,000,001 rolls ----
  // Same rule as v56: a count is never guessed. Each of these was produced by
  // running its predicate against every possible roll, and infinite.test.mjs
  // re-runs that sweep, so a rule that drifts fails the suite instead of
  // quietly making the catalogue wrong.
  ["T_ODD_ONLY","Odd Only","🕯️","u",5120,19530,"every digit is odd",(n,s)=>rngDigs(s).every((d)=>d%2===1)],
  ["T_EVEN_ONLY","Even Only","🫧","u",6400,15625,"every digit is even",(n,s)=>rngDigs(s).every((d)=>d%2===0)],
  ["T_FIB_DIGITS","Fibonacci Digits","🌀","u",2143,46657,"every digit is a fibonacci digit: 0 1 2 3 5 8",(n,s)=>rngDigs(s).every((d)=>"012358".includes(String(d)))],
  ["T_TWO_EACH","Two Each","🎴","r",10288,9720,"three different digits, each appearing exactly twice",(n,s)=>rngDistinct(s)===3 && Object.values(rngTally(s)).every((v)=>v===2)],
  ["T_THRICE","Thrice","🔱","u",724,138033,"some digit appears exactly three times",(n,s)=>Object.values(rngTally(s)).some((v)=>v===3)],
  ["T_SUM_21","Sum Of Twenty-One","🃏","u",2521,39662,"digits add up to 21",(n,s)=>rngSum(rngDigs(s))===21],
  ["T_SUM_36","Full House Sum","🎳","u",3856,25927,"digits add up to 36",(n,s)=>rngSum(rngDigs(s))===36],
  ["T_PROD_12","Dozen Product","🥚","e",408163,245,"digits multiply to 12",(n,s)=>rngDigs(s).reduce((a,b)=>a*b,1)===12],
  ["T_ZERO_HEAVY","Zero Heavy","⚫","r",12427,8047,"at least three zeros",(n,s)=>(rngTally(s)["0"]||0)>=3],
  ["T_NINE_HEAVY","Nine Heavy","9️⃣","r",78740,1270,"at least four nines",(n,s)=>(rngTally(s)["9"]||0)>=4],
  ["T_ASC_SIX","Six Stairs","🪜","a",1190477,84,"six digits, each one higher than the last",(n,s)=>s.length===6 && rngUp(rngDigs(s))],
  ["T_SANDWICH","Sandwich","🥪","u",1505,66420,"first and last digit match, the middle does not",(n,s)=>s.length>=3 && s[0]===s[s.length-1] && [...s.slice(1,-1)].every((c)=>c!==s[0])],
  ["T_TWO_PAIR_RUNS","Double Decker","🍔","u",2154,46413,"exactly two adjacent equal pairs",(n,s)=>{let r=0;for(let i=1;i<s.length;i++)if(s[i]===s[i-1]&&(i<2||s[i-2]!==s[i]))r++;return r===2;}],
  ["T_STEP_TWO","Two Step","👟","e",334448,299,"every neighbouring digit differs by exactly 2",(n,s)=>{const d=rngDigs(s);return d.length>1&&d.every((v,i,a)=>i===0||Math.abs(v-a[i-1])===2);}],
  ["T_ZERO_TWICE","Zero Pair","0️⃣","u",1423,70236,"exactly two zeros",(n,s)=>rngTally(s)["0"]===2],
  ["T_CONTAINS_420","Four Twenty","🌿","r",25006,3999,"contains 420",(n,s)=>rngHas("420")(n,s)],
  ["T_ENDS_77","Double Seven End","🎰","r",10000,10000,"ends in 77",(n,s)=>rngEnds("77")(n,s)],
  ["T_PRIME_SUM","Prime Sum","🧮","u",400,249389,"the digits add up to a prime",(n,s)=>rngPrimes(rngSum(rngDigs(s)))],
  ["T_SQUARE_SUM","Square Sum","🔲","u",1008,99154,"the digits add up to a perfect square",(n,s)=>Number.isInteger(Math.sqrt(rngSum(rngDigs(s))))],
  ["T_ROUNDC","Round Hundred","💯","r",11111,9000,"a whole number of hundreds but not of thousands",(n)=>n>0&&n%100===0&&n%1000!==0],
  ["T_SELFDIV","Self-Dividing","➗","r",11063,9039,"divisible by every one of its own digits",(n,s)=>!s.includes("0")&&rngDigs(s).every((d)=>n%d===0)],
  ["T_EMIRP","Emirp","🪞","r",8941,11184,"prime, and its reverse is a different prime",(n,s)=>rngMath().isPrime(n)&&s.length>1&&!s.endsWith("0")&&rngRev(s)!==s&&rngMath().isPrime(+rngRev(s))],
  ["T_FACEVALUE","Face Value","🃏","r",6400,15625,"every digit is 0 or greater than 5",(n,s)=>/^[06789]+$/.test(s)],
  ["T_SMITH","Smith Number","🔧","r",6353,15739,"digit sum equals the digit sum of its prime factors",(n,s)=>n>1&&!rngMath().isPrime(n)&&rngSum(rngDigs(s))===rngSum(rngDigs(String(rngMath().sopfr(n))))],
  ["T_HILL","Single Peak","⛰️","r",5885,16992,"rises to one peak then falls, no flats",(n,s)=>{const a=rngDigs(s);if(a.length<3)return false;let i=1;while(i<a.length&&a[i]>a[i-1])i++;if(i===1||i===a.length)return false;while(i<a.length&&a[i]<a[i-1])i++;return i===a.length;}],
  ["T_BOWL","Single Dip","🥣","r",4198,23817,"falls to one low point then rises, no flats",(n,s)=>{const a=rngDigs(s);if(a.length<3)return false;let i=1;while(i<a.length&&a[i]<a[i-1])i++;if(i===1||i===a.length)return false;while(i<a.length&&a[i]>a[i-1])i++;return i===a.length;}],
  ["T_NOPRIMEDIGIT","No Primes","🚫","r",2143,46657,"contains none of 2, 3, 5 or 7",(n,s)=>!/[2357]/.test(s)],
  ["T_HALVES","Balanced Halves","⚖️","u",1959,51027,"both halves of the number add up to the same thing",(n,s)=>s.length%2===0&&s.length>=4&&rngSum(rngDigs(s.slice(0,s.length/2)))===rngSum(rngDigs(s.slice(s.length/2)))],
  ["T_DIGITPROD_SQ","Square Product","🔲","u",1747,57240,"its digits multiply to a perfect square above zero",(n,s)=>{const p=rngProd(rngDigs(s));return p>0&&Number.isInteger(Math.sqrt(p));}],
  ["T_YEAR","A Year","📆","u",1677,59600,"contains a year between 1900 and 2099",(n,s)=>{for(let i=0;i+4<=s.length;i++){const v=+s.slice(i,i+4);if(v>=1900&&v<=2099)return true;}return false;}],
  ["T_PRIME","Prime","🔱","u",1273,78498,"a prime number",(n)=>rngMath().isPrime(n)],
  ["T_PRIMELEN","Prime Length","📏","u",1099,90991,"has a prime number of digits",(n,s)=>rngMath().isPrime(s.length)],
  ["T_SANDWICHEND","Matching Ends","🥪","u",1001,99900,"starts and ends with the same digit, 4 digits or more",(n,s)=>s.length>=4&&s[0]===s[s.length-1]],
  ["T_UNDULATE","Undulating","🌊","u",733,136425,"digits alternate up and down the whole way",(n,s)=>{const a=rngDigs(s);if(a.length<4)return false;for(let i=1;i<a.length;i++){if(a[i]===a[i-1])return false;if(i>1&&Math.sign(a[i]-a[i-1])===Math.sign(a[i-1]-a[i-2]))return false;}return true;}],
  ["T_HAPPY","Happy Number","🙂","u",698,143071,"square its digits over and over and you reach 1",(n)=>rngMath().happy(n)],
  ["T_ALLDIFF","All Different","🌈","u",593,168571,"no digit repeats",(n,s)=>new Set(s).size===s.length],
  ["T_SEMIPRIME","Semiprime","✌️","u",476,210035,"exactly two prime factors, counted with repeats",(n)=>n>1&&rngMath().nfactors(n)===2],
  ["T_EVENSUM","Even Weight","➖","c",200,500000,"digits add up to an even number",(n,s)=>rngSum(rngDigs(s))%2===0],
];

const RNGT_BADGES = RNGT_BADGE_ROWS.map(([id, label, emoji, tier, ep, count, desc, rule]) => ({
  id, label, emoji, tier, ep, count, desc, rule, family: null, tasksh: true,
  odds: count / 1000001,
}));

const RNGI_ALL_BADGES = [...RNG_BADGES, ...RNGI_EXTRA_BADGES, ...RNGT_BADGES];
const RNGI_BADGE_TOTAL = RNGI_ALL_BADGES.length;
const RNGI_BADGE_BY_ID = Object.fromEntries(RNGI_ALL_BADGES.map((b) => [b.id, b]));

/** Scores a number for Infinite: the verified 233-badge result plus the two
 *  fork-only badges, which have no family and so always pay. */
function rngiScore(n) {
  const base = rngScore(n);
  const s = String(n);
  const extra = RNGI_EXTRA_BADGES.filter((b) => b.set.has(n))
    .concat(RNGT_BADGES.filter((b) => b.rule(n, s)));
  if (!extra.length) return base;
  return {
    ...base,
    earned: [...base.earned, ...extra],
    paid: [...base.paid, ...extra].sort((a, b) => b.ep - a.ep),
    ep: base.ep + extra.reduce((a, b) => a + b.ep, 0),
  };
}

// ---- catalogue -------------------------------------------------------------

const RNGI_PRODUCTS = RNGI_PRODUCT_ROWS.map(([id, kind, name, price, value, from, requires, desc]) =>
  ({ id, kind, name, price, value, from, requires: requires || null, desc }));
const RNGI_PRODUCT_BY_ID = Object.fromEntries(RNGI_PRODUCTS.map((p) => [p.id, p]));

const RNGI_PETS = RNGI_PET_ROWS.map(([id, name, accent, multiplier, price, dropWeight, desc]) =>
  ({ id, name, accent, multiplier, price, dropWeight, desc }));
const RNGI_PET_BY_ID = Object.fromEntries(RNGI_PETS.map((p) => [p.id, p]));

const RNGI_SKILLS = RNGI_SKILL_ROWS.map(([id, source, petId, name, kind, value, attempts, floor, charges, price, desc]) =>
  ({ id, source, petId: petId || null, name, kind, value, attempts, floor, charges, price, desc }));
const RNGI_SKILL_BY_ID = Object.fromEntries(RNGI_SKILLS.map((s) => [s.id, s]));

const RNGI_SHELVES = [
  { id: "pace", label: "pace", blurb: "shorter reveals, shorter cooldowns", kinds: ["roll", "cooldown", "pace"] },
  { id: "skills", label: "skills", blurb: "charged effects, and the rack that fires them", kinds: ["skill", "skill-slot"] },
  { id: "pets", label: "friends", blurb: "wallet multipliers, one worn at a time", kinds: ["companion"] },
  { id: "offline", label: "offline", blurb: "earn while the app is shut", kinds: ["offline", "offline-cap", "offline-roller"] },
  { id: "luck", label: "luck", blurb: "extra draws, never a thumb on the scale", kinds: ["luck"] },
  { id: "slots", label: "slots", blurb: "more panels on every roll, best one kept", kinds: ["draw-slot"] },
  { id: "tools", label: "tools", blurb: "automation and the archive", kinds: ["utility"] },
  { id: "auras", label: "skins", blurb: "cosmetic only, never odds", kinds: ["aura"] },
];

// ---- derived settings ------------------------------------------------------

/** Timing upgrades are "lowest wins", so an out-of-order save still resolves. */
function rngiRollSettings(owned = []) {
  let revealMS = RNGI_BASE_REVEAL_MS, cooldownMS = RNGI_BASE_COOLDOWN_MS;
  for (const id of owned) {
    const p = RNGI_PRODUCT_BY_ID[id];
    if (!p) continue;
    if (p.kind === "roll") revealMS = Math.min(revealMS, p.value);
    if (p.kind === "cooldown") cooldownMS = Math.min(cooldownMS, p.value);
  }
  return { revealMS, cooldownMS };
}

/** How many panels a roll is drawn on: one, plus one per slot owned.
 *
 *  A slot is a permanent best-of draw, so this is the floor the armed skills
 *  and luck then compete against. Capped by RNGI_MAX_SLOTS because the reveal
 *  has to stay readable on a 390px phone -- six panels is already two rows.
 */
function rngiSlotCount(owned = []) {
  let n = 1;
  for (const id of owned || []) {
    const p = RNGI_PRODUCT_BY_ID[id];
    if (p && p.kind === "draw-slot") n = Math.max(n, p.value || 1);
  }
  return Math.max(1, Math.min(RNGI_MAX_SLOTS, n));
}

/** Permanent luck, as a percentage of an extra draw.
 *
 *  "Highest owned wins" rather than additive, so buying the ladder out of
 *  order (or a save that lists them oddly) can never read as 250%. */
function rngiLuck(owned = []) {  let pct = 0;
  for (const id of owned || []) {
    const p = RNGI_PRODUCT_BY_ID[id];
    if (p && p.kind === "luck") pct = Math.max(pct, p.value || 0);
  }
  return pct;
}

/** The label for a draw that beat the visible slots.
 *
 *  v70: `rngiRunDraws` sets `winner` to the id of the pick that produced the
 *  kept number, and one of those picks has the id "luck" -- permanent luck is
 *  not a skill, so it is not in RNGI_SKILL_BY_ID. Looking it up blindly threw
 *  `Cannot read properties of undefined (reading 'name')` from inside render,
 *  which is the crash panel he saw, and before the panel it was the black
 *  screen. Twelve percent of presses with one luck item owned land here.
 *
 *  Returns null rather than throwing for anything unrecognised: a stale or
 *  unknown id should cost a label, never the whole screen.
 */
function rngiWinnerLabel(winner) {
  if (!winner) return null;
  if (winner === "luck") return "a luck draw";
  const s = RNGI_SKILL_BY_ID[winner];
  // typeof, not truthiness: "constructor" and "__proto__" are truthy keys on
  // any object literal, so a plain ?. would still hand back undefined.
  return s && typeof s.name === "string" ? s.name : null;
}

/** A companion's EP multiplier, or 1. Same rule again: a stale id is worth
 *  nothing rather than a crash. */
function rngiPetMult(id) {
  const p = id ? RNGI_PET_BY_ID[id] : null;
  return p && typeof p.multiplier === "number" ? p.multiplier : 1;
}

/** A companion's display name, or null. Same rule: no throw for a stale id. */
function rngiPetName(id) {
  const p = id ? RNGI_PET_BY_ID[id] : null;
  return p && typeof p.name === "string" ? p.name : null;
}

/** How many EXTRA draws this press gets. 175% is one guaranteed extra plus a
 *  75% shot at a second -- the fractional part is a real coin flip, not a
 *  rounding. */
function rngiLuckDraws(pct, rand) {
  const whole = Math.floor(pct / 100);
  const frac = (pct % 100) / 100;
  return whole + (frac > 0 && rngiUnit(rand) < frac ? 1 : 0);
}

function rngiOfflineSettings(owned = []) {
  let intervalMS = RNGI_BASE_OFFLINE_MS, cap = RNGI_BASE_OFFLINE_CAP;
  for (const id of owned) {
    const p = RNGI_PRODUCT_BY_ID[id];
    if (!p) continue;
    if (p.kind === "offline") intervalMS = Math.min(intervalMS, p.value);
    if (p.kind === "offline-cap") cap = Math.max(cap, p.value);
  }
  return { intervalMS, cap };
}

/** Flywheel: every N rolls in a row without stopping, the next one banks more.
 *  Three tiers, each strictly better than the last. */
function rngiFlywheel(owned = [], streak = 0) {
  const tier = owned.includes("flywheel-3") ? 3 : owned.includes("flywheel-2") ? 2 : owned.includes("flywheel") ? 1 : 0;
  if (!tier) return { tier: 0, step: 0, bonus: 1, cap: 1, next: 0 };
  const step = [0, 10, 8, 6][tier];
  const per = [0, 0.02, 0.03, 0.05][tier];
  const cap = [1, 1.3, 1.6, 2][tier];
  const steps = Math.floor(Math.max(0, streak) / step);
  return { tier, step, bonus: Math.min(cap, 1 + steps * per), cap, next: step - (Math.max(0, streak) % step) };
}

/** Everything that multiplies BANKED EP -- never the scored EP of a number,
 *  never the draw. Two players rolling 142,857 always score the same; only
 *  what lands in the wallet differs. That boundary is the whole reason the
 *  rank and percentile figures stay comparable. */
function rngiWalletMult(state) {
  // v70: one lookup through rngiPetMult so there is a single place that can
  // decide what a missing or stale companion id is worth (nothing).
  const pet = rngiPetMult(state.wearing);
  const rebirth = 1 + 0.02 * Math.max(0, state.rebirths || 0);
  const prestige = 1 + 0.1 * Math.max(0, state.prestiges || 0);
  const rollback = 1 + 0.25 * Math.max(0, state.rollbacks || 0);
  const surplus = 1 + Math.max(0, state.surplusPct || 0) / 100;
  const fly = rngiFlywheel(state.owned, state.streak).bonus;
  return { pet, rebirth, prestige, rollback, surplus, flywheel: fly,
           total: pet * rebirth * prestige * rollback * surplus * fly };
}

// ---- the shop --------------------------------------------------------------

function rngiCatalogueItem(id) {
  if (RNGI_PRODUCT_BY_ID[id]) return { ...RNGI_PRODUCT_BY_ID[id] };
  const pet = RNGI_PET_BY_ID[id];
  if (pet) return { id: pet.id, kind: "companion", name: pet.name, price: pet.price, desc: pet.desc, requires: null };
  const skill = RNGI_SKILL_BY_ID[id];
  if (skill && skill.price) return { id: skill.id, kind: "skill", name: skill.name, price: skill.price, desc: skill.desc, requires: null };
  return null;
}

function rngiOwns(state, id) {
  return (state.owned || []).includes(id) ||
         (state.pets || []).includes(id) ||
         (state.skills || []).includes(id);
}

function rngiUnlocked(state, id) {
  const item = rngiCatalogueItem(id);
  if (!item) return false;
  return !item.requires || (state.owned || []).includes(item.requires);
}

/** The skill shelf is a stall, not a catalogue: three shop skills on sale at
 *  once, rotating every five minutes. Derived from the clock on every read so
 *  two tabs and a reload always agree, and nothing has to be stored. */
function rngiSkillStockWindow(now) {
  return Math.floor(now / RNGI_SKILL_STOCK_MS);
}

function rngiSkillStock(windowIndex, owned = [], size = RNGI_SKILL_STOCK_SIZE) {
  const pool = RNGI_SKILLS.filter((s) => s.source === "shop" && s.price > 0 && !owned.includes(s.id));
  if (pool.length <= size) return pool.map((s) => s.id);
  const out = [];
  // a cheap deterministic shuffle keyed on the window, so the stall looks
  // random but every device computes the same three
  let seed = (windowIndex * 2654435761) >>> 0;
  const taken = new Set();
  while (out.length < size) {
    seed = (Math.imul(seed ^ (seed >>> 15), 2246822507) + 374761393) >>> 0;
    const i = seed % pool.length;
    if (taken.has(i)) continue;
    taken.add(i);
    out.push(pool[i].id);
  }
  return out;
}

/** A pet's signature skill unlocks by owning the pet, not by buying it. */
function rngiAvailableSkills(state, now) {
  const stock = rngiSkillStock(rngiSkillStockWindow(now), state.skills || []);
  const fromPets = RNGI_SKILLS.filter((s) => s.source === "pet" && (state.pets || []).includes(s.petId)).map((s) => s.id);
  const fromRebirth = (state.rebirths || 0) > 0
    ? RNGI_SKILLS.filter((s) => s.id.startsWith("reborn-")).map((s) => s.id) : [];
  return [...new Set([...stock, ...fromPets, ...fromRebirth])];
}

function rngiBuy(state, id, now = Date.now()) {
  const item = rngiCatalogueItem(id);
  if (!item) return state;
  if (rngiOwns(state, id)) return state;
  if (!rngiUnlocked(state, id)) return state;
  if (item.kind === "skill" && !rngiAvailableSkills(state, now).includes(id)) return state;
  if ((state.ep || 0) < item.price) return state;

  const next = { ...state, ep: state.ep - item.price, spent: (state.spent || 0) + item.price };
  if (item.kind === "companion") {
    next.pets = [...(state.pets || []), id];
    if (!state.wearing) next.wearing = id;
  } else if (item.kind === "skill") {
    next.skills = [...(state.skills || []), id];
  } else {
    next.owned = [...(state.owned || []), id];
    if (item.kind === "aura") next.aura = id;
  }
  return next;
}

// ---- rolling ---------------------------------------------------------------

/** Uniform over 0..1,000,000 with no modulo bias. Falls back to Math.random
 *  only where crypto is absent, which in practice is never on his phone. */
function rngiDraw(rand) {
  if (rand) return Math.floor(rand() * (RNG_MAX + 1));
  const c = typeof crypto !== "undefined" && crypto.getRandomValues ? crypto : null;
  if (!c) return Math.floor(Math.random() * (RNG_MAX + 1));
  const span = RNG_MAX + 1;
  const limit = Math.floor(0x100000000 / span) * span;
  const word = new Uint32Array(1);
  do { c.getRandomValues(word); } while (word[0] >= limit);
  return word[0] % span;
}

function rngiUnit(rand) {
  if (rand) return rand();
  const c = typeof crypto !== "undefined" && crypto.getRandomValues ? crypto : null;
  if (!c) return Math.random();
  const word = new Uint32Array(1);
  c.getRandomValues(word);
  return word[0] / 0x100000000;
}

/** Turns the armed skills into a draw plan, then runs it.
 *
 *  One rule covers every draw-modifying skill: take this many ordinary,
 *  independent draws and keep the best. A floor skill stops early the moment
 *  a draw clears its bar -- the unspent draws are simply not taken. Every
 *  number kept is paid for; the best one is the roll you see.
 */
function rngiPlanDraws(armed, luckPct = 0, rand = null) {
  const picks = [];
  for (const id of armed) {
    const s = RNGI_SKILL_BY_ID[id];
    if (!s) continue;
    if (s.kind === "best-of") picks.push({ id, attempts: s.attempts || 2, floor: 0 });
    else if (s.kind === "floor") picks.push({ id, attempts: s.attempts || 3, floor: s.floor || 0 });
  }
  // Luck rides along as one more best-of pick. rngiRunDraws already compares
  // every pick against the roll's own ordinary draw and keeps the highest, so
  // luck composes with an armed Double Vision instead of fighting it.
  const extra = rngiLuckDraws(luckPct, rand);
  if (extra > 0) picks.push({ id: "luck", attempts: extra, floor: 0 });
  return picks;
}

function rngiRunDraws(picks, rand, slotCount = 1) {
  const draws = [];
  const all = [];
  const slots = [];
  let best = null, winner = null;
  for (const pick of picks) {
    const budget = Math.min(pick.attempts, RNGI_SKILL_MAX_DRAWS - draws.length);
    let bestHere = null;
    for (let a = 0; a < budget; a++) {
      const n = rngiDraw(rand);
      draws.push(n);
      const scored = rngiScore(n);
      all.push({ ...scored, from: pick.id });
      if (!bestHere || scored.ep > bestHere.ep) bestHere = scored;
      if (pick.floor > 0 && scored.ep >= pick.floor) break;
    }
    if (!bestHere) continue;
    if (!best || bestHere.ep > best.ep) { best = bestHere; winner = pick.id; }
  }
  // The slots draw last and are the only draws the user sees. Each one is an
  // ordinary, independent draw; the highest-EP of them is the roll and the
  // only one paid for. Strictly greater, so a tie keeps the skill's number --
  // the same rule the single plain draw used before slots existed.
  const panels = Math.max(1, Math.min(RNGI_MAX_SLOTS, slotCount || 1));
  for (let s = 0; s < panels; s++) {
    const n = rngiDraw(rand);
    draws.push(n);
    const scored = rngiScore(n);
    slots.push(scored);
    all.push({ ...scored, from: "slot" });
    if (!best || scored.ep > best.ep) { best = scored; winner = null; }
  }
  return { draws, result: best, winner, slots, all };
}

/** Which armed skills do what to the banked total, and to the cooldown. */
function rngiSkillEffects(armed) {
  let wallet = 1, overdrive = 1, petLuck = 1, waive = false;
  for (const id of armed) {
    const s = RNGI_SKILL_BY_ID[id];
    if (!s) continue;
    if (s.kind === "wallet") wallet *= s.value || 1;
    if (s.kind === "overdrive") overdrive = Math.max(overdrive, s.value || 1);
    if (s.kind === "pet-luck") petLuck = Math.max(petLuck, s.value || 1);
    if (s.kind === "waive") waive = true;
  }
  return { wallet, overdrive, petLuck, waive };
}

/** A companion turning up is its own sample. It never consumes, biases or
 *  correlates with the draw that produced the number. */
function rngiPetDrop(state, luck, rand) {
  const missing = RNGI_PETS.filter((p) => !(state.pets || []).includes(p.id));
  if (!missing.length) return null;
  if (rngiUnit(rand) >= Math.min(1, RNGI_PET_DROP_CHANCE * luck)) return null;
  const total = missing.reduce((s, p) => s + p.dropWeight, 0);
  let cursor = rngiUnit(rand) * total;
  for (const pet of missing) {
    cursor -= pet.dropWeight;
    if (cursor <= 0) return pet.id;
  }
  return missing[missing.length - 1].id;
}

/** Resolves one press of GENERATE into everything that press changes.
 *  Pure: takes the state and a randomness source, returns the next state and
 *  an outcome for the UI to animate. Nothing here reads the clock or the DOM.
 */
function rngiRoll(state, now = Date.now(), rand = null) {
  const armed = (state.armed || []).filter((id) => RNGI_SKILL_BY_ID[id]);
  const fx = rngiSkillEffects(armed);
  const luckPct = rngiLuck(state.owned);
  const slots = rngiSlotCount(state.owned);
  const run = rngiRunDraws(rngiPlanDraws(armed, luckPct, rand), rand, slots);
  const { draws, result, winner } = run;

  const mult = rngiWalletMult(state);
  const banked = Math.round(result.ep * mult.total * fx.wallet);
  const { revealMS, cooldownMS } = rngiRollSettings(state.owned);
  const drop = rngiPetDrop(state, fx.petLuck, rand);

  const seen = { ...(state.seen || {}) };
  const fresh = [];
  for (const b of result.earned) {
    if (!seen[b.id]) fresh.push(b.id);
    seen[b.id] = (seen[b.id] || 0) + 1;
  }

  const streak = (state.streak || 0) + fx.overdrive;
  const entry = { n: result.n, ep: result.ep, banked, at: now, band: result.band.key };
  const next = {
    ...state,
    ep: (state.ep || 0) + banked,
    earned: (state.earned || 0) + banked,
    lifetime: (state.lifetime || 0) + banked,
    rolls: (state.rolls || 0) + 1,
    totalRolls: (state.totalRolls || 0) + 1,
    draws: (state.draws || 0) + draws.length,
    streak,
    seen,
    armed: [],
    charges: rngiSpendCharges(state.charges, armed),
    best: !state.best || result.ep > state.best.ep ? { n: result.n, ep: result.ep } : state.best,
    history: [...(state.history || []), entry].slice(-RNGI_HISTORY_MAX),
    pets: drop ? [...(state.pets || []), drop] : state.pets,
    wearing: state.wearing || drop || null,
    revealUntil: now + revealMS,
    cooldownUntil: now + revealMS + (fx.waive ? 0 : cooldownMS),
    lastRollAt: now,
  };
  // The slot panels and the luck race are presentation only: they describe
  // draws that already happened and were already scored. Nothing downstream
  // may read `slots` or `race` to decide a number, a badge, an EP or a band.
  const panels = run.slots;
  const race = run.all.filter((d) => d.from !== "slot" && d.from !== "luck")
    .concat(run.all.filter((d) => d.from === "luck"));
  return {
    state: next,
    outcome: {
      result, banked, mult, fx, draws, winner, drop, fresh, revealMS,
      cooldownMS: fx.waive ? 0 : cooldownMS,
      panels,
      race,
      keptIndex: panels.findIndex((p) => p.n === result.n && p.ep === result.ep),
    },
  };
}

/** A skill is consumed by firing. Charges are per skill and refill by rolling
 *  -- see rngiChargeTick. */
function rngiSpendCharges(charges, armed) {
  const next = { ...(charges || {}) };
  for (const id of armed) next[id] = 0;
  return next;
}

/** Every roll charges every owned skill by one. A skill is ready when its
 *  charge reaches the number on its card. */
function rngiChargeTick(state, by = 1) {
  const charges = { ...(state.charges || {}) };
  for (const id of state.skills || []) {
    const s = RNGI_SKILL_BY_ID[id];
    if (!s) continue;
    charges[id] = Math.min(s.charges, (charges[id] || 0) + by);
  }
  for (const s of RNGI_SKILLS) {
    if (s.source !== "pet" || !(state.pets || []).includes(s.petId)) continue;
    charges[s.id] = Math.min(s.charges, (charges[s.id] || 0) + by);
  }
  return charges;
}

function rngiSkillReady(state, id) {
  const s = RNGI_SKILL_BY_ID[id];
  if (!s) return false;
  return ((state.charges || {})[id] || 0) >= s.charges;
}

function rngiOwnedSkills(state) {
  const fromShop = (state.skills || []).filter((id) => RNGI_SKILL_BY_ID[id]);
  const fromPets = RNGI_SKILLS.filter((s) => s.source === "pet" && (state.pets || []).includes(s.petId)).map((s) => s.id);
  return [...new Set([...fromShop, ...fromPets])];
}

function rngiRackSize(state) {
  // one bay by default, two more buyable
  return 1 + ((state.owned || []).includes("skill-bay-1") ? 1 : 0) + ((state.owned || []).includes("skill-bay-2") ? 1 : 0);
}

// ---- offline ---------------------------------------------------------------

/** EP that accrued while the app was shut.
 *
 *  Needs Offline Roller. Pays the MEDIAN roll rather than the mean: the mean
 *  is inflated by jackpots nobody actually hit, and paying it would make
 *  closing the app more profitable than opening it. Capped, and the cap is
 *  what the Vault upgrades raise.
 */
function rngiOfflineGains(state, now = Date.now()) {
  if (!(state.owned || []).includes("offline-roller")) return null;
  const since = state.lastSeen || 0;
  if (!since || now <= since) return null;
  const { intervalMS, cap } = rngiOfflineSettings(state.owned);
  const rolls = Math.min(cap, Math.floor((now - since) / intervalMS));
  if (rolls < 1) return null;
  const mult = rngiWalletMult({ ...state, streak: 0 });
  const ep = Math.round(rolls * RNGI_MEDIAN_EP * mult.total);
  return { rolls, ep, cap, capped: rolls >= cap, awayMS: now - since };
}

const RNGI_MEDIAN_EP = 5801;   // the exact median of the full distribution

function rngiClaimOffline(state, gains, now = Date.now()) {
  if (!gains) return { ...state, lastSeen: now };
  return {
    ...state,
    ep: (state.ep || 0) + gains.ep,
    earned: (state.earned || 0) + gains.ep,
    lifetime: (state.lifetime || 0) + gains.ep,
    totalRolls: (state.totalRolls || 0) + gains.rolls,
    offlineRolls: (state.offlineRolls || 0) + gains.rolls,
    lastSeen: now,
  };
}

// ---- rebirth, prestige, rollback -------------------------------------------

/** The reset ladder.
 *
 *  Badge fractions are the original's. The EP gates are the original's x4,
 *  and that multiplier is the only balance change in the port. Reason, with
 *  the measurement behind it: the clock here runs 15x faster, so the original
 *  250,000 EP first rung works out at about 12 rolls -- 84 seconds -- which
 *  means you would be offered a rebirth before you had bought anything. x4
 *  puts the first rung near six minutes and the third prestige near eleven
 *  hours, which is the shape the original has.
 *
 *  The badge gates are deliberately NOT scaled: they are clock-independent,
 *  and they are what makes the end of the ladder long. Rollback needs 177 of
 *  235 badges, which measures out at ~63,000 rolls however fast they are. */
const RNGI_GATE_SCALE = 4;
const RNGI_REBIRTH_STEPS = [
  { badges: 0.2, ep: 250000 * RNGI_GATE_SCALE },
  { badges: 0.25, ep: 600000 * RNGI_GATE_SCALE },
  { badges: 0.3, ep: 1500000 * RNGI_GATE_SCALE },
  { badges: 0.35, ep: 3500000 * RNGI_GATE_SCALE },
  { badges: 0.4, ep: 7500000 * RNGI_GATE_SCALE },
  { badges: 0.45, ep: 15000000 * RNGI_GATE_SCALE },
];
const RNGI_PRESTIGE_STEP = { badges: 0.5, ep: 30000000 * RNGI_GATE_SCALE };
const RNGI_ROLLBACK_STEP = { badges: 0.75, ep: 60000000 * RNGI_GATE_SCALE };
const RNGI_PRESTIGE_LIMIT = 3;
const RNGI_REBIRTH_VISIBLE_AT = Math.ceil(RNGI_BADGE_TOTAL * 0.15);

function rngiDiscovered(state) {
  return Object.keys(state.seen || {}).length;
}

/** What the next reset asks for, and whether it is reachable yet.
 *  Returns null once the whole ladder is finished. */
function rngiResetGate(state) {
  const done = state.rebirths || 0;
  const prestiges = state.prestiges || 0;
  const badges = rngiDiscovered(state);
  const earned = state.earned || 0;

  let kind, step;
  if (done < RNGI_REBIRTH_STEPS.length) { kind = "rebirth"; step = RNGI_REBIRTH_STEPS[done]; }
  else if (prestiges < RNGI_PRESTIGE_LIMIT) { kind = "prestige"; step = RNGI_PRESTIGE_STEP; }
  else { kind = "rollback"; step = RNGI_ROLLBACK_STEP; }

  const needBadges = Math.ceil(RNGI_BADGE_TOTAL * step.badges);
  return {
    kind, needBadges, needEp: step.ep, badges, earned,
    ready: badges >= needBadges && earned >= step.ep,
    visible: badges >= RNGI_REBIRTH_VISIBLE_AT,
    bonus: kind === "rebirth" ? 2 : kind === "prestige" ? 10 : 25,
  };
}

/** Overshoot pays. A quarter of the EP earned above the gate carries into the
 *  next cycle, and every full 5,000,000 of surplus adds a permanent +1% to
 *  banked EP, capped at +5% per reset. Without this, every roll taken after
 *  the gate was met would be dead weight. */
function rngiSurplus(earned, gate) {
  const surplus = Math.max(0, (earned || 0) - Math.max(0, gate || 0));
  if (!surplus) return { surplus: 0, starter: 0, bankedPct: 0 };
  return {
    surplus,
    starter: Math.floor(surplus * 0.25),
    bankedPct: Math.min(5, Math.floor(surplus / (5000000 * RNGI_GATE_SCALE))),
  };
}

/** Resets the cycle. The COLLECTION, the companions and every permanent
 *  multiplier survive -- a rebirth restarts the run, not the account. */
function rngiReset(state, now = Date.now()) {
  const gate = rngiResetGate(state);
  if (!gate || !gate.ready) return state;
  const { starter, bankedPct } = rngiSurplus(state.earned, gate.needEp);

  const rebirths = gate.kind === "rebirth" ? (state.rebirths || 0) + 1 : (state.rebirths || 0);
  const prestiges = gate.kind === "prestige" ? (state.prestiges || 0) + 1 : (state.prestiges || 0);
  const rollbacks = gate.kind === "rollback" ? (state.rollbacks || 0) + 1 : (state.rollbacks || 0);
  const base = 250000 * RNGI_GATE_SCALE * rebirths + 1000000 * RNGI_GATE_SCALE * prestiges;

  return {
    ...state,
    ep: base + starter,
    earned: 0,
    rolls: 0,
    streak: 0,
    owned: [],                       // the shop is re-bought every cycle
    armed: [],
    charges: {},
    skills: gate.kind === "rebirth" ? state.skills : [],
    best: null,
    history: [],
    aura: null,
    rebirths, prestiges, rollbacks,
    surplusPct: (state.surplusPct || 0) + bankedPct,
    cycles: [...(state.cycles || []), { kind: gate.kind, at: now, earned: state.earned || 0, rolls: state.rolls || 0 }].slice(-20),
    revealUntil: 0,
    cooldownUntil: 0,
  };
}

// ---- formatting ------------------------------------------------------------

/** 1,234,567 EP is unreadable at 9px on a phone; 1.23M is not. Exact below
 *  10,000 because that is where the difference still means something. */
function rngiEP(n) {
  const v = Math.round(n || 0);
  if (v < 10000) return rngGroup(v);
  if (v < 1000000) return `${(v / 1000).toFixed(v < 100000 ? 1 : 0)}K`;
  if (v < 1000000000) return `${(v / 1000000).toFixed(v < 10000000 ? 2 : 1)}M`;
  return `${(v / 1000000000).toFixed(2)}B`;
}

function rngiDuration(ms) {
  const s = Math.max(0, Math.round(ms / 100) / 10);
  return s >= 10 ? `${Math.round(s)}s` : `${s}s`;
}

// ---- the reveal choreography (v49) -----------------------------------------
//
// Ported from RNGdle Infinite's roll-timeline.js, which in turn implements the
// observable timing spec from the rngdle-ep-calculator README. The shape is
// theirs; only the total duration differs, because this build's clock runs
// 15x faster.
//
// The reference choreography is: digits land one at a time and ACCELERATING
// (the gap between them grows as the square of how far through you are, so
// the last digits feel like they are being dragged out), then the number
// collapses, then badges arrive in groups, then the EP total, then the
// rarity band slams in, then the stats. Every stage is then scaled to fit
// whatever reveal length the player has bought.
//
// Pure and exported so the pacing can be asserted instead of eyeballed.

const RNGI_SCRAMBLE_MS = 100;
const RNGI_SETTLE_MS = 400;
const RNGI_PULSE_MS = 700;

function rngiReferenceTimeline(digitCount, badgeGroupCount) {
  const slots = Math.max(6, digitCount);
  const digitTimes = [2000];
  for (let i = 1; i < slots; i++) {
    digitTimes.push(digitTimes[i - 1] + 1000 + 1000 * Math.pow((i - 1) / (slots - 1), 2));
  }
  const collapse = digitTimes[digitTimes.length - 1];
  let time = collapse + 1000;
  const badgeTimes = [];
  const groups = Math.max(1, badgeGroupCount);
  for (let i = 0; i < groups; i++) {
    badgeTimes.push(time);
    if (i < groups - 1) time += 500 + 1000 * Math.pow(i / (groups - 1), 1.5);
  }
  const summary = time + 1500;
  const rarity = summary + 1000;
  const stats = rarity + 250;
  const end = stats + 1000;
  return { slots, digitTimes, collapse, badgeTimes, summary, rarity, stats, end };
}

/** The reference choreography, squeezed into the duration actually bought. */
function rngiTimeline(digitCount, badgeGroupCount, duration) {
  const total = Number.isFinite(duration) && duration > 0 ? duration : RNGI_BASE_REVEAL_MS;
  const ref = rngiReferenceTimeline(digitCount, badgeGroupCount);
  const scale = total / ref.end;
  const out = {};
  for (const [k, v] of Object.entries(ref)) {
    out[k] = k === "slots" ? v : Array.isArray(v) ? v.map((t) => t * scale) : v * scale;
  }
  return {
    ...out,
    end: total,
    scale,
    settleMS: RNGI_SETTLE_MS * scale,
    pulseMS: RNGI_PULSE_MS * scale,
    scrambleMS: Math.max(40, RNGI_SCRAMBLE_MS * scale),
  };
}

/** The only moments the reveal needs React to wake up for. Digit scrambling
 *  runs on its own interval; a 40Hz re-render of the whole tool for four
 *  seconds is how an animation becomes a battery complaint. */
function rngiCueTimes(t) {
  const cues = [
    ...t.digitTimes,
    ...t.digitTimes.map((x) => x + t.settleMS),
    t.collapse + t.pulseMS,
    ...t.badgeTimes,
    t.summary, t.rarity, t.rarity + t.pulseMS, t.stats, t.end,
  ];
  return [...new Set(cues.map((x) => Math.round(x)))].filter((x) => x >= 0).sort((a, b) => a - b);
}

/** Which stage the reveal is in at `elapsed`. One function, so the UI and the
 *  tests agree about what "the badges are showing" means. */
function rngiRevealState(t, elapsed) {
  const landed = t.digitTimes.filter((x) => elapsed >= x).length;
  return {
    landed,
    spinning: landed < t.slots,
    badgeGroups: t.badgeTimes.filter((x) => elapsed >= x).length,
    showSummary: elapsed >= t.summary,
    showRarity: elapsed >= t.rarity,
    showStats: elapsed >= t.stats,
    done: elapsed >= t.end,
    collapsing: elapsed >= t.collapse && elapsed < t.collapse + t.pulseMS,
    popping: elapsed >= t.rarity && elapsed < t.rarity + t.pulseMS,
  };
}


const STORAGE_KEY_RNGI = "tasksh.rngdle.v2";

const RNGI_BLANK = {
  ep: 0, earned: 0, lifetime: 0, spent: 0,
  rolls: 0, totalRolls: 0, offlineRolls: 0, draws: 0, streak: 0,
  owned: [], pets: [], wearing: null, skills: [], armed: [], charges: {},
  seen: {}, best: null, history: [], cycles: [],
  rebirths: 0, prestiges: 0, rollbacks: 0, surplusPct: 0,
  aura: null, autoRoll: false,
  revealUntil: 0, cooldownUntil: 0, lastRollAt: 0, lastSeen: 0,
};

function loadRngi() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_RNGI) || "null");
    if (!raw || typeof raw !== "object") return { ...RNGI_BLANK };
    const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
    const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
    return {
      ...RNGI_BLANK,
      ...raw,
      ep: Math.max(0, num(raw.ep)),
      earned: Math.max(0, num(raw.earned)),
      lifetime: Math.max(0, num(raw.lifetime)),
      rolls: Math.max(0, num(raw.rolls)),
      totalRolls: Math.max(0, num(raw.totalRolls)),
      streak: Math.max(0, num(raw.streak)),
      owned: list(raw.owned).filter((id) => RNGI_PRODUCT_BY_ID[id]),
      pets: list(raw.pets).filter((id) => RNGI_PET_BY_ID[id]),
      skills: list(raw.skills).filter((id) => RNGI_SKILL_BY_ID[id]),
      armed: list(raw.armed).filter((id) => RNGI_SKILL_BY_ID[id]),
      seen: raw.seen && typeof raw.seen === "object" ? raw.seen : {},
      history: Array.isArray(raw.history) ? raw.history.slice(-RNGI_HISTORY_MAX) : [],
      wearing: RNGI_PET_BY_ID[raw.wearing] ? raw.wearing : null,
      aura: RNGI_PRODUCT_BY_ID[raw.aura] ? raw.aura : null,
    };
  } catch {
    return { ...RNGI_BLANK };
  }
}

function saveRngi(state) {
  try { localStorage.setItem(STORAGE_KEY_RNGI, JSON.stringify(state)); } catch {}
}

/** A ticking "now" that only runs while something is actually counting down.
 *  A permanent 100ms interval behind an idle screen is the kind of thing that
 *  shows up as battery drain and never as a bug report. */
function useRngiTick(active, ms = 80) {
  const [, force] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => force((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [active, ms]);
  return Date.now();
}

// ---- small pieces ----------------------------------------------------------

function RngiBar({ frac, className = "" }) {
  return (
    <div className={`rngi-bar ${className}`}>
      <span style={{ width: `${Math.max(0, Math.min(1, frac)) * 100}%` }} />
    </div>
  );
}

/** The box before you have rolled anything.
 *
 *  It used to be a small infinity glyph and two lines of prose in a large
 *  empty rectangle — the first thing you see on opening the tool, and
 *  completely dead. Now it is the machine, idling: the same seven slots,
 *  churning, waiting to be stopped. Costs one interval and stops itself when
 *  the tab is hidden or the user has asked for less motion.
 */
function RngiIdleDigits({ aura }) {
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const glyphs = aura === "scramble" ? RNGI_SCRAMBLE_WILD : RNGI_SCRAMBLE_GLYPHS;
  const [row, setRow] = useState(() => Array(7).fill("0"));
  useEffect(() => {
    if (reduced) return;
    let alive = true;
    const spin = () => setRow(Array.from({ length: 7 }, () => pickRandom(glyphs)));
    const t = setInterval(() => { if (!document.hidden && alive) spin(); }, 110);
    spin();
    return () => { alive = false; clearInterval(t); };
  }, [glyphs, reduced]);
  return (
    <div className="rngi-idle">
      <div className="rngi-digits idling" aria-hidden="true">
        {row.map((c, i) => <span key={i} className="rngi-digit scrambling">{c}</span>)}
      </div>
      <div className="rngi-idle-msg">0 to 1,000,000 · no limit, no seed, no picking</div>
    </div>
  );
}

/** A clock that only wakes React at the moments something changes.
 *
 *  The reveal has about 23 of them across its whole length. Re-rendering the
 *  tool at 40Hz for four seconds instead is how an animation turns into a
 *  battery complaint — and on a phone it is also how it starts dropping
 *  frames. Digit scrambling runs on its own interval inside the digit row.
 */
function useRevealClock(timeline, startedAt, active) {
  const [elapsed, setElapsed] = useState(() => (startedAt ? Date.now() - startedAt : 0));
  useEffect(() => {
    if (!active || !timeline || !startedAt) return;
    const cues = rngiCueTimes(timeline);
    const timers = cues.map((at) => {
      const wait = startedAt + at - Date.now();
      if (wait < -2000) return null;
      return setTimeout(() => setElapsed(Date.now() - startedAt), Math.max(0, wait));
    }).filter(Boolean);
    setElapsed(Date.now() - startedAt);
    return () => timers.forEach(clearTimeout);
  }, [timeline, startedAt, active]);
  return elapsed;
}

const RNGI_SCRAMBLE_GLYPHS = "0123456789";
const RNGI_SCRAMBLE_WILD = "0123456789#%&@$?*/\\";

/** The number, revealed one digit at a time.
 *
 *  Seven fixed slots, right-aligned, with the leading ones blanked for a
 *  short number — so 777 lands in the same place every roll and the box does
 *  not jump about between rolls. A slot that has not landed is scrambling; a
 *  slot that just landed plays `digit-land` for settleMS.
 */
function RngiDigits({ value, timeline, elapsed, aura, tier }) {
  const target = String(value);
  const slots = timeline ? timeline.slots : 7;
  const pad = slots - target.length;
  const st = timeline ? rngiRevealState(timeline, elapsed) : { landed: slots, spinning: false };
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const done = reduced ? slots : st.landed;

  const [scramble, setScramble] = useState(() => Array(8).fill("?"));
  const glyphs = aura === "scramble" ? RNGI_SCRAMBLE_WILD : RNGI_SCRAMBLE_GLYPHS;
  useEffect(() => {
    if (!st.spinning || reduced) return;
    const every = Math.max(40, timeline ? timeline.scrambleMS : 100);
    const t = setInterval(
      () => setScramble(Array.from({ length: 8 }, () => pickRandom(glyphs))),
      every
    );
    return () => clearInterval(t);
  }, [st.spinning, timeline, glyphs, reduced]);

  return (
    <div className={`rngi-digits ${st.spinning ? "spinning" : "settled"} ${st.collapsing ? "collapse" : ""} t-${tier || "none"}`}
         aria-label={rngGroup(value)}>
      {Array.from({ length: slots }, (_, i) => {
        const landed = i < done;
        const blank = landed && i < pad;
        const settling = landed && !blank && timeline &&
          elapsed < timeline.digitTimes[i] + timeline.settleMS;
        return (
          <span key={i}
                className={`rngi-digit ${blank ? "blank" : ""} ${!landed ? "scrambling" : ""} ${settling ? "settling" : ""}`}>
            {blank ? "\u00a0" : landed ? target[i - pad] : scramble[i]}
          </span>
        );
      })}
    </div>
  );
}

function RngiBadgeChip({ badge, dim, note, drop, index = 0 }) {
  return (
    <div className={`rngi-chip ${RNG_TIER_CLASS[badge.tier]} ${dim ? "dim" : ""} ${drop ? "drop" : ""}`}
         style={drop ? { animationDelay: `${Math.min(index, 8) * 45}ms` } : undefined}>
      <span className="rngi-chip-ico">{badge.emoji}</span>
      <span className="rngi-chip-body">
        <span className="rngi-chip-name">{badge.label}</span>
        <span className="rngi-chip-note">{note || badge.desc}</span>
      </span>
      <span className="rngi-chip-ep">{rngiEP(badge.ep)}</span>
    </div>
  );
}

/** One panel of a multi-slot roll.
 *
 *  Every panel draws its own number and every panel is shown. The one that
 *  scored highest is the roll; the rest are still readable, because a losing
 *  panel is the only proof that the slot actually did something. Scrambling
 *  runs on this component's own interval, like RngiDigits, so a six-panel
 *  roll does not re-render the whole tool five times a second.
 */
function RngiSlotPanel({ slot, index, kept, elapsed, revealing, reduced }) {
  const landAt = 260 + index * 150;
  const landed = reduced || !revealing || elapsed >= landAt;
  const [scramble, setScramble] = useState(() => "??????");
  useEffect(() => {
    if (landed || reduced) return;
    const t = setInterval(
      () => setScramble(Array.from({ length: 6 }, () => pickRandom(RNGI_SCRAMBLE_GLYPHS)).join("")),
      90
    );
    return () => clearInterval(t);
  }, [landed, reduced]);
  return (
    <div
      className={`rngi-slot ${kept ? "kept" : "spare"} t-${slot.band.key} ${landed ? "landed" : "spinning"}`}
      style={{ animationDelay: `${index * 70}ms` }}
      aria-label={`slot ${index + 1}: ${slot.n}, ${slot.ep} EP${kept ? ", kept" : ""}`}
    >
      <span className="rngi-slot-n">{landed ? slot.n : scramble}</span>
      <span className="rngi-slot-ep">{landed ? `${rngiEP(slot.ep)} EP` : "· · ·"}</span>
      <span className="rngi-slot-tag">{kept ? "KEPT" : landed ? "dropped" : ""}</span>
    </div>
  );
}

// ---- the roll screen -------------------------------------------------------

function RngiRoll({ state, setState, outcome, setOutcome }) {
  const [offline, setOffline] = useState(null);
  const settings = rngiRollSettings(state.owned);
  const now = useRngiTick(Date.now() < state.cooldownUntil);

  const revealing = now < state.revealUntil;
  const cooling = now < state.cooldownUntil;
  const revealFrac = revealing && outcome
    ? 1 - (state.revealUntil - now) / Math.max(1, outcome.revealMS)
    : 1;

  // offline earnings are claimed on open, not silently banked, so the number
  // is something you are told rather than something you have to notice
  useEffect(() => {
    const gains = rngiOfflineGains(state, Date.now());
    if (gains) setOffline(gains);
    else setState((s) => ({ ...s, lastSeen: Date.now() }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // keep lastSeen fresh while the tool is open, so closing it is the only
  // thing that starts the offline clock
  useEffect(() => {
    const t = setInterval(() => setState((s) => ({ ...s, lastSeen: Date.now() })), 20000);
    return () => clearInterval(t);
  }, [setState]);

  const roll = useCallback(() => {
    const at = Date.now();
    if (at < state.cooldownUntil) { sound.error(); return; }
    markStage("roll:start");
    const { state: next, outcome: o } = rngiRoll(state, at);
    markStage("roll:scored");
    setState({ ...next, charges: rngiChargeTick(next, o.fx.overdrive) });
    markStage("roll:state-set");
    setOutcome(o);
    // the sweep lasts exactly as long as the reveal, and the chord that ends
    // it is pitched by rarity -- a mythic should sound like one before you
    // have finished reading the word
    const tiers = ["trash", "common", "uncommon", "rare", "epic", "anomaly", "mythic"];
    sound.reveal(o.revealMS);
    const tier = Math.max(0, tiers.indexOf(o.result.band.key) - 1);
    setTimeout(() => sound.land(tier), o.revealMS);
    if (o.drop) setTimeout(() => sound.achievement(), o.revealMS + 320);
  }, [state, setState, setOutcome]);

  // Auto-Roll fires the next roll the instant the cooldown clears. It is a
  // shop item, not a default: an idle game that plays itself by default is
  // a screensaver.
  useEffect(() => {
    // v68: no longer gated behind a shop unlock. It was a 1.6M purchase that
    // silently made the toggle do nothing, which reads as a broken button.
    if (!state.autoRoll) return;
    // v68: 120ms of dead air between rolls read as lag when the whole point
    // of the switch is a continuous machine
    if (Date.now() >= state.cooldownUntil) { const t = setTimeout(roll, 30); return () => clearTimeout(t); }
    const t = setTimeout(roll, state.cooldownUntil - Date.now() + 60);
    return () => clearTimeout(t);
  }, [state.autoRoll, state.owned, state.cooldownUntil, roll]);

  const mult = rngiWalletMult(state);
  const fly = rngiFlywheel(state.owned, state.streak);
  const result = outcome && outcome.result;

  // v68: how far this roll landed from the next band up. A number is a number
  // until you know what you missed by; RNG_BANDS runs high to low and is keyed
  // on EP, so "next up" is the previous entry and the gap is in EP.
  const nearMiss = (() => {
    if (!result) return null;
    const i = RNG_BANDS.findIndex((b) => b.key === result.band.key);
    if (i <= 0) return null;
    const up = RNG_BANDS[i - 1];
    const gap = up.min - result.ep;
    return gap > 0 ? { label: up.label, gap } : null;
  })();

  // The reveal is choreographed, not faded in: digits land one at a time and
  // accelerating, then the badges arrive in groups, then the EP, then the
  // rarity band slams in. rngiTimeline owns the pacing; this just reads it.
  const timeline = useMemo(
    () => (outcome ? rngiTimeline(String(outcome.result.n).length,
                                  Math.max(1, Math.min(6, outcome.result.paid.length)),
                                  outcome.revealMS) : null),
    [outcome]
  );
  const startedAt = state.lastRollAt || 0;
  const elapsed = useRevealClock(timeline, startedAt, !!outcome && revealing);
  const rv = timeline ? rngiRevealState(timeline, revealing ? elapsed : timeline.end + 1)
                      : { landed: 9, spinning: false, badgeGroups: 9, showSummary: true,
                          showRarity: true, showStats: true, done: true, popping: false };
  const tierIdx = result
    ? Math.max(0, ["trash","common","uncommon","rare","epic","anomaly","mythic"].indexOf(result.band.key) - 1)
    : 0;
  // A roll that finishes leaves "idle" behind, so the LAST-CRASH row stays
  // hidden on a healthy phone and only appears when a roll stopped part-way,
  // or when something was actually recorded.
  useEffect(() => { if (rv.done) markStage("idle"); }, [rv.done]);

  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  const claim = () => {
    setState((s) => rngiClaimOffline(s, offline, Date.now()));
    setOffline(null);
    sound.success();
  };

  return (
    <>
      {offline && (
        <div className="rngi-offline">
          <span className="rngi-offline-head">while you were away</span>
          <span className="rngi-offline-ep">+{rngiEP(offline.ep)} EP</span>
          <span className="rngi-offline-sub">
            {offline.rolls} offline roll{offline.rolls === 1 ? "" : "s"}
            {offline.capped ? " · vault full" : ""}
          </span>
          <button className="rngi-btn small" onClick={claim}>collect</button>
        </div>
      )}

      <div className={`rngi-stage ${result ? `band-${result.band.key}` : ""} ${state.aura ? `aura-${state.aura}` : ""}`}>
        {state.aura && <span className="rngi-aura-layer" aria-hidden="true" />}
        {result ? (
          <>
            <RngiDigits
              value={result.n}
              timeline={timeline}
              elapsed={revealing ? elapsed : (timeline ? timeline.end + 1 : 0)}
              aura={state.aura}
              tier={rv.showRarity ? result.band.key : null}
            />
            {outcome.panels && outcome.panels.length > 1 && (
              <div className={`rngi-slots ${outcome.panels.length > 3 ? "dense" : outcome.panels.length === 3 ? "three" : ""}`}>
                {outcome.panels.map((slot, i) => (
                  <RngiSlotPanel
                    key={i}
                    slot={slot}
                    index={i}
                    kept={i === outcome.keptIndex}
                    elapsed={revealing ? elapsed : (timeline ? timeline.end + 1 : 0)}
                    revealing={revealing}
                    reduced={reduced}
                  />
                ))}
              </div>
            )}
            <div className={`rngi-verdict ${rv.showRarity ? "in" : "pending"}`}>
              {rv.showRarity ? (
                <>
                  <span className={`rngi-band band-${result.band.key} ${rv.popping ? "slam" : ""}`}>
                    {result.band.label}
                  </span>
                  <span className="rngi-rank">
                    {result.percentile >= 50
                      ? `top ${(100 - result.percentile).toFixed(result.percentile > 99 ? 3 : 1)}%`
                      : `bottom ${result.percentile.toFixed(1)}%`}
                  </span>
                </>
              ) : (
                <span className="rngi-band pending-band">— — —</span>
              )}
            </div>
            {rv.showSummary && (
              <>
                <div className="rngi-scored rise">{rngGroup(result.ep)} EP scored</div>
                {nearMiss && (
                  <div className="rngi-near rise">
                    {rngGroup(nearMiss.gap)} EP short of {nearMiss.label}
                  </div>
                )}
                <div className="rngi-banked rise">
                  <span className="rngi-banked-v">+{rngiEP(outcome.banked)}</span>
                  <span className="rngi-banked-l">banked</span>
                  {mult.total * outcome.fx.wallet > 1.001 && (
                    <span className="rngi-banked-m">×{(mult.total * outcome.fx.wallet).toFixed(2)}</span>
                  )}
                  <span className="rngi-ep-float" key={`${result.n}-${startedAt}`}>
                    +{rngiEP(outcome.banked)}
                  </span>
                </div>
              </>
            )}
            {rv.showStats && outcome.draws.length > 1 && (
              <div className="rngi-draws rise">
                kept the best of {outcome.draws.length}
                {outcome.winner
                  ? ` · ${rngiWinnerLabel(outcome.winner) || outcome.winner}`
                  : outcome.panels && outcome.panels.length > 1
                    ? outcome.keptIndex >= 0
                      ? ` · slot ${outcome.keptIndex + 1} of ${outcome.panels.length}`
                      : " · a hidden draw beat every slot"
                    : " · the plain draw won"}
              </div>
            )}
            {rv.showStats && outcome.race && outcome.race.length > 0 && (
              <div className="rngi-race rise" aria-label="hidden draws">
                <span className="rngi-race-head">
                  {outcome.race.length} hidden draw{outcome.race.length === 1 ? "" : "s"}
                </span>
                <div className="rngi-race-row">
                  {outcome.race.map((d, i) => {
                    const won = d.n === result.n && d.ep === result.ep;
                    return (
                      <span
                        key={i}
                        className={`rngi-race-draw ${won ? "won" : ""} t-${d.band.key}`}
                        style={{ animationDelay: `${i * 80}ms` }}
                        title={`${d.from} draw: ${rngiEP(d.ep)} EP`}
                      >
                        {d.n}
                        {won && <span className="rngi-race-tag">kept</span>}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
            {rv.showStats && rngiPetName(outcome.drop) && (
              <div className="rngi-drop rise">a friend turned up: {rngiPetName(outcome.drop)}</div>
            )}
          </>
        ) : (
          <RngiIdleDigits aura={state.aura} />
        )}
      </div>

      <div className="rngi-controls">
        {cooling ? (
          <>
            <RngiBar
              frac={revealing
                ? revealFrac
                : 1 - (state.cooldownUntil - now) / Math.max(1, outcome ? outcome.cooldownMS : settings.cooldownMS)}
              className={revealing ? "reveal" : "cool"}
            />
            <div className="rngi-wait">
              {revealing ? "REVEALING" : "NEXT ROLL IN"} {((state.cooldownUntil - now) / 1000).toFixed(1)}s
            </div>
          </>
        ) : (
          <button className="rngi-btn generate" onClick={roll}>
            {state.totalRolls ? "ROLL AGAIN" : "GENERATE"}
          </button>
        )}
        <div className="rngi-pace">
          reveal {rngiDuration(settings.revealMS)} · cooldown {rngiDuration(settings.cooldownMS)}
          {fly.tier > 0 && <> · flywheel ×{fly.bonus.toFixed(2)}{fly.bonus < fly.cap ? ` (${fly.next} to next)` : ""}</>}
        </div>
        {(
          <button
            className={`rngi-auto ${state.autoRoll ? "on" : ""}`}
            onClick={() => { const next = !state.autoRoll; setState((s) => ({ ...s, autoRoll: next })); sound.toggle(next); }}
          >
            auto-roll {state.autoRoll ? "on" : "off"}
          </button>
        )}
      </div>

      <RngiRack state={state} setState={setState} />

      {result && rv.badgeGroups > 0 && (
        <>
          <div className="rngi-section">
            <span>PAID · {result.paid.length}</span>
            <span className="rngi-section-note">{result.earned.length} earned</span>
          </div>
          <div className="rngi-chips">
            {result.paid
              .slice(0, rv.done ? result.paid.length
                                : Math.ceil((rv.badgeGroups / Math.max(1, timeline.badgeTimes.length)) * result.paid.length))
              .map((b, i) => (
                <RngiBadgeChip
                  key={b.id}
                  badge={b}
                  drop={!rv.done}
                  index={i}
                  note={outcome.fresh.includes(b.id) ? "NEW — first time seen" : null}
                />
              ))}
          </div>
          {rv.done && result.outranked.length > 0 && (
            <>
              <div className="rngi-section">
                <span>OUTRANKED · {result.outranked.length}</span>
                <span className="rngi-section-note">same family, lower EP</span>
              </div>
              <div className="rngi-chips">
                {result.outranked.map((b) => <RngiBadgeChip key={b.id} badge={b} dim />)}
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}

/** The rack: skills you own, charged by rolling, armed for the next roll. */
function RngiRack({ state, setState }) {
  const owned = rngiOwnedSkills(state);
  if (!owned.length) return null;
  const size = rngiRackSize(state);
  const armed = state.armed || [];

  const toggle = (id) => {
    if (!rngiSkillReady(state, id)) { sound.error(); return; }
    setState((s) => {
      const on = (s.armed || []).includes(id);
      if (on) return { ...s, armed: s.armed.filter((x) => x !== id) };
      if ((s.armed || []).length >= size) { return s; }
      return { ...s, armed: [...(s.armed || []), id] };
    });
    sound.toggle();
  };

  return (
    <>
      <div className="rngi-section">
        <span>RACK</span>
        <span className="rngi-section-note">{armed.length}/{size} armed · fires on the next roll</span>
      </div>
      <div className="rngi-rack">
        {owned.map((id) => {
          const s = RNGI_SKILL_BY_ID[id];
          const have = (state.charges || {})[id] || 0;
          const ready = have >= s.charges;
          return (
            <button
              key={id}
              className={`rngi-skill ${ready ? "ready" : ""} ${armed.includes(id) ? "armed" : ""}`}
              onClick={() => toggle(id)}
              title={s.desc}
            >
              <span className="rngi-skill-name">{s.name}</span>
              <span className="rngi-skill-charge">{ready ? "READY" : `${have}/${s.charges}`}</span>
              <RngiBar frac={have / s.charges} />
            </button>
          );
        })}
      </div>
    </>
  );
}

// ---- the shop --------------------------------------------------------------

function RngiShop({ state, setState }) {
  const [shelf, setShelf] = useState("pace");
  const now = Date.now();
  const stock = rngiAvailableSkills(state, now);

  const items = useMemo(() => {
    if (shelf === "pets") {
      return RNGI_PETS.map((p) => ({
        id: p.id, kind: "companion", name: p.name, price: p.price, desc: p.desc,
        owned: (state.pets || []).includes(p.id), extra: `×${p.multiplier} banked`,
      }));
    }
    if (shelf === "skills") {
      // the rack bays are ordinary permanent products; the skills themselves
      // are a rotating stall, so the shelf is the two lists joined
      const bays = RNGI_PRODUCTS.filter((p) => p.kind === "skill-slot").map((p) => ({
        id: p.id, kind: p.kind, name: p.name, price: p.price, desc: p.desc,
        requires: p.requires,
        owned: (state.owned || []).includes(p.id),
        locked: p.requires && !(state.owned || []).includes(p.requires),
        extra: "+1 skill slot",
      }));
      const sold = stock.map((id) => RNGI_SKILL_BY_ID[id]).filter(Boolean).map((sk) => ({
        id: sk.id, kind: "skill", name: sk.name, price: sk.price, desc: sk.desc,
        owned: (state.skills || []).includes(sk.id) || sk.source !== "shop",
        free: sk.source !== "shop",
        extra: `${sk.charges} rolls to charge`,
      }));
      return [...bays, ...sold].sort((a, b) => a.price - b.price);
    }
    const kinds = (RNGI_SHELVES.find((x) => x.id === shelf) || {}).kinds || [];
    return RNGI_PRODUCTS
      .filter((p) => kinds.includes(p.kind) || (shelf === "offline" && p.id === "offline-roller"))
      .map((p) => ({
        id: p.id, kind: p.kind, name: p.name, price: p.price, desc: p.desc,
        requires: p.requires,
        owned: (state.owned || []).includes(p.id),
        locked: p.requires && !(state.owned || []).includes(p.requires),
        extra: p.kind === "draw-slot" ? `${p.value} panels, best one kept`
             : p.kind === "roll" ? `reveal ${rngiDuration(p.from)} → ${rngiDuration(p.value)}`
             : p.kind === "cooldown" ? `cooldown ${rngiDuration(p.from)} → ${rngiDuration(p.value)}`
             : p.kind === "offline" ? `one offline roll every ${rngiDuration(p.value)}`
             : p.kind === "offline-cap" ? `store up to ${p.value} offline rolls`
             : null,
      }))
      .sort((a, b) => a.price - b.price);
  }, [shelf, state.owned, state.pets, state.skills, stock]);

  const buy = (id) => {
    const before = state.ep;
    const next = rngiBuy(state, id, Date.now());
    if (next.ep === before && next === state) { sound.error(); return; }
    setState(next);
    sound.success();
  };

  const wear = (id) => { const next = state.wearing !== id; setState((s) => ({ ...s, wearing: next ? id : null })); sound.toggle(next); };
  const skin = (id) => { const next = state.aura !== id; setState((s) => ({ ...s, aura: next ? id : null })); sound.toggle(next); };

  // v68: what this shelf is saving FOR. A wall of prices with no sense of the
  // next rung is the least motivating possible shop: the useful question is
  // "how much more", not "how much".
  const nextBuy = useMemo(() => {
    const buyable = items
      .filter((it) => !it.owned && !it.locked && !it.free && it.price > 0)
      .sort((a, b) => a.price - b.price);
    if (!buyable.length) return null;
    const it = buyable.find((x) => x.price > state.ep) || buyable[buyable.length - 1];
    const frac = Math.max(0, Math.min(1, state.ep / it.price));
    return { it, frac, left: Math.max(0, it.price - state.ep) };
  }, [items, state.ep]);

  const ownedCount = items.filter((it) => it.owned).length;

  return (
    <>
      <div className="rngi-shelves">
        {RNGI_SHELVES.map((s) => (
          <button key={s.id} className={shelf === s.id ? "on" : ""} onClick={() => { setShelf(s.id); sound.whoosh(); }}>
            {s.label}
          </button>
        ))}
      </div>
      <div className="rngi-shelf-blurb">
        {(RNGI_SHELVES.find((x) => x.id === shelf) || {}).blurb}
        {(() => {
          const can = items.filter((i) => !i.owned && !i.locked && !i.free && state.ep >= i.price).length;
          return can ? <span className="rngi-afford-count"> · {can} you can afford</span> : null;
        })()}
      </div>
      {shelf === "skills" && (
        <div className="rngi-shelf-blurb dim">
          three on sale at a time · the stall rotates every 5 minutes
        </div>
      )}

      {nextBuy && (
        <div className={`rngi-next ${nextBuy.frac >= 1 ? "ready" : ""}`}>
          <div className="rngi-next-top">
            <span className="rngi-next-name">
              {nextBuy.frac >= 1 ? "ready to buy" : "next up"} · {nextBuy.it.name}
            </span>
            <span className="rngi-next-left">
              {nextBuy.frac >= 1 ? "affordable" : `${rngiEP(nextBuy.left)} to go`}
            </span>
          </div>
          <div className="rngi-next-bar"><i style={{ width: `${(nextBuy.frac * 100).toFixed(1)}%` }} /></div>
        </div>
      )}
      {ownedCount > 0 && shelf !== "skills" && (
        <div className="rngi-owned-line">{ownedCount} owned on this shelf</div>
      )}
      <div className="rngi-items">
        {items.length === 0 && <div className="rngi-empty">nothing on this shelf yet</div>}
        {items.map((it) => {
          const affordable = state.ep >= it.price;
          return (
            <div key={it.id}
                 className={`rngi-item ${it.owned ? "owned" : ""} ${it.locked ? "locked" : ""} ${!it.owned && !it.locked && affordable ? "afford" : ""}`}>
              <div className="rngi-item-top">
                <span className="rngi-item-name">{it.name}</span>
                {it.owned
                  ? <span className="rngi-item-have">owned</span>
                  : <span className={`rngi-item-price ${affordable ? "ok" : ""}`}>{rngiEP(it.price)}</span>}
              </div>
              <div className="rngi-item-desc">{it.desc}</div>
              {it.extra && <div className="rngi-item-extra">{it.extra}</div>}
              {it.locked && (
                <div className="rngi-item-lock">needs {RNGI_PRODUCT_BY_ID[it.requires]?.name || it.requires}</div>
              )}
              {!it.owned && !it.locked && !it.free && (
                <button className="rngi-btn small" disabled={!affordable} onClick={() => buy(it.id)}>buy</button>
              )}
              {it.owned && it.kind === "companion" && (
                <button className={`rngi-btn small ${state.wearing === it.id ? "on" : "ghost"}`} onClick={() => wear(it.id)}>
                  {state.wearing === it.id ? "worn" : "wear"}
                </button>
              )}
              {it.owned && it.kind === "aura" && (
                <button className={`rngi-btn small ${state.aura === it.id ? "on" : "ghost"}`} onClick={() => skin(it.id)}>
                  {state.aura === it.id ? "active" : "use"}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

// ---- collection ------------------------------------------------------------

function RngiBadges({ state }) {
  const [tier, setTier] = useState("all");
  const seen = state.seen || {};
  const owned = Object.keys(seen).length;
  const list = useMemo(() => {
    const all = [...RNGI_ALL_BADGES].sort((a, b) => a.ep - b.ep);
    return tier === "all" ? all : all.filter((b) => b.tier === tier);
  }, [tier]);

  return (
    <>
      <div className="rngi-section">
        <span>COLLECTION</span>
        <span className="rngi-section-note">{owned} / {RNGI_BADGE_TOTAL}</span>
      </div>
      <RngiBar frac={owned / RNGI_BADGE_TOTAL} />
      <div className="rngi-filters">
        <button className={tier === "all" ? "on" : ""} onClick={() => { setTier("all"); sound.click(); }}>all</button>
        {RNG_TIER_ORDER.map((t) => {
          const have = RNGI_ALL_BADGES.filter((b) => b.tier === t && seen[b.id]).length;
          const total = RNGI_ALL_BADGES.filter((b) => b.tier === t).length;
          return (
            <button key={t} className={`${RNG_TIER_CLASS[t]} ${tier === t ? "on" : ""}`}
                    onClick={() => { setTier(t); sound.click(); }}>
              {RNG_TIER_NAMES[t].slice(0, 4)} {have}/{total}
            </button>
          );
        })}
      </div>
      <div className="rngi-tierbars">
        {RNG_TIER_ORDER.map((t) => {
          const all = RNGI_ALL_BADGES.filter((b) => b.tier === t);
          const have = all.filter((b) => seen[b.id]).length;
          return (
            <div key={t} className={`rngi-tierbar ${RNG_TIER_CLASS[t]}`} title={`${RNG_TIER_NAMES[t]}: ${have}/${all.length}`}>
              <span style={{ width: `${(have / Math.max(1, all.length)) * 100}%` }} />
            </div>
          );
        })}
      </div>
      <div className="rngi-grid">
        {list.map((b) => {
          const n = seen[b.id] || 0;
          return (
            <div key={b.id} className={`rngi-cell ${RNG_TIER_CLASS[b.tier]} ${n ? "got" : "locked"}`}
                 title={`${b.label} — ${b.desc} (${rngGroup(b.count)} of 1,000,001)`}>
              <span className="rngi-cell-ico">{n ? b.emoji : "◌"}</span>
              <span className="rngi-cell-name">{n ? b.label : "locked"}</span>
              {n > 1 && <span className="rngi-cell-n">×{n > 999 ? "999+" : n}</span>}
            </div>
          );
        })}
      </div>
    </>
  );
}

// ---- stats and the reset ladder -------------------------------------------

function RngiStats({ state, setState }) {
  const gate = rngiResetGate(state);
  const mult = rngiWalletMult(state);
  const settings = rngiRollSettings(state.owned);
  const [confirm, setConfirm] = useState(false);

  const doReset = () => {
    if (!gate.ready) { sound.error(); return; }
    setState((s) => rngiReset(s, Date.now()));
    setConfirm(false);
    sound.success();
  };

  const rows = [
    ["rolls this cycle", rngGroup(state.rolls || 0)],
    ["rolls all time", rngGroup(state.totalRolls || 0)],
    ["numbers drawn", rngGroup(state.draws || 0)],
    ["EP this cycle", rngiEP(state.earned || 0)],
    ["EP all time", rngiEP(state.lifetime || 0)],
    ["EP spent", rngiEP(state.spent || 0)],
    ["badges found", `${Object.keys(state.seen || {}).length} / ${RNGI_BADGE_TOTAL}`],
    ["friends found", `${(state.pets || []).length} / ${RNGI_PETS.length}`],
    ["best roll", state.best ? `${rngGroup(state.best.n)} · ${rngiEP(state.best.ep)} EP` : "—"],
    ["roll streak", rngGroup(state.streak || 0)],
  ];

  return (
    <>
      <div className="rngi-section"><span>WALLET MULTIPLIER</span><span className="rngi-section-note">×{mult.total.toFixed(3)}</span></div>
      <div className="rngi-mults">
        {[["friend", mult.pet], ["rebirth", mult.rebirth], ["prestige", mult.prestige],
          ["rollback", mult.rollback], ["surplus", mult.surplus], ["flywheel", mult.flywheel]]
          .filter(([, v]) => v > 1.0001)
          .map(([k, v]) => <span key={k} className="rngi-mult">{k} ×{v.toFixed(2)}</span>)}
        {mult.total <= 1.0001 && <span className="rngi-mult dim">nothing yet — wear a friend</span>}
      </div>
      <div className="rngi-note">
        multipliers only ever touch EP that lands in your wallet. the number, its
        badges, its scored EP and its rank are the same for everyone.
      </div>

      <div className="rngi-section"><span>PACE</span></div>
      <div className="rngi-mults">
        <span className="rngi-mult">reveal {rngiDuration(settings.revealMS)}</span>
        <span className="rngi-mult">cooldown {rngiDuration(settings.cooldownMS)}</span>
      </div>

      <div className="rngi-section"><span>NUMBERS</span></div>
      <div className="rngi-rows">
        {rows.map(([k, v]) => (
          <div key={k} className="rngi-row"><span>{k}</span><span className="rngi-row-v">{v}</span></div>
        ))}
      </div>

      {gate.visible && (
        <>
          <div className="rngi-section">
            <span>{gate.kind.toUpperCase()}</span>
            <span className="rngi-section-note">+{gate.bonus}% banked, forever</span>
          </div>
          <div className="rngi-gate">
            <div className="rngi-gate-row">
              <span>badges</span>
              <span className={gate.badges >= gate.needBadges ? "ok" : ""}>{gate.badges} / {gate.needBadges}</span>
            </div>
            <RngiBar frac={gate.badges / gate.needBadges} />
            <div className="rngi-gate-row">
              <span>EP this cycle</span>
              <span className={gate.earned >= gate.needEp ? "ok" : ""}>{rngiEP(gate.earned)} / {rngiEP(gate.needEp)}</span>
            </div>
            <RngiBar frac={gate.earned / gate.needEp} />
            <div className="rngi-gate-note">
              keeps: the collection, your friends and every permanent bonus.
              resets: EP, the shop, the rack and this cycle's streak.
            </div>
            {confirm ? (
              <div className="rngi-gate-actions">
                <button className="rngi-btn small" onClick={doReset}>yes, {gate.kind}</button>
                <button className="rngi-btn small ghost" onClick={() => setConfirm(false)}>cancel</button>
              </div>
            ) : (
              <button className="rngi-btn small" disabled={!gate.ready} onClick={() => { setConfirm(true); sound.click(); }}>
                {gate.ready ? gate.kind : "not yet"}
              </button>
            )}
          </div>
        </>
      )}

      {(state.history || []).length > 0 && (
        <>
          <div className="rngi-section"><span>RECENT</span></div>
          <div className="rngi-log">
            {[...state.history].reverse().slice(0, 15).map((r, i) => (
              <div key={`${r.at}-${i}`} className="rngi-log-row">
                <span className="rngi-log-n">{rngGroup(r.n)}</span>
                <span className={`rngi-log-band band-${r.band}`}>{r.band}</span>
                <span className="rngi-log-ep">+{rngiEP(r.banked)}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="rngi-credit">
        ported from RNGdle Infinite by jaime-gaming, itself a recreation of
        RNGdle by Cam / sparrowpatch. badge catalogue and EP values from RNGdle
        Tools. the clock here runs 15× faster than the original and the reset
        EP gates are 4× — everything else is theirs.
      </div>
    </>
  );
}

// ---- the tool --------------------------------------------------------------

function RngdleTool() {
  const [state, setState] = useState(loadRngi);
  const [outcome, setOutcome] = useState(null);
  const [view, setView] = useState("roll");

  useEffect(() => { saveRngi(state); }, [state]);
  useEffect(() => () => saveRngi({ ...loadRngi(), lastSeen: Date.now() }), []);

  return (
    <div className="rngi">
      <div className="rngi-wallet">
        <span className="rngi-wallet-ep">{rngiEP(state.ep)}</span>
        <span className="rngi-wallet-l">EP</span>
        {rngiPetName(state.wearing) && <span className="rngi-wallet-pet">{rngiPetName(state.wearing)}</span>}
        {(state.rebirths > 0 || state.prestiges > 0 || state.rollbacks > 0) && (
          <span className="rngi-wallet-marks">
            {state.rollbacks > 0 && `◆${state.rollbacks} `}
            {state.prestiges > 0 && `★${state.prestiges} `}
            {state.rebirths > 0 && `↻${state.rebirths}`}
          </span>
        )}
      </div>

      <div className="rngi-tabs">
        {[["roll", "roll"], ["shop", "shop"], ["badges", "badges"], ["stats", "stats"]].map(([k, l]) => (
          <button key={k} className={view === k ? "on" : ""} onClick={() => { setView(k); sound.whoosh(); }}>{l}</button>
        ))}
      </div>

      {view === "roll" && <RngiRoll state={state} setState={setState} outcome={outcome} setOutcome={setOutcome} />}
      {view === "shop" && <RngiShop state={state} setState={setState} />}
      {view === "badges" && <RngiBadges state={state} />}
      {view === "stats" && <RngiStats state={state} setState={setState} />}
    </div>
  );
}

export { RNGI_BADGE_TOTAL, RngdleTool, STORAGE_KEY_RNGI, rngGroup };
