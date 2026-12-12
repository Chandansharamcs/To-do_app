// native/bridge.src.mjs — the Android-only bridge (v76)
//
// The PWA and the app run the SAME app.jsx and the same bundle.js. What differs
// is this file: it is bundled separately, shipped only inside the APK, and it
// puts `window.taskshNative` on the page. app.jsx feature-detects that object
// and nothing else -- so if this file is absent (the website), the app behaves
// exactly as it always has.
//
// What it exists for, in order of importance:
//
//   1. THE 03:00 CHECK. A browser cannot wake itself. Android can, if a local
//      notification is scheduled with allowWhileIdle. So the app schedules the
//      nightly settle for 03:01 with a silent notification whose only job is to
//      wake the app, and settles on resume.
//   2. DURABLE STORAGE. localStorage in a WebView can be cleared with app data.
//      Every snapshot is mirrored to the app's private Documents dir as JSON.
//   3. RESUMING. `appStateChange` fires before anything renders, so the settle
//      runs on the way back in instead of on a 30s poll.
//   4. SHARING IN. Text shared to tasks.sh from another app lands in `sight`.
//
// The bridge never decides anything about XP, tags or money -- it moves data
// and wakes the app. All the rules stay in app.jsx, where they are tested.

import { Capacitor, registerPlugin } from "@capacitor/core";
import { App } from "@capacitor/app";
import { LocalNotifications } from "@capacitor/local-notifications";
import { buildReminderJobs, SLOT_SNOOZE } from "../src/lib/reminderJobs.mjs";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";

/** The Java plugin in android/app/src/main/java/sh/tasks/app/SharePlugin.java.
 *  It is the half of share-in that Capacitor does not provide. */
const Share = registerPlugin("Share");
/** The widget bridge (WidgetPushPlugin.java): hands the model to the widget and
 *  collects ticks pressed while the app was closed. */
const WidgetBridge = registerPlugin("WidgetBridge");
/** v79: updates without reinstalling (BundlePlugin.java). Reads, downloads and
 *  removes ONE file: bundle.js. Nothing else about the app changes. */
const Bundle = registerPlugin("Bundle");
/** v81: app limits (BlockPlugin.java). Permission checks, settings deep links,
 *  and the rule list -- the 15-second watch itself runs in Java. */
const Block = registerPlugin("Block");

// v92: reminders live in their own id range so the routine sweeps (which cancel
// "everything that is not the night check") can never touch them.
// reminder alarms live at ids >= 1,000,000 (src/lib/reminderJobs.mjs); routine sweeps must never touch them
const isReminderId = (id) => id >= 1000000;
const NIGHT_ID = 7303;      // 03:0x -- one fixed id, rescheduled, never stacked
const SNAPSHOT = "tasksh-snapshot.json";

/** Reads every tasksh.* key. The snapshot is the app's own vocabulary, so the
 *  wrapper does not need to know what the app stores. */
function dumpStore() {
  const out = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("tasksh.")) out[k] = localStorage.getItem(k);
    }
  } catch { /* blocked */ }
  return out;
}

