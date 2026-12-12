// Bundles app.jsx -> bundle.js.  usage: node scripts/build.mjs [--dev] [--watch]
import { build, context } from "esbuild";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dev = process.argv.includes("--dev") || process.argv.includes("--watch");
const watch = process.argv.includes("--watch");

// If mediabunny is not installed (offline sandbox, CI without network) the
// build still succeeds, with a stub that disables captions video export only.
const alias = {};
try { createRequire(join(root, "package.json")).resolve("mediabunny"); }
catch {
  alias.mediabunny = join(root, "scripts", "mediabunny-stub.mjs");
  console.warn("\n  ⚠  mediabunny not installed: building with a stub. Captions video export is DISABLED in this bundle.\n     Run `npm install && npm run build` to restore it.\n");
}

const opts = {
  entryPoints: [join(root, "app.jsx")],
  bundle: true, format: "iife", loader: { ".jsx": "jsx", ".css": "text" },
  minify: !dev, sourcemap: dev,
  define: { "process.env.NODE_ENV": dev ? '"development"' : '"production"' },
  outfile: join(root, "bundle.js"), alias, logLevel: "info",
};
if (watch) { const ctx = await context(opts); await ctx.watch(); console.log("watching…"); }
else await build(opts);
