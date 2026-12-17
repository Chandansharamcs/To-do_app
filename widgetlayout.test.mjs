import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
const R = "android/app/src/main/res/", J = readFileSync("android/app/src/main/java/sh/tasks/app/WidgetProvider.java", "utf8");
const layout = readFileSync(R + "layout/widget_routine.xml", "utf8");
let n = 0; const t = (name, fn) => { fn(); n++; console.log("  ✓", name); };
t("every R.id the provider touches exists in the layout", () => {
  for (const id of new Set([...J.matchAll(/R\.id\.(\w+)/g)].map((m) => m[1]))) assert.ok(layout.includes(`@+id/${id}`), id);
});
t("every drawable the provider or layout uses exists", () => {
  const names = new Set([...J.matchAll(/R\.drawable\.(\w+)/g)].map((m) => m[1]).concat([...layout.matchAll(/@drawable\/(\w+)/g)].map((m) => m[1])));
  for (const d of names) assert.ok(existsSync(R + `drawable/${d}.xml`), d);
});
t("quest tick sends what CompleteReceiver reads", () => {
  assert.match(J, /putExtra\("kind", "quest"\)/); assert.match(J, /putExtra\(EXTRA_QUEST_ID/); assert.match(J, /putExtra\("day"/);
});
console.log(`\n  widgetlayout.test.mjs — ${n} passed`);