/** Mirrors the store to a file the OS will not evict with browser data. */
async function snapshot() {
  const data = dumpStore();
  const body = JSON.stringify({ at: new Date().toISOString(), keys: Object.keys(data).length, data });
  try {
    await Filesystem.writeFile({
      path: SNAPSHOT,
      data: body,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    return { ok: true, keys: Object.keys(data).length };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/** Reads the last snapshot back, for the restore path. */
async function readSnapshot() {
  try {
    const f = await Filesystem.readFile({ path: SNAPSHOT, directory: Directory.Documents, encoding: Encoding.UTF8 });
    const parsed = JSON.parse(f.data);
    return parsed && parsed.data ? parsed : null;
  } catch { return null; }
}

/** Puts that snapshot back into localStorage. Returns how many keys landed. */
async function restoreSnapshot() {
  const snap = await readSnapshot();
  if (!snap) return { ok: false, keys: 0 };
  let n = 0;
  for (const [k, v] of Object.entries(snap.data || {})) {
    if (!k.startsWith("tasksh.")) continue;
    try { localStorage.setItem(k, v); n++; } catch { /* quota */ }
  }
  return { ok: n > 0, keys: n, at: snap.at };
}

/** The nightly wake-up.
 *
 *  Not a reminder: a silent notification at 03:01 whose tap/resume path runs
 *  the settle. allowWhileIdle is what makes it survive Doze -- without it
 *  Android batches it into the next maintenance window and "every night" turns
 *  back into "whenever I open it".
 */
async function scheduleNight(hour = 3, minute = 1) {
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== "granted") await LocalNotifications.requestPermissions();
    await LocalNotifications.cancel({ notifications: [{ id: NIGHT_ID }] });
    await LocalNotifications.schedule({
      notifications: [{
        id: NIGHT_ID,
        title: "the night check",
        body: "settling yesterday",
        silent: true,
        schedule: { on: { hour, minute }, allowWhileIdle: true, repeats: true },
        smallIcon: "ic_stat_icon",
      }],
    });
    const pending = await LocalNotifications.getPending();
    return { ok: true, pending: pending.notifications.filter((n) => n.id === NIGHT_ID).length };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/** Copies the widget model into native storage and redraws the widget. */
async function pushWidget(json) {
  try {
    const r = await WidgetBridge.pushWidget({ json: String(json || "") });
    return { ok: !!(r && r.ok) };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}

/** Whatever the widget queued: a JSON array string of {id, day}. */
async function takeWidgetActions() {
  try {
    const r = await WidgetBridge.takeWidgetActions();
    return (r && r.actions) || "[]";
  } catch { return "[]"; }
}

/** v79: is a downloaded bundle active, and how big is it? */
async function bundleInfo() {
  try {
    const r = await Bundle.info();
    return { path: (r && r.path) || "", bytes: (r && r.bytes) || 0 };
  } catch (e) { return { path: "", bytes: 0 }; }
}

/** v79: downloads a newer bundle.js and swaps it in. Verifies the size the
 *  feed promised, then the SHA-256, before anything replaces the old file. */
async function bundleDownload(url, sha256, bytes) {
  try {
    const r = await Bundle.download({ url: String(url || ""), sha256: String(sha256 || ""), bytes: String(bytes || "") });
    return { ok: !!(r && r.ok), bytes: (r && r.bytes) || 0, error: (r && r.error) || "" };
  } catch (e) { return { ok: false, bytes: 0, error: String(e && e.message || e) }; }
}

/** v79: back to the bundle shipped inside the APK. */
async function bundleClear() {
  try {
    const r = await Bundle.clear();
    return { ok: !!(r && r.ok) };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}

/** v81: are the blocker's permissions granted, and what are the rules? */
async function blockStatus() {
  try {
    const r = await Block.status();
    return {
      usage: !!(r && r.usage), overlay: !!(r && r.overlay), battery: !!(r && r.battery),
      notification: !!(r && r.notification),
      rules: (r && r.rules) || "{}", today: (r && r.today) || "",
    };
  } catch (e) {
    return { usage: false, overlay: false, battery: false, notification: false, rules: "{}", today: "", error: String(e && e.message || e) };
  }
}

/** Opens the one settings page that grants `which`. There is no in-app dialog
 *  for Usage Access or overlay, so this is the only honest route. */
async function blockOpen(which) {
  try { const r = await Block.open({ which: String(which || "") }); return { ok: !!(r && r.ok) }; }
  catch { return { ok: false }; }
}

/** Saves the limits and starts or stops the watcher. */
async function blockSave(json) {
  try {
    const r = await Block.save({ json: String(json || "{}") });
    return { ok: !!(r && r.ok), on: !!(r && r.on), usage: !!(r && r.usage) };
  } catch (e) { return { ok: false, on: false, usage: false, error: String(e && e.message || e) }; }
}

/** Minutes used today per package, so the settings screen can be honest. */
async function blockUsage() {
  try {
    const r = await Block.usage();
    let minutes = {};
    try { minutes = JSON.parse((r && r.minutes) || "{}"); } catch { minutes = {}; }
    return { day: (r && r.day) || "", minutes };
  } catch { return { day: "", minutes: {} }; }
}

/** v83: every installed app with its icon and current limit. One call, one
 *  list, so the picker can scroll instead of being typed into. */
async function blockApps() {
  try {
    const r = await Block.apps();
    let apps = [];
    try { apps = JSON.parse((r && r.apps) || "[]"); } catch { apps = []; }
    return apps;
  } catch { return []; }
}

/** "youtube" -> [{pkg,label}] from what is actually installed. */
async function blockResolve(q) {
  try {
    const r = await Block.resolve({ q: String(q || "") });
    let apps = [];
    try { apps = JSON.parse((r && r.apps) || "[]"); } catch { apps = []; }
    return apps;
  } catch { return []; }
}

/** Disarms the night alarm. app.jsx calls this when penalties are turned off --
 *  without it the 03:01 notification kept firing for a rule that was disabled. */
async function cancelNight() {
  try {
    await LocalNotifications.cancel({ notifications: [{ id: NIGHT_ID }] });
    const pending = await LocalNotifications.getPending();
    return { ok: true, pending: pending.notifications.filter((n) => n.id === NIGHT_ID).length };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}

/** A real clock for a routine time, which the web can never offer.
 *  kind: "at" (a wall-clock time) — one notification, repeating daily. */
/** v83: asks the OS for notification permission. On Android 13+ this is a
 *  runtime dialog; before that it is granted at install. */
async function notifyPermission() {
  try {
    const r = await LocalNotifications.requestPermissions();
    return { granted: (r && r.display) === "granted" };
  } catch (e) { return { granted: false, error: String(e && e.message || e) }; }
}

/** v87: ONE place that builds a routine alarm, and it is the only place.
 *
 *  Two faults came from having this inline in two spots:
 *
 *   1. `smallIcon` was missing from the routine alarms entirely (`scheduleAll`
 *      and `scheduleRoutine`), so Android drew the notification with the app's
 *      own launcher icon -- the colourful tick in a black square he saw. The
 *      night check had the field; the routines never did.
 *   2. the body was the literal string "routine", which says nothing at a
 *      glance. It now carries the detail a person actually wants at the moment
 *      it fires: the time, the length, and the next thing after it.
 */
function routineNotification(r, id) {
  const [h, m] = String((r && r.time) || "07:00").split(":").map((x) => parseInt(x, 10) || 0);
  const dur = Math.max(0, Number(r && r.duration) || 0);
  const body = [to12hClient(h, m), dur > 0 ? `${dur} min` : ""].filter(Boolean).join("  ·  ");
  return {
    id,
    title: String((r && r.label) || "routine").slice(0, 60),
    body: body || "routine",
    smallIcon: "ic_stat_icon",
    // a routine is a nudge, not an alarm clock: silent keeps it out of the
    // way of an actual alarm, and it still appears in the tray
    silent: true,
    schedule: { on: { hour: h, minute: m }, allowWhileIdle: true, repeats: true },
  };
}

/** "18:00" -> "6:00 PM" on the bridge side. app.jsx has the same function, but
 *  the bridge is bundled separately and must not import from it. */
function to12hClient(h, m) {
  if (isNaN(h)) return "";
  const ampm = h >= 12 ? "PM" : "AM";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m || 0).padStart(2, "0")} ${ampm}`;
}

/** v83: schedules every routine natively and returns what the OS actually has
 *  pending -- which is the only proof a notification will fire. */
/** v90: one alarm per CLOCK TIME, not one per row.
 *
 *  He had two routines starting at the same minute and got two notifications
 *  for one of them -- "Free period" twice. Each row was given its own alarm, so
 *  two rows at 18:00 are two cards at 18:00, and the one that fires second
 *  looks like a duplicate of the one that fired first. A phone alarm is a
 *  moment, not a row: a minute can only begin once. So the rows are folded by
 *  their time before anything is scheduled, and a time shared by two routines
 *  produces one card that names both.
 *
 *  The id is derived from the TIME instead of from a row id as well, so even a
 *  caller that bypasses this function cannot stack two alarms on one minute. */
function foldByTime(list) {
  const byTime = new Map();
  for (const r of Array.isArray(list) ? list : []) {
    if (!r || !r.time) continue;
    const time = String(r.time).slice(0, 5);
    if (!byTime.has(time)) byTime.set(time, []);
    const bucket = byTime.get(time);
    // v91: the SAME ROUTINE twice in one minute -- a duplicated row in the list
    // -- is not two routines sharing a slot, it is one line of the list that
    // exists twice. Keep the first and ignore the copy; his screenshot showed
    // the same name at the same minute, which is this, not two rows.
    const name = String(r.label || "").trim();
    if (bucket.some((x) => String(x.label || "").trim() === name)) continue;
    bucket.push(r);
  }
  return [...byTime.entries()].map(([time, rows]) => {
    const first = rows[0];
    const labels = rows.map((r) => String(r.label || "routine"));
    const unique = [...new Set(labels)];
    // "Free period · Free period" is a duplicate on a card that exists to
    // remove one -- two rows with the same name are counted, not repeated.
    const label = labels.length === 1
      ? labels[0]
      : unique.length === 1
        ? `${unique[0]} · ${rows.length} routines`
        : unique.slice(0, 2).join(" · ") + (unique.length > 2 ? ` +${unique.length - 2}` : "");
    // the longest of the shared slots is what the card has to cover
    const duration = rows.reduce((a, r) => Math.max(a, Number(r.duration) || 0), 0);
    return { time, label, duration, rows: rows.length, firstId: first.id };
  });
}

/** 18:00 -> a stable id. Never 7303 (the night check) and never 9091 (the
 *  test ping), because those two are the ones the sweep must not touch. */
function timeAlarmId(time) {
  const [h, m] = String(time || "00:00").split(":").map((x) => parseInt(x, 10) || 0);
  const id = (h % 24) * 100 + (m % 60) + 1;   // 18:00 -> 1801 ... 03:00 -> 301
  return id === NIGHT_ID || id === 9091 ? id + 50000 : id;
}

async function scheduleAll(list) {
  const out = { ok: 0, failed: 0, pending: [], folded: 0 };
  const foldedList = foldByTime(list);
  for (const r of Array.isArray(list) ? list : []) {
    if (r && r.time) out.folded++;                 // rows in, for the report
  }
  out.folded = Math.max(0, out.folded - foldedList.length);
  for (const r of foldedList) {
    if (!r || !r.time) continue;
    const id = timeAlarmId(r.time);
    const res = await scheduleRoutine(r, id);
    if (res && res.ok) out.ok++; else out.failed++;
  }
  try {
    const p = await LocalNotifications.getPending();
    out.pending = ((p && p.notifications) || []).map((n) => ({ id: n.id, title: n.title }));
  } catch { out.pending = []; }
  return out;
}

/** v85: cancels every scheduled notification that is not the night check and
 *  not the test ping.
 *
 *  Why a sweep rather than a list: the old code cancelled by routine id, so a
 *  routine that was DELETED kept its daily alarm forever -- that is the
 *  "Anime / wind down" notification he got for a routine he does not have. The
 *  ids that only exist in a list the app no longer has cannot be named, but the
 *  OS still knows them, so it is asked what it holds.
 */
async function clearRoutineAlarms() {
  let cleared = 0, tray = 0, error;
  try {
    // (a) what is waiting to fire
    const p = await LocalNotifications.getPending();
    const all = ((p && p.notifications) || []).map((n) => n.id);
    const kills = all.filter((id) => id !== NIGHT_ID && id !== 9091 && !isReminderId(id));
    if (kills.length) {
      await LocalNotifications.cancel({ notifications: kills.map((id) => ({ id })) });
      cleared = kills.length;
    }
  } catch (e) {
    error = String((e && e.message) || e);
  }
  try {
    // (b) v87: what has ALREADY fired and is sitting in the shade.
    //
    // v85 only cancelled pending alarms, so a notification delivered by an
    // older build stayed on screen forever -- carrying that build's icon (the
    // colourful launcher icon) and a label from a routine that no longer
    // exists. Clearing the tray is the other half of "cancel".
    const delivered = await LocalNotifications.getDeliveredNotifications();
    const keep = new Set([NIGHT_ID, 9091]);
    const stale = ((delivered && delivered.notifications) || [])
      .filter((n) => !keep.has(n.id) && !isReminderId(n.id))
      .map((n) => ({ id: n.id }));
    if (stale.length) {
      await LocalNotifications.removeDeliveredNotifications({ notifications: stale });
      tray = stale.length;
    }
  } catch (e) {
    if (!error) error = String((e && e.message) || e);
  }
  return { cleared, tray, ...(error ? { error } : {}) };
}

/** v90: cancels everything that is waiting to fire, without rescheduling.
 *
 *  An alarm armed by an older build -- for a routine deleted a week ago, or the
 *  phantom "Rice / creative projects" that he never added -- does not appear in
 *  any list the app still holds, so nothing can name it. It has to be swept by
 *  asking the OS what it is holding. Used once per version on first launch,
 *  before the current list is scheduled. */
/** v94: (re)arms every reminder. `list` is toSyncShape() from the app. The job
 *  maths is src/lib/reminderJobs.mjs (unit-tested); this only talks to the OS.
 *  Reminders ring on their own high-importance channel with Snooze / Done buttons. */
const REMINDER_CHANNEL = "reminders";
const REMINDER_ACTIONS = "REMINDER";
let remSetup = false;
async function setupReminderUi() {
  if (remSetup) return;
  remSetup = true;
  try {
    await LocalNotifications.createChannel({ id: REMINDER_CHANNEL, name: "Reminders", description: "your reminders", importance: 5, visibility: 1, vibration: true, lights: true });
  } catch { /* older plugin: falls back to the default channel */ }
  try {
    await LocalNotifications.registerActionTypes({ types: [{ id: REMINDER_ACTIONS, actions: [{ id: "snooze", title: "Snooze 10 min" }, { id: "done", title: "Done", destructive: false }] }] });
    LocalNotifications.addListener("localNotificationActionPerformed", async (ev) => {
      try {
        const n = ev && ev.notification;
        if (!n || !n.extra || !n.extra.reminder || !n.extra.base) return;
        if (ev.actionId === "snooze") {
          // snoozed from the shade, with the app closed: a plain one-shot 10 minutes out
          await LocalNotifications.schedule({ notifications: [{ id: n.extra.base + SLOT_SNOOZE, title: n.title, body: n.body, smallIcon: "ic_stat_tasksh", channelId: REMINDER_CHANNEL, actionTypeId: REMINDER_ACTIONS, extra: n.extra, schedule: { at: new Date(Date.now() + 10 * 60000), allowWhileIdle: true } }] });
        }
      } catch { /* never throw out of a notification callback */ }
    });
  } catch { /* actions are a nicety */ }
}
async function scheduleReminders(list) {
  const out = { ok: true, armed: 0, failed: 0 };
  try {
    await setupReminderUi();
    const p = await LocalNotifications.getPending();
    const old = ((p && p.notifications) || []).map((n) => n.id).filter(isReminderId);
    if (old.length) await LocalNotifications.cancel({ notifications: old.map((id) => ({ id })) });
    const notifications = buildReminderJobs(list, Date.now()).map((j) => ({
      id: j.id, title: j.title, body: j.body, smallIcon: "ic_stat_tasksh", channelId: REMINDER_CHANNEL, actionTypeId: REMINDER_ACTIONS,
      extra: { reminder: j.reminderId, base: j.base },
      schedule: j.at ? { at: new Date(j.at), allowWhileIdle: true } : { on: j.on, repeats: true, allowWhileIdle: true },
    }));
    // one bad entry rejects a whole batch, so fall back to arming them one at a time
    try { if (notifications.length) await LocalNotifications.schedule({ notifications }); out.armed = notifications.length; }
    catch {
      for (const n of notifications) { try { await LocalNotifications.schedule({ notifications: [n] }); out.armed++; } catch { out.failed++; } }
    }
    out.ok = out.failed === 0;
  } catch (e) { out.ok = false; out.error = String((e && e.message) || e); }
  return out;
}

/** v94: can reminders actually ring? Notification permission + the exact-alarm switch
 *  (Android 12+ lets the user turn it off; without it alarms drift by minutes). */
async function reminderStatus() {
  const out = { permission: "unknown", exact: "unknown", pending: 0 };
  try { out.permission = (await LocalNotifications.checkPermissions()).display; } catch {}
  try { out.exact = (await LocalNotifications.checkExactNotificationSetting()).exact_alarm; } catch {}
  try { out.pending = ((await LocalNotifications.getPending()).notifications || []).filter((n) => isReminderId(n.id)).length; } catch {}
  return out;
}
async function fixReminderAccess() {
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== "granted") await LocalNotifications.requestPermissions();
    const ex = await LocalNotifications.checkExactNotificationSetting().catch(() => null);
    if (ex && ex.exact_alarm !== "granted") await LocalNotifications.changeExactNotificationSetting();
    return { ok: true };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}

async function sweepAlarms() {
  try {
    const p = await LocalNotifications.getPending();
    const all = ((p && p.notifications) || []).map((n) => n.id);
    const kills = all.filter((id) => id !== NIGHT_ID && id !== 9091 && !isReminderId(id));
    if (kills.length) await LocalNotifications.cancel({ notifications: kills.map((id) => ({ id })) });
    return { ok: true, cleared: kills.length };
  } catch (e) {
    return { ok: false, cleared: 0, error: String((e && e.message) || e) };
  }
}

/** v87: clears the whole tray. Used once on upgrade, so a notification born
 *  under an older icon cannot outlive the build that drew it. */
async function clearTray() {
  try {
    await LocalNotifications.removeAllDeliveredNotifications();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

/** v85: the only way routines may be scheduled.
 *
 *  Sweep first, then schedule what is actually in the list. Running this on
 *  every change to the routine list means an alarm can only exist for a routine
 *  that exists -- deleting one silences it on the very next edit.
 */
async function resyncRoutines(list) {
  const before = await clearRoutineAlarms();
  let out = { ok: 0, failed: 0, pending: [] };
  try {
    out = await scheduleAll(list);
  } catch (e) {
    out.error = String((e && e.message) || e);
  }
  return { ...out, cleared: before.cleared };
}

/** v83: a notification five seconds from now. The honest test: if this does
 *  not appear, the problem is the permission, not the schedule. */
async function notifyTest() {
  try {
    await LocalNotifications.schedule({
      notifications: [{
        id: 9091,
        title: "tasks.sh",
        body: "notifications are working",
        schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true },
      }],
    });
    return { ok: true };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}

async function scheduleRoutine(r, id) {
  // a bare call is still allowed: scheduleRoutine("label", "07:00", 5)
  const rec = (r && typeof r === "object") ? r : { label: String(r || "routine"), time: String(id === undefined ? "07:00" : arguments[1]) , duration: 0 };
  // v90: a routine is scheduled against its TIME, so a direct call cannot put
  // two alarms on the same minute either.
  const nid = (rec && rec.time) ? timeAlarmId(rec.time) : (Math.abs(Number(id) || 0) % 2147483647 || 1);
  try {
    // cancel first so a re-schedule REPLACES rather than stacking
    await LocalNotifications.cancel({ notifications: [{ id: nid }] });
    await LocalNotifications.schedule({ notifications: [routineNotification(rec, nid)] });
    return { ok: true, id: nid };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}

function onResume(cb) {
  App.addListener("appStateChange", ({ isActive }) => { if (isActive) cb(); });
  return () => App.removeAllListeners();
}

/** Text shared to tasks.sh from another app, if any. Consumed once: the Java
 *  side clears the intent so a resume cannot replay the same paragraph. */
async function takeSharedText() {
  try {
    const res = await Share.getShared();
    const text = res && res.text ? String(res.text).trim() : "";
    return text ? text : null;
  } catch { return null; }
}

/** v82: if this object is ever missing, the app silently believes it is in a
 *  browser -- which is exactly how "app limits" once told an app user that it
 *  only works in the app. A failed bridge must leave a trace, not a shrug. */
if (!window.taskshNative) {
  window.taskshBridgeError = "not installed";
}

window.taskshNative = {
  platform: Capacitor.getPlatform(),
  isNative: Capacitor.isNativePlatform(),
  version: "1",
  /** v82: what the shell actually has, so a missing plugin can be shown
   *  instead of guessed at. */
  plugins: ["WidgetBridge", "Bundle", "Block", "Share"],
  snapshot, readSnapshot, restoreSnapshot,
  scheduleNight, cancelNight, scheduleRoutine,
  pushWidget, takeWidgetActions,
  notifyPermission, scheduleAll, notifyTest, resyncRoutines, clearRoutineAlarms, clearTray, sweepAlarms, scheduleReminders, reminderStatus, fixReminderAccess,
  bundleInfo, bundleDownload, bundleClear,
  blockStatus, blockOpen, blockSave, blockUsage, blockResolve, blockApps,
  onResume, takeSharedText,
};

/** v82: a one-call health check. The app shows this string verbatim when
 *  something is missing, because "it does not work" is not a bug report. */
window.taskshHealth = async () => {
  const out = { platform: "unknown", bridge: true, plugins: {}, widget: false, bundle: false, block: null };
  try {
    out.platform = Capacitor.getPlatform();
    out.bridge = !!window.taskshNative;
    try { out.widget = !!(await WidgetBridge.info()); } catch { out.widget = false; }
  } catch (e) { out.error = String((e && e.message) || e); }
  return out;
};
