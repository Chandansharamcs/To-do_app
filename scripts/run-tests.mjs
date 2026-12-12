// Runs every *.test.mjs (root + worker/), keeps going after a failure, and
// prints one summary. `npm test` used to chain them with && so the first
// failure hid everything after it.
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKIP = new Set((process.env.SKIP_TESTS || "").split(",").filter(Boolean)); // e.g. SKIP_TESTS=native.test.mjs
const files = [
  ...readdirSync(root).filter((f) => f.endsWith(".test.mjs")),
  ...readdirSync(join(root, "worker")).filter((f) => f.endsWith(".test.mjs")).map((f) => "worker/" + f),
].filter((f) => !SKIP.has(f)).sort();

const failed = [];
let asserts = 0;
for (const f of files) {
  const r = spawnSync("node", [f], { cwd: root, encoding: "utf8", timeout: 180000 });
  const out = (r.stdout || "") + (r.stderr || "");
  const n = (out.match(/(\d+) passed/g) || []).reduce((a, m) => a + parseInt(m, 10), 0);
  asserts += n;
  const bad = r.status !== 0;
  console.log(`${bad ? "✗" : "✓"} ${f}${n ? ` (${n})` : ""}`);
  if (bad) { failed.push(f); console.log(out.split("\n").filter((l) => /✗|Error|assert/i.test(l)).slice(0, 8).map((l) => "    " + l).join("\n")); }
}
console.log(`\n${files.length - failed.length}/${files.length} files passed, ${asserts} checks${failed.length ? `, FAILED: ${failed.join(", ")}` : ""}`);
process.exit(failed.length ? 1 : 0);
