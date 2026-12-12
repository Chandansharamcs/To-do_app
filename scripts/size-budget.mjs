// Fails the build if bundle.js grows past the budget. Budget is generous: the real bundle with
// mediabunny is ~1.2 MB; 1.6 MB catches an accidental dependency, not normal growth.
import { statSync } from "node:fs";
const BUDGET = 1.6 * 1024 * 1024;
const size = statSync(new URL("../bundle.js", import.meta.url)).size;
console.log(`bundle.js ${(size / 1024).toFixed(0)} KB (budget ${(BUDGET / 1024).toFixed(0)} KB)`);
if (size > BUDGET) { console.error("bundle is over budget"); process.exit(1); }
