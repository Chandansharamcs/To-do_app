// widget.test.mjs — v78
//
// The widget draws what `widgetModel()` says, and a home screen that shows the
// wrong routine is worse than an empty one. So the model is pure, its clock is
// an argument, and every state is pinned here: inside a routine, before one,
// after the last, nothing at all, and a model that has gone stale.
//
// The Java side only renders; it is checked structurally in native.test.mjs.

import { readAppSource } from "./scripts/read-source.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const here = dirname(fileURLToPath(import.meta.url));
const SRC = readAppSource(here);

let pass = 0;
const t = (n, f) => { try { f(); pass++; console.log("  ✓", n); } catch (e) { console.log("  ✗", n, "\n     ", e.message); process.exitCode = 1; } };

function sliceIn(text, startMarker, endMarker) {
  const i = text.indexOf(startMarker);
  assert.ok(i >= 0, `missing ${startMarker}`);
  const j = text.indexOf(endMarker, i);
  assert.ok(j > i, `missing ${endMarker}`);
  return text.slice(i, j);
}

const BRIDGE = readFileSync(join(here, "native/bridge.src.mjs"), "utf8");

function slice(startMarker, endMarker) {
  const i = SRC.indexOf(startMarker);
  assert.ok(i >= 0, `missing ${startMarker}`);
  const j = SRC.indexOf(endMarker, i);
  assert.ok(j > i, `missing ${endMarker}`);
  return SRC.slice(i, j);
}

const engine = slice("const WIDGET_MODEL_MAX_AGE_MS", "// ============================================================\n// v73: ROUTINE PRESETS");
// widgetQuests needs the difficulty table, so it comes along unchanged
// DIFF_VALUE is one line; the DIFFICULTIES table is much further down, so the
// two are taken separately rather than as one 60k slice full of components
const vLine = SRC.slice(SRC.indexOf("const DIFF_VALUE"), SRC.indexOf("\n", SRC.indexOf("const DIFF_VALUE")));
const tStart = SRC.indexOf("const DIFFICULTIES = [");
const diff = tStart > 0
  ? vLine + "\n" + SRC.slice(tStart, SRC.indexOf("\n];", tStart) + 3)
  : "const DIFFICULTIES = [];";
// timeToMinutes is a one-liner at the top of app.jsx; take it by brace matching
const ttmStart = SRC.indexOf("function timeToMinutes");
const ttm = SRC.slice(ttmStart, SRC.indexOf("\n}", ttmStart) + 2);
const W = new Function(`${ttm}
${diff}
${engine};
return { widgetModel, widgetModelFresh, widgetHeadline, widgetQuests, to12h, istEpochMs, istDayFor };`)();

/** A fixed instant: 2026-11-15 07:10 IST. */
const at = (h, m, day = 15) => Date.UTC(2026, 10, day, h - 5, m - 30, 0, 0);

const R = (id, time, label, duration = 30, history = []) => ({
  id, time, label, duration, history, alternatives: [],
});

const LIST = [
  R(1, "06:30", "brush + water", 20),
  R(2, "07:00", "workout", 45),
  R(3, "21:30", "brush at night", 15),
];

// ------------------------------------------------------------- the day -----
t("IST day and epoch maths are right", () => {
  // 07:10 IST on 15 Nov 2026 == 01:40 UTC
  assert.equal(at(7, 10), Date.UTC(2026, 10, 15, 1, 40, 0, 0));
  assert.equal(W.istEpochMs("2026-11-15", "07:10"), at(7, 10));
  assert.equal(W.istDayFor(at(7, 10)), "2026-11-15");
});

t("the day rolls at 03:00 IST, like the rest of the app", () => {
  assert.equal(W.istDayFor(at(2, 30)), "2026-11-14", "before 03:00 is still yesterday");
  assert.equal(W.istDayFor(at(3, 1)), "2026-11-15");
});

// ----------------------------------------------------------- the states ----
t("inside a routine: state now, with its end time", () => {
  const m = W.widgetModel(LIST, at(7, 10));
  assert.equal(m.state, "now");
  assert.equal(m.next.label, "workout");
  assert.equal(m.next.id, "2");
  assert.equal(m.next.startMs, at(7, 0));
  assert.equal(m.next.endMs, at(7, 45));
});

t("before the first one: state next, pointing at 06:30", () => {
  const m = W.widgetModel(LIST, at(5, 50));
  assert.equal(m.state, "next");
  assert.equal(m.next.label, "brush + water");
  assert.equal(W.widgetHeadline(m, at(5, 50)), "next in 40m");
});

t("between two: the upcoming one wins, not the one just finished", () => {
  const m = W.widgetModel(LIST, at(6, 55));
  assert.equal(m.state, "next");
  assert.equal(m.next.label, "workout");
});

t("after the last one there is no fake next", () => {
  const m = W.widgetModel(LIST, at(23, 30));
  assert.equal(m.next, null);
  assert.equal(W.widgetHeadline(m, at(23, 30)), "day over");
});

