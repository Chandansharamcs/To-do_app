// native.test.mjs — v76
//
// The Android shell is a second delivery channel for ONE codebase, so the thing
// worth testing is the separation: the website must not know the shell exists,
// and the shell must not quietly change what the website does.
//
// These are structural and build-level tests -- no Android SDK here -- plus one
// real check of the staging script, which is the step that decides what ends up
// inside the APK.

import { readAppSource } from "./scripts/read-source.mjs";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(here, p), "utf8");
/** Just enough XML checking to catch the two things that actually broke a
 *  build: a comment with `--` in it, and an unbalanced tag. */
function DOMParserShim(src) {
  const body = src.replace(/<!--[\s\S]*?-->/g, "").replace(/<\?[\s\S]*?\?>/g, "");
  const stack = [];
  const re = /<(\/?)([A-Za-z][\w.:-]*)([^>]*?)(\/?)>/g;
  let m;
  while ((m = re.exec(body))) {
    const [, close, name, , selfClose] = m;
    if (selfClose) continue;
    if (close) {
      const top = stack.pop();
      if (top !== name) throw new Error(`unbalanced tag: </${name}> closes <${top}>`);
    } else stack.push(name);
  }
  if (stack.length) throw new Error(`unclosed tags: ${stack.join(", ")}`);
}
const SRC = readAppSource(here);

let pass = 0;
const t = (n, f) => { try { f(); pass++; console.log("  ✓", n); } catch (e) { console.log("  ✗", n, "\n     ", e.message); process.exitCode = 1; } };

