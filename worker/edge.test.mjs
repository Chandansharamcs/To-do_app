// worker/edge.test.mjs -- CORS allow-list and rate limiting (v92).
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



const NAMES = ["CORS_HEADERS", "BODY_CAP", "BACKUP_CAP", "RATE", "RATE_LIMITS", "corsFor", "rateLimited"];
const W = new Function([...NAMES.map(slice), `return {${NAMES.join(",")}};`].join("\n\n"))();
const req = (h = {}) => ({ headers: { get: (k) => h[k] ?? null } });
let pass = 0; const t = (n, f) => { try { f(); pass++; console.log("  ✓", n); } catch (e) { console.log("  ✗", n, "\n     ", e.message); process.exitCode = 1; } };

t("unset ALLOWED_ORIGINS keeps the old wildcard", () => assert.equal(W.corsFor(req(), {})["Access-Control-Allow-Origin"], "*"));
t("a listed origin is echoed, an unlisted one gets the first listed", () => {
  const env = { ALLOWED_ORIGINS: "https://me.github.io, capacitor://localhost" };
  assert.equal(W.corsFor(req({ Origin: "capacitor://localhost" }), env)["Access-Control-Allow-Origin"], "capacitor://localhost");
  assert.equal(W.corsFor(req({ Origin: "https://evil.example" }), env)["Access-Control-Allow-Origin"], "https://me.github.io");
});
t("the rate limiter trips after the per-minute budget and resets", () => {
  W.RATE.clear();
  const r = req({ "CF-Connecting-IP": "1.2.3.4" });
  for (let i = 0; i < 20; i++) assert.equal(W.rateLimited(r, "/ai", 1000), false, "call " + i);
  assert.equal(W.rateLimited(r, "/ai", 2000), true);
  assert.equal(W.rateLimited(r, "/ai", 62000), false);           // new window
});
t("budgets are per IP and per route class", () => {
  W.RATE.clear();
  for (let i = 0; i < 21; i++) W.rateLimited(req({ "CF-Connecting-IP": "9.9.9.9" }), "/ai", 1000);
  assert.equal(W.rateLimited(req({ "CF-Connecting-IP": "8.8.8.8" }), "/ai", 1000), false);
  assert.equal(W.rateLimited(req({ "CF-Connecting-IP": "9.9.9.9" }), "/sync", 1000), false);
});
console.log(`  edge.test.mjs — ${pass} passed`);