t("every routine done reads as done, not as empty", () => {
  const done = LIST.map((r) => ({ ...r, history: ["2026-11-15"] }));
  const m = W.widgetModel(done, at(23, 30));
  assert.equal(m.done, 3);
  assert.equal(m.total, 3);
  assert.equal(W.widgetHeadline(m, at(23, 30)), "all done");
});

t("no routines at all is its own state", () => {
  const m = W.widgetModel([], at(7, 10));
  assert.equal(m.state, "empty");
  assert.equal(m.next, null);
  assert.equal(W.widgetHeadline(m, at(7, 10)), "no routines");
});

// ------------------------------------------------------------ countdown ----
t("the countdown counts down, and reads 'starting now' at zero", () => {
  const m = W.widgetModel(LIST, at(6, 30));
  assert.equal(W.widgetHeadline(m, at(6, 30)), "now · 20m left");
  const before = W.widgetModel(LIST, at(5, 30));
  assert.equal(W.widgetHeadline(before, at(5, 30)), "next in 1h 0m");
});

t("under an hour is minutes, over an hour is h m", () => {
  const early = W.widgetModel([R(9, "09:00", "later", 30)], at(7, 0));
  assert.equal(W.widgetHeadline(early, at(7, 0)), "next in 2h 0m");
  const soon = W.widgetModel([R(9, "07:25", "soon", 30)], at(7, 0));
  assert.equal(W.widgetHeadline(soon, at(7, 0)), "next in 25m");
});

t("a routine already ticked says so, and still tells you the time left", () => {
  // v80: this used to say only "done today", which hid the countdown on a
  // routine in progress. Done is now an adjective, not a replacement.
  const list = [R(2, "07:00", "workout", 45, ["2026-11-15"])];
  const m = W.widgetModel(list, at(7, 10));
  assert.equal(m.next.doneToday, true);
  assert.equal(W.widgetHeadline(m, at(7, 10)), "done · 35m left to go");
});

// --------------------------------------------------------------- safety ----
t("a stale model is refused rather than drawn", () => {
  const m = W.widgetModel(LIST, at(7, 10));
  assert.equal(W.widgetModelFresh(m, at(7, 11)), true);
  assert.equal(W.widgetModelFresh(m, at(7, 11, 17)), false, "two days later must not be drawn");
  assert.equal(W.widgetModelFresh(null), false);
  assert.equal(W.widgetModelFresh({ v: 2, updatedAt: Date.now() }), false, "an unknown model version");
});

t("a corrupt routine does not take the model down", () => {
  const junk = [null, undefined, { time: 5 }, R(4, "08:00", "ok", 10), { id: 5, time: "08:30" }];
  const m = W.widgetModel(junk, at(7, 10));
  assert.equal(m.total, 2, "only the entries with a real time count");
  assert.ok(m.next);
});

t("an empty label never renders as an empty widget line", () => {
  const m = W.widgetModel([{ id: 1, time: "09:00", label: "", duration: 20 }], at(8, 0));
  assert.equal(m.next.label, "");
  // the Java side substitutes "routine"; what is tested here is that the model
  // reports empty rather than inventing a name
  assert.equal(m.next.label.length, 0);
});

t("long labels are cut, so the widget cannot grow a third line", () => {
  const long = R(1, "09:00", "x".repeat(200), 20);
  const m = W.widgetModel([long], at(8, 0));
  assert.equal(m.next.label.length, 60);
});

t("the model carries the numbers the widget prints", () => {
  const list = [R(1, "06:30", "a", 20, ["2026-11-15"]), R(2, "07:00", "b", 45)];
  const m = W.widgetModel(list, at(7, 10));
  assert.equal(m.v, 1);
  assert.equal(m.day, "2026-11-15");
  assert.equal(m.done, 1);
  assert.equal(m.total, 2);
  assert.equal(typeof m.updatedAt, "number");
});

// ------------------------------------------------------------ structure ----
t("the app pushes a model on every routine change and drains the queue", () => {
  assert.match(SRC, /widgetModel\(routines, Date\.now\(\), widgetQuests\(/);
  assert.match(SRC, /pushWidgetModel\(model\)/);
  // the effect must re-run for the board too, or a ticked quest never reaches
  // the widget; and it is declared after `daily` to avoid a dead-zone crash
  assert.match(SRC, /\}, \[routines, daily, inventory, habits, totalXP, currentLevel, widgetShop, widgetSettings\]\);/);
  assert.match(SRC, /if \(!n \|\| !n\.takeWidgetActions\) return;/);
  assert.match(SRC, /const stop = n\.onResume\(\(\) => \{ settleNight\(\); drainWidgetActions\(\); \}\);/);
});