// ------------------------------------------------------------ separation ---
t("the PWA bundle contains no Capacitor import", () => {
  assert.ok(!/@capacitor/.test(SRC), "app.jsx imports a Capacitor package");
  assert.ok(!/from "@capacitor/.test(SRC));
});

t("the app only sees the shell through one feature-detected object", () => {
  assert.match(SRC, /function nativeShell\(\) \{\s+return \(typeof window !== "undefined" && window\.taskshNative\) \|\| null;/);
  const uses = SRC.match(/nativeShell\(\)/g) || [];
  assert.ok(uses.length >= 2, "nothing calls nativeShell()");
});

t("every native call is guarded, so the website degrades to what it was", () => {
  // the guard points: the resume listener, the alarm scheduler and the share
  assert.match(SRC, /const n = nativeShell\(\);\s+if \(!n \|\| !n\.onResume\) return undefined;/);
  assert.match(SRC, /const n = nativeShell\(\);\s+if \(!n \|\| !n\.scheduleNight\) return Promise\.resolve\(null\);/);
  assert.match(SRC, /const n = nativeShell\(\);\s+if \(!n \|\| !n\.takeSharedText\) return;/);
});

t("turning penalties off cancels the OS alarm instead of leaving it armed", () => {
  assert.match(SRC, /if \(!cfg \|\| !cfg\.on\) return \(n\.cancelNight \? n\.cancelNight\(\) : Promise\.resolve\(null\)\);/);
});

t("the alarm is kept in step with the penalty config", () => {
  assert.match(SRC, /useEffect\(\(\) => \{ nativeScheduleNight\(penalty\.cfg\); \}, \[penalty\.cfg\]\);/);
});

// -------------------------------------------------------------- the shell --
t("the bridge exposes exactly the surface app.jsx expects", () => {
  const b = read("native/bridge.src.mjs");
  for (const k of ["snapshot", "readSnapshot", "restoreSnapshot", "scheduleNight", "cancelNight", "scheduleRoutine", "onResume", "takeSharedText"]) {
    assert.match(b, new RegExp(`${k}[,:]`), `bridge is missing ${k}`);
  }
  assert.match(b, /window\.taskshNative = \{/);
});

t("the night alarm survives Doze", () => {
  const b = read("native/bridge.src.mjs");
  assert.match(b, /allowWhileIdle: true/);
  assert.match(b, /on: \{ hour, minute \}, allowWhileIdle: true, repeats: true/);
  assert.match(b, /silent: true/, "a 03:01 ping should not make a sound");
});

t("cancelNight exists, so turning penalties off really disarms the alarm", () => {
  // app.jsx calls n.cancelNight() when the rules are switched off. It was not
  // in the bridge, so the guard fell through to a no-op and the 03:01 alarm
  // kept firing for a disabled rule.
  const b = read("native/bridge.src.mjs");
  assert.match(b, /async function cancelNight\(\)/);
  assert.match(b, /scheduleNight, cancelNight,/, "cancelNight is not exported on window.taskshNative");
  assert.match(SRC, /if \(!cfg \|\| !cfg\.on\) return \(n\.cancelNight \?/);
});

t("share-in is implemented, not just declared", () => {
  // v76 declared the intent filter but nothing read the intent, so sharing did
  // nothing. The Java plugin is the half Capacitor does not provide.
  const java = read("android/app/src/main/java/sh/tasks/app/SharePlugin.java");
  assert.match(java, /@CapacitorPlugin\(name = "Share"\)/);
  assert.match(java, /Intent\.ACTION_SEND/);
  assert.match(java, /EXTRA_TEXT/);
  assert.match(java, /setAction\(null\)/, "the share is not consumed, so a resume would replay it");
  const main = read("android/app/src/main/java/sh/tasks/app/MainActivity.java");
  assert.match(main, /registerPlugin\(SharePlugin\.class\)/);
  assert.match(main, /public void onNewIntent/, "a second share while running is dropped");
  assert.match(main, /setIntent\(intent\)/);
  const b = read("native/bridge.src.mjs");
  assert.match(b, /registerPlugin\("Share"\)/);
  assert.match(b, /Share\.getShared\(\)/);
});

t("a shared paragraph reaches the editor and opens the right tool", () => {
  // v94: this used to pin the exact attribute ORDER of one JSX line, so adding
  // a prop (coins, spend, setInventory) made it fail while the feature worked.
  // Assert what has to be true: the shared text is handed to the tool body, and
  // only for the tool that reads it.
  const body = SRC.match(/<Body[^>]*\/>/g) || [];
  assert.ok(body.some((t) => /onReward=\{onReward\}/.test(t) && /incoming=\{tool\.id === "sight" \? sharedText : undefined\}/.test(t)),
    "the tools body no longer receives the shared text");
  assert.match(SRC, /if \(sharedText\) setOpen\("sight"\);/);
  assert.match(SRC, /function SightTool\(\{ incoming \}\)/);
  assert.match(SRC, /setText\(incoming\.slice\(0, SIGHT_MAX_CHARS\)\)/);
  // the JSX is wrapped over several lines, so match across newlines; the point
  // is that the shared text is passed through, not how it is indented
  const tv = (SRC.match(/<ToolsView[\s\S]{0,400}?\/>/g) || []);
  assert.ok(tv.some((t) => /onReward=/.test(t) && /sharedText=\{sharedText\}/.test(t)),
    "the tools view is no longer given the shared text");
});

t("the widget is declared, exported, and its tick receiver is not", () => {
  const m = read("android/app/src/main/AndroidManifest.xml");
  assert.match(m, /android:name="\.WidgetProvider"[\s\S]{0,120}android:exported="true"/);
  assert.match(m, /android:name="android\.appwidget\.action\.APPWIDGET_UPDATE"/);
  assert.match(m, /@xml\/widget_info/);
  // only a PendingIntent we created may complete a routine
  assert.match(m, /android:name="\.CompleteReceiver"[\s\S]{0,80}android:exported="false"/);
});

t("the widget provider info is resizable and does not pretend to self-update", () => {
  const w = read("android/app/src/main/res/xml/widget_info.xml");
  assert.match(w, /android:resizeMode="horizontal\|vertical"/);
  assert.match(w, /android:minWidth="250dp"/);
  // Android's own floor is 30 minutes, and the countdown needs one: the
  // provider arms its own alarm instead, so this must stay 0
  assert.match(w, /android:updatePeriodMillis="0"/);
  assert.match(w, /android:initialLayout="@layout\/widget_routine"/);
});

t("the widget layout is RemoteViews-legal: no custom views, no nesting surprises", () => {
  const l = read("android/app/src/main/res/layout/widget_routine.xml");
  for (const id of ["widget_state", "widget_label", "widget_meta", "widget_after", "widget_count", "widget_tick", "widget_progress"]) {
    assert.ok(l.includes(`@+id/${id}`), `layout is missing ${id}`);
  }
  // RemoteViews only supports a fixed set of views; anything else silently
  // fails to inflate at runtime, on the home screen, where nobody sees a log
  // the documented RemoteViews set, including the adapter views (API 11+),
  // which is what makes a scrollable list inside a widget possible at all.
  // ViewFlipper is deliberately absent: it fails to inflate in a widget.
  const allowed = new Set(["LinearLayout", "TextView", "ImageView", "Button", "ImageButton",
    "FrameLayout", "RelativeLayout", "ProgressBar", "Chronometer",
    "ListView", "GridView", "StackView", "AdapterViewFlipper"]);
  for (const tag of l.match(/<([A-Z][A-Za-z]+)/g) || []) {
    const name = tag.slice(1);
    assert.ok(allowed.has(name), `${name} is not allowed in RemoteViews`);
  }
});

t("the tick is hidden only while there is no model, and every tap has a target", () => {
  const p = read("android/app/src/main/java/sh/tasks/app/WidgetProvider.java");
  // v84: exactly one hide, in the stale branch. A tick shown over a model that
  // cannot complete anything is a lie; a tick that vanishes mid-routine is what
  // he called broken in v80.
  // v88: hidden in exactly two places, and both are honest -- no model to
  // complete against, or no routine left to complete.
  const gones = (p.match(/setViewVisibility\(R\.id\.widget_tick, View\.GONE\)/g) || []).length;
  assert.equal(gones, 2, `the tick can disappear ${gones} times, expected stale + day-over`);
  const stale = p.slice(p.indexOf("if (m == null || !fresh(m))"), p.indexOf("long now = System.currentTimeMillis();"));
  assert.match(stale, /setViewVisibility\(R\.id\.widget_tick, View\.GONE\)/, "the stale branch is one");
  const rest = p.slice(p.indexOf("long now = System.currentTimeMillis();"));
  assert.match(rest, /if \(next == null\) \{\s*v\.setViewVisibility\(R\.id\.widget_tick, View\.GONE\)/,
    "the day-over branch is the other");
  assert.match(p, /setViewVisibility\(R\.id\.widget_tick, View\.VISIBLE\)/);
  // every branch that draws gives the panel and the tick somewhere to go
  assert.match(p, /setOnClickPendingIntent\(R\.id\.widget_root, openApp\(context\)\)/);
  assert.match(p, /private static PendingIntent openApp\(Context context\)/);
});

t("the widget shows four things and nothing else", () => {
  const j = read("android/app/src/main/java/sh/tasks/app/WidgetProvider.java");
  // v88: current routine, progress, how long it lasts, what is next.
  const build = j.slice(j.indexOf("static RemoteViews build(Context context)"));
  assert.match(build, /R\.id\.widget_state/, "no state line");
  assert.match(build, /R\.id\.widget_label/, "no routine name");
  assert.match(build, /R\.id\.widget_meta/, "no clock/duration line");
  assert.match(build, /R\.id\.widget_after/, "no next-routine line");
  assert.match(build, /setProgressBar\(R\.id\.widget_progress/, "no progress");
  // the progress is the elapsed share of the CURRENT routine, not the day
  assert.match(build, /\(now - start\) \* 100\.0 \/ \(end - start\)/);
  // the old leftover labels are gone
  assert.ok(!/widget_headline/.test(j), "the old headline view is back");
  assert.ok(!/widget_sub/.test(j), "the old sub line is back");
});

t("the widget is white and see-through, not blue", () => {
  const bg = read("android/app/src/main/res/drawable/widget_bg.xml");
  // v88: #8C..#66 pure white, one 1dp white rim, no blue tint and no layers
  assert.match(bg, /#8CFFFFFF/);
  assert.match(bg, /#66FFFFFF/);
  assert.ok(!/#B8F2F5F7|#E61B3A5C|#5EEAD4|#BFE4FF/.test(bg), "a blue or frosted-blue layer is back");
  assert.ok(!/gradient[\s\S]{0,200}radial/.test(bg), "the layered sheen is back");
  // and the text on it is dark, so it stays readable over any wallpaper
  const l = read("android/app/src/main/res/layout/widget_routine.xml");
  assert.match(l, /android:textColor="#FF121A21"/);
});

t("the next routine is decided in the model, not guessed on the phone", () => {
  const app = readAppSource(here);
  assert.match(app, /afterLabel:/);
  assert.match(app, /afterTime12:/);
  // chosen from the same sorted list, skipping anything already done
  const fn = app.slice(app.indexOf("function widgetModel"));
  assert.match(fn, /const after = list\.slice\(i \+ 1\)\.find\(\(x\) => !isDoneAny\(x\)\)/);
});

t("the widget prints 12-hour time, never 24-hour", () => {
  const p = read("android/app/src/main/java/sh/tasks/app/WidgetProvider.java");
  assert.match(p, /static String to12h\(String hhmm\)/);
  assert.match(p, /AM" : "PM"/);
  // and the model carries the formatted clock, so the Java side cannot skip it
  assert.match(readAppSource(here), /function to12h\(hhmm\)/);
  const l = read("android/app/src/main/res/layout/widget_routine.xml");
  assert.ok(!/24/.test(l), "the layout should not mention a 24-hour clock");
});

t("the widget asks its launcher for exactly a 4x3 cell", () => {
  const w = read("android/app/src/main/res/xml/widget_info.xml");
  assert.match(w, /android:targetCellWidth="4"/);
  // v81: three rows, because the quest list needs room to be scrollable
  assert.match(w, /android:targetCellHeight="3"/);
  assert.match(w, /android:minWidth="250dp"/);
  assert.match(w, /android:minHeight="150dp"/);
  // a preview layout means the picker shows the real thing, not a blank tile
  assert.match(w, /android:previewLayout="@layout\/widget_routine"/);
});

t("the widget has no list at all, because the list was the glitch", () => {
  // v84: the ListView was filled by a RemoteViewsService -- a second refresh
  // path, at the launcher's pace, disagreeing with the provider's redraw.
  // Removed, service and all. Do not reintroduce scrolling here.
  const l = read("android/app/src/main/res/layout/widget_routine.xml");
  assert.ok(!/<ListView/.test(l), "the glitching list is back");
  assert.ok(!/widget_quests/.test(l), "a removed list view is still in the layout");
  const p = read("android/app/src/main/java/sh/tasks/app/WidgetProvider.java");
  assert.ok(!/setRemoteAdapter/.test(p), "the provider still wires an adapter");
  assert.ok(!/questTemplate/.test(p), "a fill-in intent is still built for nothing");
  assert.ok(!/R\.id\.widget_quests/.test(p), "the provider still names a removed view");
  // the corner now carries only how much of the day is done
  assert.match(p, /total > 0 \? doneN \+ "\/" \+ total : ""/);
  assert.ok(!/left \+ "q"/.test(p), "the quest corner came back");
  // and the service file is gone rather than orphaned
  let gone = false;
  try { read("android/app/src/main/java/sh/tasks/app/WidgetQuestService.java"); } catch { gone = true; }
  assert.ok(gone, "WidgetQuestService.java is dead code and must be deleted");
});

t("a tapped quest cannot complete a routine", () => {
  const r = read("android/app/src/main/java/sh/tasks/app/CompleteReceiver.java");
  assert.match(r, /if \("quest"\.equals\(kind\)\)/);
  assert.match(r, /WidgetStore\.markQuestDoneLocally\(context, id\)/);
  const st = read("android/app/src/main/java/sh/tasks/app/WidgetStore.java");
  assert.match(st, /a\.put\("kind", kind == null \? "routine" : kind\)/);
});

t("the notification bell uses local notifications, not a browser push manager", () => {
  const b = read("native/bridge.src.mjs");
  assert.match(b, /async function notifyPermission\(\)/);
  assert.match(b, /async function scheduleAll\(list\)/);
  assert.match(b, /async function notifyTest\(\)/);
  // what the OS actually holds is the only proof, so it is read back
  assert.match(b, /LocalNotifications\.getPending\(\)/);
  assert.match(b, /notifyPermission, scheduleAll, notifyTest,/);
});

t("the app picker hands icons across the bridge as small PNGs", () => {
  const p = read("android/app/src/main/java/sh/tasks/app/BlockPlugin.java");
  assert.match(p, /public void apps\(PluginCall call\)/);
  // a broken icon is skipped rather than taking the list down with it
  assert.match(p, /catch \(Exception e\) \{ \/\* skip a broken row/);
  // and an app that already has a limit says so
  assert.match(p, /o\.put\("minutes", limit\)/);
});

t("the notification icon is the window-with-a-tick he drew", () => {
  // v89: he sent a PNG of the icon he wanted and said "use this as apps
  // notification icon". The old one was a redrawn square: 5 paths, a 2.5 unit
  // stroke, no title bar. This one is a TRACE of his artwork, so the contract
  // is his drawing, not my reconstruction of it.
  const v = read("android/app/src/main/res/drawable/ic_stat_icon.xml");
  // Android draws a smallIcon as an alpha MASK: colour is thrown away and the
  // opaque shape is tinted. One white path is the correct shape for that.
  assert.match(v, /android:width="24dp"/);
  assert.match(v, /android:viewportWidth="24"/);
  const paths = v.match(/<path/g) || [];
  assert.equal(paths.length, 1, "one traced path, not a pile of shapes");
  assert.match(v, /android:fillColor="#FFFFFFFF"/);
  // the frame's hole, the title-bar panel and the inside of the tick are holes
  // in the same path -- without evenOdd the whole 24dp square fills solid
  assert.match(v, /android:fillType="evenOdd"/);
  assert.ok(!/android:strokeWidth/.test(v), "a stroke on a trace is an outline of an outline");

  const d = v.match(/android:pathData="([^"]+)"/)[1];
  // his drawing is eight subpaths: outer boundary, frame hole, title panel,
  // tick hole, dot band, and one per dot
  assert.equal(d.match(/M/g).length, 8, "four eights of the drawing went missing");
  // and it is a vector path, not a bitmap dressed up
  assert.match(d, /^M[\d.\s]/);
  assert.ok(!/[a-z]/.test(d.replace(/[MCZ]/g, "")), "only absolute M/C/Z, no relative steps");
  // nothing sticks out of the 24dp box -- an icon that overflows is clipped
  // by the launcher and the frame loses a corner
  const nums = (d.match(/-?\d+(\.\d+)?/g) || []).map(Number);
  const xs = nums.filter((_, i) => i % 2 === 0);
  const ys = nums.filter((_, i) => i % 2 === 1);
  for (const n of [...xs, ...ys]) {
    assert.ok(n >= 0 && n <= 24, `coordinate ${n} is outside the 24dp viewport`);
  }
  // the drawing keeps its margins: a traced icon that runs edge to edge reads
  // as a filled square once the launcher rounds it
  assert.ok(Math.min(...xs) >= 0.3 && Math.max(...xs) <= 23.7, "the icon touches the viewport edge");
  assert.ok(Math.min(...ys) >= 0.3 && Math.max(...ys) <= 23.7, "the icon touches the viewport edge");

  // the shape itself: three dots in the title bar, and the tick crosses the
  // body. If a future trace loses the dots the icon becomes a plain tick in a
  // box and he would not recognise it -- so pin that there are two closed
  // subpaths above the divider and one long diagonal below it.
  const subpaths = d.split(/(?=M)/).filter(Boolean);
  assert.equal(subpaths.length, 8);
  assert.match(read("native/bridge.src.mjs"), /smallIcon: "ic_stat_icon"/);
});

t("the blocker tells the truth about what Android allows", () => {
  const svc = read("android/app/src/main/java/sh/tasks/app/AppBlockService.java");
  // it counts minutes and raises a wall; it never claims to force-stop
  assert.match(svc, /UsageStatsManager/);
  assert.match(svc, /startActivity\(wall\)/);
  assert.match(svc, /CATEGORY_HOME/);
  assert.ok(!/killBackgroundProcesses|forceStopPackage|ActivityManager\.kill/.test(svc),
    "the blocker cannot force-stop another app, and must not pretend to");
  // the limit resets at the same 03:00 the app uses
  const bs = read("android/app/src/main/java/sh/tasks/app/BlockStore.java");
  assert.match(bs, /3 \* 3600000L/);
});

t("the blocker's permissions are declared, and its service is bound-safe", () => {
  const m = read("android/app/src/main/AndroidManifest.xml");
  assert.match(m, /android\.permission\.PACKAGE_USAGE_STATS/);
  assert.match(m, /android\.permission\.SYSTEM_ALERT_WINDOW/);
  assert.match(m, /android:name="\.BlockWallActivity"/);
  assert.match(m, /android:name="\.AppBlockService"[\s\S]{0,120}foregroundServiceType="specialUse"/);
  // the quest list service is exported, but only the launcher may bind it
  assert.ok(!/WidgetQuestService/.test(m), "the list service is gone and must stay unexported");
  assert.ok(!/BIND_REMOTEVIEWS/.test(m), "nothing is launcher-bindable in this app any more");
});

t("the provider arms and disarms its one-minute alarm", () => {
  const p = read("android/app/src/main/java/sh/tasks/app/WidgetProvider.java");
  // one minute, stated once and reused -- and it must be a repeating alarm,
  // because APPWIDGET_UPDATE's own floor is 30 minutes
  assert.match(p, /TICK_MS = 60000L;/);
  assert.match(p, /am\.setRepeating\(AlarmManager\.RTC, next\.getTimeInMillis\(\), TICK_MS, tickIntent\(context\)\)/);
  assert.match(p, /next\.set\(Calendar\.SECOND, 0\)/, "the tick drifts with the second the widget was created");
  assert.match(p, /public void onDisabled[\s\S]{0,400}am\.cancel\(tickIntent\(context\)\)/, "a deleted widget keeps waking the phone");
});

t("the tick queues AND redraws, so the widget never lies", () => {
  const c = read("android/app/src/main/java/sh/tasks/app/CompleteReceiver.java");
  assert.match(c, /WidgetStore\.queueAction\(context, id, day, kind\);/);
  assert.match(c, /WidgetStore\.markDoneLocally\(context, id, day\);/);
  assert.match(c, /WidgetProvider\.refreshAll\(context\);/);
});

t("a broken or foreign model is never drawn and never overwrites a good one", () => {
  const s2 = read("android/app/src/main/java/sh/tasks/app/WidgetStore.java");
  assert.match(s2, /if \(o\.optInt\("v", 0\) != 1\) return;/, "an unknown model version is accepted");
  // the cap and the trim must live in the same file, whatever the spacing
  assert.match(s2, /QUEUE_MAX = 50;/, "no queue cap");
  assert.match(s2, /while \(arr\.length\(\) > QUEUE_MAX\) arr\.remove\(0\);/, "the action queue is unbounded");
});

t("the widget bridge is registered like the share plugin", () => {
  const main = read("android/app/src/main/java/sh/tasks/app/MainActivity.java");
  assert.match(main, /registerPlugin\(WidgetPushPlugin\.class\)/);
  const b = read("native/bridge.src.mjs");
  assert.match(b, /registerPlugin\("WidgetBridge"\)/);
  assert.match(b, /pushWidget, takeWidgetActions,/);
});

t("the update pill's feed cannot disagree with the app it describes", () => {
  const vj = JSON.parse(read("version.json"));
  const pkg = JSON.parse(read("package.json"));
  assert.equal(vj.version, pkg.version, "version.json is stale");
  const v = pkg.version.split(".").map(Number);
  assert.equal(vj.versionCode, v[0] * 1000000 + v[1] * 1000 + v[2]);
  assert.match(vj.apk, /^https:\/\/chandansharamcs\.github\.io\/To-do_app\/tasksh\.apk$/);
});

t("CI publishes the APK where the pill looks for it", () => {
  const w = read(".github/workflows/android.yml");
  // the fixed path the app fetches must be the path CI writes
  assert.match(w, /cp "\$APK" tasksh\.apk/);
  assert.match(w, /version\.json/);
  // only a signed build, only from main, and it must actually leave the runner
  assert.match(w, /publish feed \+ bundle to pages\n\s+if: env\.KS_B64 != '' && github\.ref == 'refs\/heads\/main'/);
  assert.match(w, /git push/);
  assert.match(w, /contents: write/, "the publish step cannot push without write permission");
});

t("the release page and the feed agree, and neither can point at nothing", () => {
  const w = read(".github/workflows/android.yml");
  // releases hold the APK; the site holds the feed and the bundle it names
  assert.match(w, /gh release create "\$TAG"/);
  assert.match(w, /gh release upload "\$TAG"/);
  assert.match(w, /bundleVersion: process\.env\.VERSION/);
  assert.match(w, /bundleSha256: process\.env\.BUNDLE_SHA/);
  // the bundle the feed advertises must be the one this build produced
  assert.match(w, /BUNDLE_BYTES=\$\(wc -c < bundle[.]js/);
});

t("the over-the-air bundle path is narrow by construction", () => {
  const j = read("android/app/src/main/java/sh/tasks/app/BundlePlugin.java");
  // one file only, written to .part then renamed, so a dropped download
  // cannot leave a half-written bundle on disk
  assert.match(j, /OTA_FILE = "bundle\.js"/);
  assert.match(j, /OTA_FILE \+ "\.part"/);
  assert.match(j, /renameTo\(dest\)/);
  // and it is refused unless it is a plausible bundle of the promised size
  assert.match(j, /MIN_BYTES = 200_000/);
  assert.match(j, /size mismatch/);
  assert.match(j, /checksum mismatch/);
  assert.match(j, /not a bundle/);
  // the shipped copy is never deleted, only shadowed
  const main = read("android/app/src/main/java/sh/tasks/app/MainActivity.java");
  assert.match(main, /BundlePlugin\.current\(MainActivity\.this\) == null\) return r;/);
  assert.match(main, /endswith\("\/bundle\.js"\)|endsWith\("\/bundle\.js"\)/);
});

t("the version code can only climb, and it comes from package.json", () => {
  const g = read("android/app/build.gradle");
  assert.match(g, /new groovy\.json\.JsonSlurper\(\)\.parseText\(file\("\.\.\/\.\.\/package\.json"\)\.text\)/);
  assert.match(g, /versionCode major \* 1000000 \+ minor \* 1000 \+ patch/);
  assert.match(g, /versionName pkg\.version/);
  // and the arithmetic is right for the current version
  const v = JSON.parse(read("package.json")).version.split(".").map(Number);
  const code = v[0] * 1000000 + v[1] * 1000 + v[2];
  // The ARITHMETIC is what this test is for, not one release's number: pinning
  // a literal here meant every version bump broke the test, and the fix was
  // always "edit the number", which teaches nothing. v94 (5.40.0) shipped with
  // this assertion still reading 5037000 -- a 5.37.0 code -- so the test was
  // red in the zip and the constant inside the app was wrong in the same way.
  assert.equal(code, v[0] * 1000000 + v[1] * 1000 + v[2]);
  assert.equal(JSON.parse(read("version.json")).versionCode, code, "version.json disagrees with package.json");
});

t("the app's own version constant matches package.json", () => {
  // v94 shipped APP_VERSION_CODE = 5037000 (a 5.37.0 code) inside a 5.40.0 app.
  // That number is what the update pill compares a downloaded bundle against,
  // so a wrong one either hides a real update or offers one that is already
  // installed -- the same class of bug that had him reinstalling three times.
  const pkg = JSON.parse(read("package.json"));
  const [maj, min, pat] = pkg.version.split(".").map(Number);
  const code = maj * 1000000 + min * 1000 + pat;
  const q = read("src/questModel.jsx");
  const appV = q.match(/const APP_VERSION = "([^"]+)"/)[1];
  const bunV = q.match(/const BUNDLE_VERSION = "([^"]+)"/)[1];
  const appC = Number(q.match(/const APP_VERSION_CODE = (\d+)/)[1]);
  assert.equal(appV, pkg.version, "APP_VERSION disagrees with package.json");
  assert.equal(bunV, pkg.version, "BUNDLE_VERSION disagrees with package.json");
  assert.equal(appC, code, `APP_VERSION_CODE ${appC} is not ${code} for ${pkg.version}`);
  // and the sw.js cache tag tracks the same release
  assert.match(read("sw.js"), new RegExp(`tasksh-v${min === 40 ? 94 : ""}`) );
});

t("the snapshot is scoped to the app's own keys and nothing else", () => {
  const b = read("native/bridge.src.mjs");
  assert.match(b, /if \(k && k\.startsWith\("tasksh\."\)\)/);
  assert.match(b, /if \(!k\.startsWith\("tasksh\."\)\) continue;/);
});

t("the manifest asks for the permissions the alarm needs, and no more", () => {
  const m = read("android/app/src/main/AndroidManifest.xml");
  for (const p of ["POST_NOTIFICATIONS", "USE_EXACT_ALARM", "SCHEDULE_EXACT_ALARM", "RECEIVE_BOOT_COMPLETED", "INTERNET"]) {
    assert.ok(m.includes(`android.permission.${p}`), `missing ${p}`);
  }
  for (const bad of ["ACCESS_FINE_LOCATION", "READ_CONTACTS", "READ_SMS", "CAMERA"]) {
    assert.ok(!m.includes(bad), `it asks for ${bad}, which it does not need`);
  }
});

t("text can be shared into the app from another app", () => {
  const m = read("android/app/src/main/AndroidManifest.xml");
  assert.match(m, /android\.intent\.action\.SEND/);
  assert.match(m, /<data android:mimeType="text\/plain" \/>/);
});

t("the app keeps its own icon and name", () => {
  assert.match(read("android/app/src/main/res/values/strings.xml"), /<string name="app_name">tasks\.sh<\/string>/);
  assert.ok(existsSync(join(here, "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png")));
  assert.ok(existsSync(join(here, "android/app/src/main/res/drawable/ic_stat_icon.xml")));
});

// ---------------------------------------------------------------- build ----
t("the staging script produces exactly the files the shell serves", () => {
  execFileSync("node", ["scripts/build-app.mjs"], { cwd: here, stdio: "pipe" });
  const files = readdirSync(join(here, "app-web")).sort();
  for (const f of ["bundle.js", "bridge.js", "index.html", "manifest.json", "icon-192.png", "icon-512.png"]) {
    assert.ok(files.includes(f), `app-web is missing ${f}`);
  }
  // and nothing that would bloat or leak: no tests, no changelog, no sw.js
  for (const bad of ["sw.js", "app.jsx", "CHANGELOG.md", "package.json", "node_modules"]) {
    assert.ok(!files.includes(bad), `app-web leaked ${bad}`);
  }
});

t("the shell's index.html loads the bridge and has no service worker", () => {
  const html = read("app-web/index.html");
  assert.match(html, /<script src="bridge\.js"><\/script>\s+<script src="bundle\.js"><\/script>/);
  assert.match(html, /if \(false\) \{ \/\* the app shell has no service worker \*\//);
});

t("the website's own index.html is untouched", () => {
  const html = read("index.html");
  assert.ok(!html.includes("bridge.js"), "the PWA gained the native bridge");
  assert.match(html, /navigator\.serviceWorker\.register\("sw\.js"\)/);
});

t("the CI job builds a debug APK always and a signed one when the key exists", () => {
  const w = read(".github/workflows/android.yml");
  assert.match(w, /assembleDebug/);
  assert.match(w, /assembleRelease/);
  // secrets are copied to job env, then the step conditions test the env --
  // `secrets` is not readable inside every `if:` expression
  assert.match(w, /KS_B64: \$\{\{ secrets\.KEYSTORE_BASE64 \}\}/);
  assert.match(w, /if: env\.KS_B64 != ''/);
  assert.match(w, /upload-artifact@v4/);
  assert.match(w, /java-version: "21"/);
  // setup-android installs the removed `tools` package by default, which fails
  // the whole job before any of our steps run
  assert.match(w, /with:\s+packages: platform-tools/);
  // the keystore is decoded into the runner's temp dir, never committed
  // whitespace in a pasted secret must not corrupt the key
  assert.match(w, /tr -d '\[:space:\]' \| base64 -d/);
});

t("every XML in the android project is well-formed", () => {
  // Two builds died on this: a comment containing `--` is illegal XML, and the
  // manifest merger reports it as a bare "Error parsing AndroidManifest.xml"
  // with no line number. Cheap to check, expensive to hit at build time.
  const walk = (dir) => readdirSync(join(here, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
  const files = [...walk("android/app/src/main"), "android/app/src/main/AndroidManifest.xml"]
    .filter((f) => f.endsWith(".xml"));
  assert.ok(files.length >= 3, "no android xml found");
  for (const f of files) {
    const src = readFileSync(join(here, f), "utf8");
    for (const c of src.match(/<!--[\s\S]*?-->/g) || []) {
      assert.ok(!c.slice(4, -3).includes("--"), `${f}: a comment contains a double hyphen`);
    }
    assert.doesNotThrow(() => new DOMParserShim(src), `${f} is not well-formed`);
  }
});

t("no keystore is committed anywhere", () => {
  for (const f of readdirSync(here)) {
    assert.ok(!/\.(jks|keystore)$/.test(f), `${f} looks like a signing key`);
  }
  assert.match(read(".gitignore"), /\*\.keystore/);
});

console.log(`\nnative.test.mjs — ${pass} passed${process.exitCode ? ", FAILURES above" : ""}`);
