// The app is split across app.jsx + src/*.jsx. Several tests lift declarations
// out of the source by name (and slice between neighbours), so they read it as
// one string in the ORIGINAL file order, which app.jsx's import list preserves.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
// styles live in src/styles/*.css and are imported as text; tests were written
// against the CSS sitting inside todoApp.jsx, so splice it back in.
function inlineCss(root, text) {
  return text.replace(/<style>\{APP_CSS\}/, () => "<style>{`\n" + readFileSync(join(root, "src/styles/app.css"), "utf8") + "`}");
}
export function readAppSource(root) {
  const entry = readFileSync(join(root, "app.jsx"), "utf8");
  const ordered = [...entry.matchAll(/from "\.\/src\/(\w+)\.jsx"|import "\.\/src\/(\w+)\.jsx"/g)].map((m) => m[1] || m[2]);
  const rest = readdirSync(join(root, "src")).filter((f) => /\.jsx?$/.test(f)).map((f) => f.replace(/\.jsx?$/, "")).filter((n) => !ordered.includes(n)).sort();
  const parts = [...ordered, ...rest].map((n) => inlineCss(root, readFileSync(join(root, "src", n + ".jsx"), "utf8")).replace(/^import [^\n]*;\n/gm, "").replace(/^export \{[^}]*\};\n/gm, ""));
  // shell.jsx was the tail of the original file; app.jsx (the mount) comes last
  const extra = readdirSync(join(root, "src/styles")).filter((f) => f.endsWith(".css") && f !== "app.css").sort()
    .map((f) => "/* " + f + " */\n" + readFileSync(join(root, "src/styles", f), "utf8"));
  return parts.concat(extra, entry).join("\n");
}