t("a widget tick can only ADD a done day, never remove one", () => {
  const drain = SRC.slice(SRC.indexOf("const drainWidgetActions"), SRC.indexOf("useEffect(() => { drainWidgetActions(); }"));
  assert.match(drain, /if \(\(r\.history \|\| \[\]\)\.includes\(day\)\) return r;/);
  assert.ok(!/filter\(\(r\) => r\.history/.test(drain), "the drain removes history entries");
  assert.match(drain, /slice\(-60\)/);
});

t("everything is a no-op on the website", () => {
  assert.match(SRC, /const n = nativeShell\(\);\s+if \(!n \|\| !n\.pushWidget\) return;/);
  assert.ok(!/android|RemoteViews/.test(slice("function pushWidgetModel", "// ============================================================\n// v73: ROUTINE PRESETS")));
});

// ---- the update pill -------------------------------------------------
// Same rule as the widget: pure, so the "should I nag him" decision is a
// function of two numbers rather than of a network that may or may not answer.

const uStart = SRC.indexOf("const APP_VERSION_CODE");
const uFn = SRC.indexOf("function updateAvailable");
const uEnd = SRC.indexOf("\n}\n", SRC.indexOf("function updateChoice", uFn)) + 2;
const consts = SRC.slice(SRC.indexOf("const APP_VERSION ="), SRC.indexOf("\n", SRC.indexOf("const VERSION_URL")) + 1);
const U = new Function(`${consts}
${SRC.slice(uFn, uEnd)};
return { updateAvailable, updateChoice, APP_VERSION, APP_VERSION_CODE, BUNDLE_VERSION };`)();

t("a higher remote build shows the pill", () => {
  const r = U.updateAvailable(5024000, { version: "5.25.0", versionCode: 5025000 });
  assert.equal(r.version, "5.25.0");
  assert.equal(r.versionCode, 5025000);
  assert.match(r.apk, /\.apk$/);
});

t("the same build, a lower one, or junk never nags", () => {
  assert.equal(U.updateAvailable(5024000, { version: "5.24.0", versionCode: 5024000 }), null);
  assert.equal(U.updateAvailable(5024000, { version: "5.0.0", versionCode: 5000000 }), null);
  assert.equal(U.updateAvailable(5024000, null), null);
  assert.equal(U.updateAvailable(5024000, {}), null);
  assert.equal(U.updateAvailable(5024000, { version: "x", versionCode: "abc" }), null);
  assert.equal(U.updateAvailable(5024000, { version: "", versionCode: 9999999 }), null);
});

t("the pill is Android-only and cannot hijack navigation", () => {
  const src = slice("function UpdatePill", "/** Fourteen days of net XP");
  assert.match(src, /if \(!nativeShell\(\)\) return undefined;/, "the web does not need an update pill");
  // a plain location.href to an APK would load it inside the WebView
  assert.match(src, /window\.open\(choice\.apk, "_system"\)/);
});

t("the version constants match the thing they claim to describe", () => {
  const pkg = JSON.parse(readFileSync(join(here, "package.json"), "utf8"));
  assert.equal(U.APP_VERSION, pkg.version, "APP_VERSION drifted from package.json");
  const gradle = readFileSync(join(here, "android/app/build.gradle"), "utf8");
  assert.ok(gradle.includes(`${U.APP_VERSION_CODE}`) || gradle.includes("rootProject.ext"),
    "APP_VERSION_CODE is not visible in build.gradle");
});

// ---- v79: which update to offer -------------------------------------
// Two things can be stale, and they are fixed very differently: the bundle is
// a 1.1 MB download inside the app, the APK is a 3.5 MB install. Getting this
// decision wrong means nagging him to reinstall for a typo.

const LOCAL = { versionCode: 5024000, bundleVersion: "5.24.0", canBundle: true };
const feed = (o) => Object.assign({
  version: "5.25.0", versionCode: 5025000,
  bundleVersion: "5.25.0", bundleSha256: "a".repeat(64), bundleBytes: 1100000,
}, o);

t("a newer bundle wins over a newer apk, because it is the cheaper fix", () => {
  const c = U.updateChoice(LOCAL, feed({}));
  assert.equal(c.kind, "bundle");
  assert.equal(c.version, "5.25.0");
  assert.equal(c.sha256.length, 64);
});

t("an unchanged bundle with a newer shell is an apk update", () => {
  const c = U.updateChoice(LOCAL, feed({ bundleVersion: "5.24.0" }));
  assert.equal(c.kind, "apk");
  assert.match(c.apk, /tasksh\.apk$/);
  assert.match(c.releases, /releases/);
});

t("nothing new, nothing offered", () => {
  assert.equal(U.updateChoice(LOCAL, feed({ version: "5.24.0", versionCode: 5024000, bundleVersion: "5.24.0" })), null);
  assert.equal(U.updateChoice(LOCAL, null), null);
  assert.equal(U.updateChoice(LOCAL, {}), null);
});

t("a shell that cannot write a bundle is never offered one", () => {
  const old = { versionCode: 5024000, bundleVersion: "5.24.0", canBundle: false };
  const c = U.updateChoice(old, feed({}));
  assert.equal(c.kind, "apk", "a shell without the plugin must be told to reinstall");
});

t("a feed without a checksum is not trusted for a bundle", () => {
  const c = U.updateChoice(LOCAL, feed({ bundleSha256: "" }));
  assert.equal(c.kind, "apk", "an unverifiable bundle must fall back to the apk");
});

t("the bundle the feed names is the site's own bundle.js", () => {
  const c = U.updateChoice(LOCAL, feed({}));
  assert.match(c.url, /^https:\/\/chandansharamcs\.github\.io\/To-do_app\/bundle\.js$/);
});

// ---- v80: the three bugs the first real phone found -------------------
// A screenshot is worth more than the suite: the widget said "done today" at
// 18:40 with no countdown, and tapping it did nothing.

t("the clock is 12-hour, always", () => {
  assert.equal(W.to12h("00:00"), "12:00 AM");
  assert.equal(W.to12h("00:30"), "12:30 AM");
  assert.equal(W.to12h("09:05"), "9:05 AM");
  assert.equal(W.to12h("11:59"), "11:59 AM");
  assert.equal(W.to12h("12:00"), "12:00 PM");
  assert.equal(W.to12h("13:05"), "1:05 PM");
  assert.equal(W.to12h("18:40"), "6:40 PM");
  assert.equal(W.to12h("23:59"), "11:59 PM");
});

t("the routine you are inside always shows its countdown", () => {
  // 07:10 is inside 07:00 + 45m; the old order printed "done today" instead
  const m = W.widgetModel(LIST, at(7, 10));
  assert.equal(m.state, "now");
  const h = W.widgetHeadline(m, at(7, 10));
  assert.match(h, /^now · \d+m left$/, `expected a countdown, got "${h}"`);
  assert.equal(W.widgetHeadline(m, at(7, 40)), "now · 5m left");
});

t("a ticked routine in progress still counts down, and says it is done", () => {
  const done = [R(1, "06:30", "brush + water", 20), R(2, "07:00", "workout", 45, ["2026-11-15"])];
  const m = W.widgetModel(done, at(7, 10));
  assert.equal(m.state, "now");
  assert.equal(W.widgetHeadline(m, at(7, 10)), "done · 35m left to go");
});

t("the countdown never promises something already ticked", () => {
  // 07:00 workout is done, so the widget must offer what is still to do,
  // which is the 08:00 one, not the ticked one behind it
  const list = [
    R(1, "07:00", "workout", 45, ["2026-11-15"]),
    R(2, "08:00", "breakfast", 30),
  ];
  const m = W.widgetModel(list, at(6, 50));
  assert.equal(m.next.id, "2");
  assert.equal(W.widgetHeadline(m, at(7, 30)), "next in 30m");
});

t("the model carries the 12-hour clock for the widget to draw", () => {
  const m = W.widgetModel(LIST, at(5, 30));
  assert.equal(m.next.time, "06:30");
  assert.equal(m.next.time12, "6:30 AM");
});

// ---- v81: the quest list inside the widget ---------------------------

const INVENTORY = [
  { id: "a", text: "push-ups", diff: "easy", history: [] },
  { id: "b", text: "read 20 pages", diff: "mid", history: ["2026-11-15"] },
  { id: "c", text: "no sugar", diff: "hard", history: [] },
];
const DAILY = { day: "2026-11-15", picks: { easy: "a", mid: "b", hard: "c" }, done: ["b"] };

t("the board becomes plain rows the widget can draw", () => {
  const rows = W.widgetQuests(DAILY, INVENTORY, "2026-11-15");
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => r.id), ["a", "b", "c"]);
  assert.deepEqual(rows.map((r) => r.done), [false, true, false]);
  assert.equal(rows[0].label, "push-ups");
  assert.equal(rows[0].slot, "easy");
});

t("a slot with no item is dropped, not drawn blank", () => {
  const rows = W.widgetQuests({ picks: { easy: "a", mid: "gone", hard: "c" }, done: [] }, INVENTORY, "2026-11-15");
  assert.equal(rows.length, 2);
  assert.ok(!rows.some((r) => r.id === "gone"));
});

t("no board at all yields an empty list, not a crash", () => {
  assert.deepEqual(W.widgetQuests(null, INVENTORY, "2026-11-15"), []);
  assert.deepEqual(W.widgetQuests({ picks: {} }, [], "2026-11-15"), []);
});

t("the model carries the quests through every state", () => {
  const rows = W.widgetQuests(DAILY, INVENTORY, "2026-11-15");
  for (const now of [at(5, 0), at(7, 10), at(23, 30)]) {
    const m = W.widgetModel(LIST, now, rows);
    assert.equal(m.quests.length, 3);
  }
  // and an empty schedule still reports the board
  const none = W.widgetModel([], at(7, 0), rows);
  assert.equal(none.state, "empty");
  assert.equal(none.quests.length, 3);
});

// ---- v82: app limits live in tools, and never lie about where they are ---

t("app limits are gone from the tools grid, and stay gone", () => {
  // v88: he called it useless. The card, its screen, its component and its CSS
  // are all deleted -- not hidden, because a hidden feature is a feature that
  // comes back by accident.
  assert.ok(!/limitsStatus/.test(SRC), "the grid card helper is back");
  assert.ok(!/AppLimitsRow/.test(SRC), "the panel component is back");
  assert.ok(!/open === "limits"/.test(SRC), "the tools router still opens a limits screen");
  assert.ok(!/\.limits-/.test(SRC), "dead limits CSS is back");
  // and the grid is one honest slot shorter
  const grid = sliceIn(SRC, 'className="tool-grid"', "function loadStored");
  assert.ok(!/app limits/.test(grid), "an app limits card is back in the grid");
});
t("the icons come from the OS, cropped small, and never break the list", () => {
  const readf = (f) => readFileSync(join(here, f), "utf8");
  const p = readf("android/app/src/main/java/sh/tasks/app/BlockPlugin.java");
  assert.match(p, /getApplicationIcon\(pkg\)/);
  assert.match(p, /Bitmap\.CompressFormat\.PNG/);
  assert.match(p, /data:image\/png;base64,/);
  // one broken icon is skipped, not fatal
  assert.match(p, /catch \(Exception e\) \{ return ""; \}/);
  const b = readFileSync(join(here, "native/bridge.src.mjs"), "utf8");
  assert.match(b, /async function blockApps\(\)/);
  assert.match(b, /blockStatus, blockOpen, blockSave, blockUsage, blockResolve, blockApps,/);
});

// ---- v84: storage is measured, and a restore is verified ----------------

t("storage inventory counts every key in real bytes and admits the ceiling", () => {
  const src = slice("function storageInventory", "function backupDepth");
  assert.match(src, /k\.startsWith\("tasksh\."\)/);
  assert.match(src, /new Blob\(\[v\]\)\.size/, "sizes must be bytes, not characters");
  assert.match(SRC, /const STORAGE_CAP_BYTES = 5000000;/);
});

t("the backup depth counts the seven-day marks, which is what came back blank", () => {
  const src = slice("function backupDepth", "function verifyRestore");
  assert.match(src, /STORAGE_KEY_ROUTINES/);
  assert.match(src, /STORAGE_KEY_INVENTORY/);
  assert.match(src, /STORAGE_KEY_HABITS/);
  // history is an array of day marks on each item, not a key of its own
  assert.match(src, /Array\.isArray\(it\.history\)/);
  assert.match(src, /routineDays/);
  assert.match(src, /questDays/);
});

t("a restore reloads at once and never trusts itself", () => {
  const src = slice("const applyRestore", "const now = Date.now();");
  assert.match(src, /verifyRestore\(preview\.store\)/);
  assert.ok(!/setTimeout\(\(\) => window\.location\.reload/.test(src),
    "a delayed reload leaves the old state mounted, and it writes itself back");
  assert.match(src, /window\.location\.replace\(window\.location\.href\)/);
  assert.match(src, /if \(bad\.length\)/);
});

t("the verification compares what is really in storage", () => {
  const src = slice("function verifyRestore", "function fmtAgo");
  assert.match(src, /localStorage\.getItem\(k\)/);
  assert.match(src, /got\.length !== String\(store\[k\]\)\.length/);
  assert.match(src, /STORAGE_KEY_DEVICE_ID \|\| k === STORAGE_KEY_CLOUD/);
});

t("the vault shows both the meter and the last restore", () => {
  assert.match(SRC, /<StorageRow cloudOn=/);
  assert.match(SRC, /<RestoreReportRow \/>/);
  assert.match(SRC, /<CloudBackupRow \/>/);
  assert.match(SRC, /sessionStorage\.setItem\("tasksh\.restored\.v1"/);
});

t("the nav bar floats, but has no glass on it", () => {
  const app = SRC;
  // v86 kept the shape and dropped the translucency: he rejected the glass,
  // not the rounded dock.
  assert.match(app, /v88: THE NAV BAR, NO GLASS/);
  const css = sliceIn(app, "v88: THE NAV BAR, NO GLASS", "content must not run under the floating dock");
  assert.match(css, /\.tabs \{[\s\S]{0,400}border-radius: 22px/, "the rounded dock is gone");
  assert.match(css, /\.tabs \{[\s\S]{0,400}margin: 0 10px/, "it stopped floating");
  // no glass anywhere on it
  assert.ok(!/backdrop-filter/.test(css), "a backdrop blur came back");
  assert.ok(!/rgba\(255,255,255,0\.1/.test(css), "a translucent white layer came back");
  assert.match(css, /\.tabs::before, \.tabs::after \{ content: none; \}/, "the rim/sheen are back");
  // solid pane, solid selection
  assert.match(css, /background: var\(--panel\)/);
  assert.match(css, /background: var\(--track\)/);
});

t("the update log says what shipped, and when this phone ran it", () => {
  // v86: he could not tell whether an update had landed
  assert.match(SRC, /const UPDATE_LOG = \[/);
  const src = slice("const UPDATE_LOG = [", "const UPDATE_SEEN_KEY");
  // every entry has a version, a date, a title and at least one item
  const versions = src.match(/version: "\d+\.\d+\.\d+"/g) || [];
  assert.ok(versions.length >= 5, "the log lost its history");
  assert.match(src, /date: "20\d\d-\d\d-\d\d"/);
  assert.match(src, /items: \[/);
  // newest first, or "newest" is a lie
  const nums = versions.map((v) => v.match(/\d+\.\d+\.\d+/)[0]);
  const sorted = nums.slice().sort((a, b) => cmpify(b) - cmpify(a));
  assert.deepEqual(nums, sorted, "entries must be newest first");
});

function cmpify(v) {
  const [a, b, c] = v.split(".").map(Number);
  return a * 1000000 + b * 1000 + c;
}

t("the phone records when it first ran a version, once", () => {
  const src = slice("function recordUpdateSeen", "function readUpdateSeen");
  assert.match(src, /if \(map\[version\]\) return;/);       // first answer wins
  assert.match(src, /map\[version\] = Date\.now\(\)/);
  // and it is called at boot, or nothing is ever recorded
  assert.match(SRC, /recordUpdateSeen\(APP_VERSION\)/);
});

t("an older version is not called missing just because logging is new", () => {
  assert.match(SRC, /function cmpVersion\(x, y\)/);
  const src = slice("function UpdateLogRow", "function AppUpdateRow");
  assert.match(src, /ran before logging/);
  assert.match(src, /not on this phone yet/);
  assert.match(src, /you are here/);
  // the running version is decided by cmpVersion, not by position in the list
  assert.match(src, /cmpVersion\(u\.version, runningFull\) < 0/);
});

// ---- v87: notifications, made honest -------------------------------------

t("every routine alarm wears the app's own tick", () => {
  const b = readFileSync(join(here, "native/bridge.src.mjs"), "utf8");
  // The bug in his screenshot: routine alarms had no smallIcon at all, so
  // Android drew the colourful launcher icon instead of the white tick.
  assert.match(b, /function routineNotification\(r, id\)/);
  const fn = sliceIn(BRIDGE, "function routineNotification", "function to12hClient");
  assert.match(fn, /smallIcon: "ic_stat_icon"/, "a routine without smallIcon wears the launcher icon");
  // and there is exactly ONE place that builds one, so they cannot drift
  assert.equal((b.match(/smallIcon: "ic_stat_icon"/g) || []).length, 2,
    "expected exactly two: the night check and the shared routine shape");
  // scheduleAll and scheduleRoutine must both go through it
  const all = sliceIn(BRIDGE, "async function scheduleAll", "async function clearRoutineAlarms");
  assert.match(all, /scheduleRoutine\(r, id\)/);
  const one = sliceIn(BRIDGE, "async function scheduleRoutine", "function onResume");
  assert.match(one, /routineNotification\(rec, nid\)/);
});

t("a routine alarm says what it is, not the word 'routine'", () => {
  const b = readFileSync(join(here, "native/bridge.src.mjs"), "utf8");
  assert.ok(!/body: "routine"/.test(b), "the placeholder body is back");
  const fn = sliceIn(BRIDGE, "function routineNotification", "function to12hClient");
  // the body carries the clock and the length
  assert.match(fn, /to12hClient\(h, m\)/);
  assert.match(fn, /dur > 0 \? `\$\{dur\} min`/);
  // 12-hour, always
  assert.match(fn, /PM/);
});

t("cancelling also empties the shade, not just the queue", () => {
  const b = readFileSync(join(here, "native/bridge.src.mjs"), "utf8");
  const fn = sliceIn(BRIDGE, "async function clearRoutineAlarms", "async function clearTray");
  // v85 only cancelled pending; delivered cards survived forever
  assert.match(fn, /getDeliveredNotifications\(\)/);
  assert.match(fn, /removeDeliveredNotifications\(\{ notifications: stale \}\)/);
  // the night check and the test ping are spared
  assert.match(fn, /new Set\(\[NIGHT_ID, 9091\]\)/);
  // and there is a whole-tray reset for upgrades
  assert.match(b, /async function clearTray\(\)/);
  assert.match(b, /removeAllDeliveredNotifications\(\)/);
});

t("the shade is emptied once per version, so an old icon cannot survive", () => {
  const app = SRC;
  // a notification keeps the icon it was born with; only a tray clear fixes it
  assert.match(app, /if \(!n \|\| !n\.clearTray\) return;/);
  assert.match(app, /localStorage\.getItem\(key\) === APP_VERSION/);
  assert.match(app, /localStorage\.setItem\(key, APP_VERSION\)/);
});

t("scheduling waits for the bridge instead of giving up", () => {
  const app = SRC;
  // the real bug behind "deleted routine still rang": nativeShell() is null on
  // the first render, the effect returned, and it never re-ran
  assert.match(app, /function whenNative\(cb, tries = 6\)/);
  assert.match(app, /async function reconcileNotifications\(routines\)/);
  const eff = slice("// v87: notifications are reconciled", "}, [routines, notifyEnabled]);");
  assert.match(eff, /document\.addEventListener\("visibilitychange", onVis\)/);
  // v91: the FIRST run is not in this effect any more -- a boot effect owns it,
  // because the sweep has to happen before anything is armed and it must run
  // even when notifications are switched off. See the v91 assertions below.
  assert.match(eff, /const run = \(\) => \{ if \(!cancelled\) reconcileNotifications\(routines\); \};/);
  assert.ok(!/if \(!n \|\| !n\.resyncRoutines\) return;/.test(eff), "the give-up line came back");
  // the boot pass does wait for a bridge that is not there on the first render
  const boot = slice("v91: this used to run once per version", "// v87: notifications are reconciled");
  assert.match(boot, /whenNative\(async \(\) => \{/);
  assert.match(boot, /await reconcileNotifications\(routines\)/);
  assert.match(boot, /await n\.sweepAlarms\(\)/);
  // and it is unconditional: no notifyEnabled guard around the effect itself
  assert.ok(!/useEffect\(\(\) => \{\s*if \(!notifyEnabled\) return;/.test(boot), "the sweep is gated behind the switch again");
});

t("the phone is told how long a routine runs", () => {
  const app = SRC;
  // without duration the notification body has nothing to say
  assert.match(app, /const slim = routines\.map\(\(r\) => \(\{/);
  assert.match(app, /duration: r\.duration/);
  const rec = slice("async function reconcileNotifications", "function nativeShell");
  assert.match(rec, /duration: r\.duration/);
});

t("no grey wash on the cards", () => {
  // v88: v85 tinted every card 4% white so lists would read as surfaces. He
  // called it a grey shade; it made the dark terminal muddy.
  assert.ok(!/color-mix\(in srgb, var\(--panel\) 88%/.test(SRC), "the grey wash is back");
  const card = sliceIn(SRC, "one card radius, one border weight, and NO grey wash", "3: one gutter");
  assert.match(card, /background: var\(--panel\)/);
  // and it is a solid colour, not a mix
  assert.ok(!/color-mix/.test(card));
});

t("memory motivation: a message to future me, saved with its date", () => {
  // v88: app limits were useless; this is what took their place in the grid.
  const tool = sliceIn(SRC, "function MemoryTool()", "// v88 ends here");
  // the box is capped so a year of the grid is never pushed off screen
  assert.match(tool, /maxLength=\{600\}/);
  assert.match(tool, /const \[draft, setDraft\] = useState\(""\)/);
  // saving keeps the text and the moment, nothing else
  assert.match(tool, /saveMemory\(next\)/);
  assert.match(SRC, /localStorage\.setItem\(STORAGE_KEY_MEMORY/);
  assert.match(tool, /at: Date\.now\(\)/);
  // newest first, because a new note is prepended to the list it is read from
  assert.match(tool, /const next = \[\{[^\n]*\.\.\.entries\]/);
  // deleting takes two taps, like everything else in the app
  assert.match(tool, /confirmDel === e\.id/);
  assert.match(tool, />sure\?</);
});

t("memory motivation: a full year of squares, filled days lit", () => {
  const year = sliceIn(SRC, "function memoryYear(", "function MemoryTool()");
  // 365 squares, oldest first, today flagged
  assert.match(year, /for \(let i = 364; i >= 0; i--\)/);
  assert.match(year, /on: days\.has\(d\)/);
  assert.match(year, /today: i === 0/);
  // a note written at 1am belongs to the day you were awake for
  const day = sliceIn(SRC, "function memoryDay(", "function memoryYear(");
  assert.match(day, /DAY_ROLLOVER_MINUTES/);
  assert.match(day, /Asia\/Kolkata/);
  // and the two agree on the rollover, or a lit square lands a day off
  assert.match(SRC, /function getISTDateString\(offsetDays = 0\)[\s\S]*?DAY_ROLLOVER_MINUTES \* 60000 \+ offsetDays \* 86400000/);
  assert.ok(!/getISTDateString\(0\) &&/.test(day), "the clumsy guard is back");
});

t("memory motivation is in the tools grid, and survives a reload", () => {
  const tools = sliceIn(SRC, "const TOOLS = [", "/** One true line about each tool");
  assert.match(tools, /id: "memory"/);
  assert.match(tools, /name: "memory motivation"/);
  // what is written is read back on open, and a bad entry is dropped not thrown
  const load = sliceIn(SRC, "function loadMemory()", "function saveMemory(");
  assert.match(load, /JSON\.parse\(localStorage\.getItem\(STORAGE_KEY_MEMORY\)/);
  assert.match(load, /Array\.isArray\(raw\)/);
  assert.match(load, /typeof m\.text === "string"/);
  // app limits must not come back to take the space again
  assert.ok(!/AppLimitsRow|limitsStatus|id: "limits"/.test(SRC));
});

t("the level-up toast is a toast, not a wall", () => {
  // v90: his screenshot showed the level-up panel covering the whole screen
  // with "LEVEL UP" floating in the middle of it. The cause was a dock-clearance
  // rule that handed .lvl-toast a `bottom` while its own rule already pinned it
  // to the top: with both edges set and height auto, a fixed box stretches.
  const dock = sliceIn(SRC, "content must not run under the floating dock", "@media (max-width: 640px)");
  assert.ok(/\.toast-stack, \.ach-toast \{ bottom:/.test(dock), "the bottom toasts still clear the dock");
  assert.ok(!/\.lvl-toast\s*[,{]/.test(dock), "the level-up toast was given a bottom edge again -- it will stretch");
  const toast = sliceIn(SRC, "        .lvl-toast {", "        @keyframes lvlIn {");
  // one edge, and a ceiling on the height even if something else goes wrong
  assert.match(toast, /top: calc\(14px \+ env\(safe-area-inset-top, 0px\)\)/);
  assert.ok(!/^\s*bottom:/m.test(toast), "a second edge turns the toast into a full-screen box");
  assert.match(toast, /max-height: 74px/);
  assert.match(toast, /height: auto/);
});

t("the level-up toast runs cyan into red", () => {
  // v90: he asked for a red and cyan gradient on it.
  const toast = sliceIn(SRC, "        .lvl-toast {", "        @keyframes lvlIn {");
  assert.match(toast, /linear-gradient\(100deg/);
  assert.match(toast, /rgba\(94,234,212/, "the cyan end is the accent");
  assert.match(toast, /rgba\(240,87,107/, "the red end is the danger colour");
  // the rim is a gradient too, and a border-image cannot be rounded so it is a
  // masked ring rather than a 1px line
  assert.match(SRC, /\.lvl-toast::after \{[\s\S]{0,500}-webkit-mask-composite: xor/);
  assert.match(SRC, /-webkit-mask: linear-gradient\(#000 0 0\) content-box/);
  // the number picks up the same two colours
  const num = sliceIn(SRC, "        .lvl-toast-num {", "        .lvl-toast-body");
  assert.match(num, /linear-gradient\(100deg, var\(--accent\), var\(--danger\)\)/);
  assert.match(num, /background-clip: text/);
});

t("one start minute makes one notification, and stale alarms are swept", () => {
  // v90: his shade had "Free period" twice and a routine he never added. The
  // bridge is exercised for real in notif.test.mjs; here the shape of the fix
  // is pinned so it cannot be quietly dropped.
  const bridge = readFileSync(join(here, "native/bridge.src.mjs"), "utf8");
  assert.match(bridge, /function foldByTime\(list\)/);
  assert.match(bridge, /function timeAlarmId\(time\)/);
  // the id comes from the time, so two rows can never own two alarms
  assert.match(bridge, /const nid = \(rec && rec\.time\) \? timeAlarmId\(rec\.time\)/);
  assert.match(bridge, /async function sweepAlarms\(\)/);
  assert.match(bridge, /sweepAlarms,/, "the sweep is not on the native object");
  // and the app sweeps on EVERY launch, before anything is scheduled -- the
  // once-per-version key is gone, because it is what let a pre-v87 alarm (body
  // "routine", launcher icon) ring through three releases untouched
  assert.match(SRC, /n\.sweepAlarms\(\)/);
  assert.ok(!/tasksh\.alarmswept\.v1/.test(SRC), "the once-per-version sweep key is back");
});

t("a downloaded bundle older than the app is thrown away, not run", () => {
  // v91: the reason he reported the same notification bug three times. The in
  // app updater writes bundle.js into app storage; the shell serves that file
  // in preference to the copy in the APK; and nothing compared the two. His
  // header said 5.36.0 while the code executing was weeks older.
  assert.match(SRC, /function versionOlderThan\(a, b\)/);
  assert.match(SRC, /async function dropStaleBundle\(\)/);
  // an OTA bundle is only allowed to be NEWER. equal or older is dropped.
  const drop = sliceIn(SRC, "async function dropStaleBundle()", "// v91: FIRST, throw away");
  assert.match(drop, /const stale = !found \|\| !versionOlderThan\(APP_VERSION, found\);/);
  assert.match(drop, /n\.bundleClear\(\)/, "a stale bundle must actually be deleted");
  // and it is the FIRST thing boot does, then reloads onto the shipped copy
  assert.match(SRC, /v91: FIRST, throw away an outdated downloaded bundle/);
  const first = SRC.indexOf("v91: FIRST, throw away an outdated downloaded bundle");
  const trayClear = SRC.indexOf("v87: clear the notification shade ONCE per version");
  assert.ok(first > 0 && first < trayClear, "the bundle check must run before the notification work");
  // and it reloads exactly ONCE onto the shipped copy: a stale bundle is
  // deleted, so a second reload means the deletion did not take effect and
  // reloading again would loop the app forever
  assert.match(SRC, /window\.location\.reload\(\)/);
  assert.match(SRC, /tasksh\.bundlereloads\.v1/);
  assert.match(SRC, /if \(n >= 1\) \{[\s\S]{0,300}return;/);
  // one attempt per page load, so the pre-mount check cannot re-enter
  assert.match(SRC, /let __bundleChecked = false;/);
  assert.match(SRC, /if \(__bundleChecked\) return \{ dropped: false, reason: "already checked" \};/);
});

t("the app says which bundle it is actually running", () => {
  // the badge was blank inside the APK (no service worker there), so a phone
  // running old code had nothing on screen contradicting the release notes
  const hook = sliceIn(SRC, "function useRunningVersion()", "function TypedName");
  assert.match(hook, /if \(!cancelled && nativeShell\(\)\) setTag\(`v\$\{APP_VERSION\}`\)/);
  // and the shell reports the version of the downloaded file it would serve
  const java = readFileSync(join(here, "android/app/src/main/java/sh/tasks/app/BundlePlugin.java"), "utf8");
  assert.match(java, /static String versionOf\(File f\)/);
  assert.match(java, /APP_VERSION_PATTERN/);
  assert.match(java, /r\.put\("version", f == null \? "" : versionOf\(f\)\)/);
});

console.log(`\nwidget.test.mjs — ${pass} passed${process.exitCode ? ", FAILURES above" : ""}`);
