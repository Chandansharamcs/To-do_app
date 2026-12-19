import { useWidgetSettings } from "./widgetSettings.jsx";
import { widgetSummary } from "./lib/widgetSettings.mjs";
import { resolveSkins } from "./lib/skins.mjs";
import { parseQuickAdd } from "./lib/nlparse.mjs";
import APP_CSS from "./styles/app.css";
import BUTTONS_CSS from "./styles/buttons.css";
import SHOP_CSS from "./styles/shop.css";
import CHARTS_CSS from "./styles/charts.css";
import SKINS_CSS from "./styles/skins.css";
import { BootSplash, SceneLayer, useSkinApply } from "./skins.jsx";
import { useShopEngine } from "./shopState.jsx";
import { useReminderEngine, ReminderAlerts } from "./remindersState.jsx";
import { AlarmTakeover, useAlarmSources } from "./alarm.jsx";
import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { PRIORITIES, ensureIdSeedAbove, getISTDateString, getISTParts, makeId } from "./core.jsx";
import { computeStreak, linkBridge, linkUIBridge, propagateCompletion, refOf } from "./links.jsx";
import { LEVEL_COIN_REWARD, STORAGE_KEY_META, saveMeta, useAchievements, useLinks } from "./achievements.jsx";
import { formForLevel, petBus, undoBus, usePet } from "./pet.jsx";
import { THEMES, useTheme } from "./themes.jsx";
import { sound, useSoundToggle } from "./sound.jsx";
import { seedRoutines } from "./charts.jsx";
import { TabIcon, TypedName, VersionBadge, recordUpdateSeen, useISTClock, useRoutineStatus } from "./chrome.jsx";
import { RoutinesView } from "./routines.jsx";
import { STORAGE_KEY_NOTES, VaultView, seedNotes, seedProjects, seedVaultHabits } from "./vault.jsx";
import { APP_VERSION, habitTags, loadPresets, loadTags, normaliseHistory, presetRoutinesFrom, pushWidgetModel, savePresets, widgetModel, widgetQuests } from "./questModel.jsx";
import { QuestView, capBoards, computeTotalXP, habitDoneOn, levelFromXP, loadPenaltyState, logDailyDone, mergeHabitLists, nativeScheduleNight, nativeShell, penaltyApplyLedger, penaltyDaysToSettle, penaltyForDay, reconcileNotifications, savePenaltyState, seedBadHabits, seedGoodHabits, seedRewards, useTags, whenNative } from "./quest.jsx";
import { AchievementToast, CommandPalette, DailyView, LevelRewardScreen, LinkManager, STORAGE_KEY_BAD_HABITS, STORAGE_KEY_DAILY, STORAGE_KEY_DEVICE_ID, STORAGE_KEY_GOOD_HABITS, STORAGE_KEY_HABITS, STORAGE_KEY_INVENTORY, STORAGE_KEY_NOTIFY_ENABLED, STORAGE_KEY_PROJECTS, STORAGE_KEY_REWARDS, STORAGE_KEY_ROUTINES, STORAGE_KEY_TASKS, STORAGE_KEY_VAULT_HABITS, UndoToast, UpdatePill, drawDaily, migrateInventory, migrateTasksToInventory, questDayString, scrollToQuest, seedInventory, seedTasks, useNow } from "./daily.jsx";
import { EvolutionOverlay, ThemePicker, dropStaleBundle, subscribeToPush, syncRoutinesToWorker, unsubscribeFromPush } from "./overlays.jsx";
import { CompanionView } from "./companion.jsx";
import { collectStore, useCloudAutoBackup } from "./cloud.jsx";
import { useAppUpdate } from "./appUpdate.jsx";
import { expenseStore, runRecurring, useExpenseStore } from "./expenses.jsx";
import { TOOLS, TodayView, ToolsView, collectMaxId, loadStored } from "./tools.jsx";
import { TAB_DEFS_BASE } from "./shell.jsx";


function TodoApp() {
  const [tab, setTab] = useState("today");
  // v64: Ctrl+K / Cmd+K opens the palette. Escape closes it. Registered once,
  // on the window, so it works from any tab and from inside an input.
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => { if (!v) sound.open(); else sound.close(); return !v; });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [soundOn, toggleSound] = useSoundToggle();
  const changeTab = (t) => {
    if (t !== tab) sound.whoosh();
    setTab(t);
    // With seven tabs the bar can still overflow on a narrow phone or a long
    // pet name. Pull the selected one into view so the active tab is never
    // the one you can't see.
    try {
      const el = document.getElementById(`tab-${t}`);
      el && el.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
    } catch { /* jsdom / old webview */ }
  };
  // v86: "did my update go through" answered by this device, once per version.
  // Written on the first render of a version and never overwritten, so the
  // time in settings is the truth about THIS phone, not about the release.
  useEffect(() => { recordUpdateSeen(APP_VERSION); }, []);

  // v91: FIRST, throw away an outdated downloaded bundle.
  //
  // This runs before the notification work and before anything is scheduled,
  // because every other fix in this file is meaningless if the code that runs
  // is a bundle from an older build. When one is dropped the app reloads once,
  // onto the copy that shipped in the APK -- the only way to get the WebView off
  // a file it has already resolved.
  useEffect(() => {
    let done = false;
    whenNative(async () => {
      if (done) return;
      done = true;
      const res = await dropStaleBundle();
      if (!res || !res.dropped) {
        // nothing stale: clear the reload budget for the next time it happens
        try { localStorage.removeItem("tasksh.bundlereloads.v1"); } catch { /* fine */ }
        return;
      }
      // Count the reloads. A stale bundle is deleted, so the honest expectation
      // is zero or one; if this is reached twice the deletion is not taking
      // effect and reloading again would loop the app. Say so instead.
      const KEY = "tasksh.bundlereloads.v1";
      let n = 0;
      try { n = parseInt(localStorage.getItem(KEY) || "0", 10) || 0; } catch { n = 0; }
      if (n >= 1) {
        // do not reload again; the app keeps running on whatever is loaded
        try { localStorage.setItem(KEY, String(n + 1)); } catch { /* full */ }
        return;
      }
      try { localStorage.setItem(KEY, String(n + 1)); } catch { /* full */ }
      try { window.location.reload(); } catch { /* no window */ }
    });
  }, []);

  // v87: clear the notification shade ONCE per version.
  //
  // A notification keeps the icon it was born with, so every card delivered by
  // an older build wears that build's icon forever -- that is why his shade
  // showed the colourful launcher icon after the white tick shipped. Cancelling
  // pending alarms cannot touch those; only clearing the tray can.
  useEffect(() => {
    const n = nativeShell();
    if (!n || !n.clearTray) return;
    const key = "tasksh.traycleared.v1";
    try {
      if (localStorage.getItem(key) === APP_VERSION) return;
    } catch { return; }
    try {
      n.clearTray();
      localStorage.setItem(key, APP_VERSION);
    } catch { /* shell gone */ }
  }, []);

  // v90: sweep the ALARMS once per version, for the same reason as the tray
  // above and with a worse symptom.
  //
  // Two faults were left in his shade: a routine he has ("Free period") came up
  // twice, and a routine he does not have ("Rice / creative projects") came up
  // at all. The double is two rows that share a start minute -- see foldByTime
  // in the bridge; one minute, one alarm now. The phantom is an alarm armed by
  // an older build for a row that has since been renamed or deleted: it is
  // waiting in the OS, it is in no list the app holds, and cancelling by id
  // cannot name it. So on the first launch of a version, everything waiting is
  // cancelled and the current list is scheduled straight after. Keys from
  // previous versions are looked for by prefix, so an install that has never
  // run this still gets one sweep.
  const [tasks, setTasks] = useState(() => loadStored(STORAGE_KEY_TASKS, seedTasks));
  const [routines, setRoutines] = useState(() => loadStored(STORAGE_KEY_ROUTINES, seedRoutines));
  const [vaultHabits, setVaultHabits] = useState(() => loadStored(STORAGE_KEY_VAULT_HABITS, seedVaultHabits));
  const [projects, setProjects] = useState(() => loadStored(STORAGE_KEY_PROJECTS, seedProjects));
  const [notes, setNotes] = useState(() => loadStored(STORAGE_KEY_NOTES, seedNotes));

  // v54: money lives in a shared store so the companion can read it and
  // recurring rules can fire here, on open, rather than inside a tool the
  // user may not have visited for a week.
  const [money, setMoney] = useExpenseStore();
  const [recurNote, setRecurNote] = useState(null);

  /** Fire anything the recurring rules owe.
   *
   *  Keyed on the IST date string, not a timer: the app is usually resumed
   *  from the background rather than launched, and a setInterval that was
   *  suspended for three days is not going to notice the 1st went past.
   *  runRecurring is idempotent, so a re-render, a re-mount or a double
   *  effect in StrictMode cannot charge the same month twice. */
  const todayStrForRecur = getISTDateString(0);
  useEffect(() => {
    const { rules, added } = runRecurring(expenseStore.get().rules, todayStrForRecur);
    if (!added.length) return;
    setMoney((m) => ({ ...m, rules, items: [...m.items, ...added] }));
    const total = added.reduce((n, e) => n + e.amt, 0);
    setRecurNote(`${added.length} recurring ${added.length === 1 ? "entry" : "entries"} added · ${total}`);
    const t = setTimeout(() => setRecurNote(null), 6000);
    return () => clearTimeout(t);
  }, [todayStrForRecur]);

  // v36: the Tasks tab became an inventory + a daily draw. On the first launch
  // after upgrading, the old task list is folded in rather than discarded --
  // priority maps onto difficulty.
  //
  // v53: items also gained `tags` and `history`, so every load runs through
  // migrateInventory. Cheap, idempotent, and it also repairs an item typed
  // in by hand or restored from a v52 backup.
  const [inventory, setInventory] = useState(() => {
    const inv = loadStored(STORAGE_KEY_INVENTORY, null);
    if (Array.isArray(inv)) return migrateInventory(inv, loadTags());
    const old = loadStored(STORAGE_KEY_TASKS, null);
    return Array.isArray(old) && old.length
      ? migrateInventory(migrateTasksToInventory(old), loadTags())
      : seedInventory;
  });
  // Stamped onto a daily task when it is completed; kept current further
  // down, once routines and the clock are in scope.
  const questDayRef = useRef(getISTDateString(0));
  // ---- v73: the night ----
  //
  // Runs at the 03:00 rollover, and is caught up the first time the app is
  // open after it. The check is always for a day that has ENDED, never for
  // today, so nothing is charged before the day is over.
  //
  // It reads the finished day out of history rather than out of state: the
  // routine list keeps its own date strings and the daily board keeps a day
  // per completed quest, so the numbers survive a reload, a device change and
  // a sync. Nothing is written to the routines or the quests -- the cost lands
  // in a ledger, and the graph subtracts it.
  // ---- v73: preset controller ----
  const [presetState, setPresetState] = useState(loadPresets);
  useEffect(() => { savePresets(presetState); }, [presetState]);

  const presetCtl = useMemo(() => ({
    presets: presetState.presets,
    activeId: presetState.activeId,
    create(name, list) {
      const id = makeId();
      setPresetState((st) => ({
        ...st,
        presets: [...st.presets, { id, name: String(name).slice(0, 24), routines: list, madeAt: Date.now() }],
      }));
    },
    updateFromCurrent(id, current, makeIdFn) {
      const snapshot = presetRoutinesFrom(current, makeIdFn);
      setPresetState((st) => ({
        ...st,
        presets: st.presets.map((p) => (p.id === id ? { ...p, routines: snapshot, madeAt: Date.now() } : p)),
      }));
    },
    /** Applying REPLACES the list, which is the point of a season swap -- and
     *  is why the UI asks first. Ids are fresh so nothing collides with the
     *  history of the routines being replaced. */
    apply(id) {
      const p = presetState.presets.find((x) => x.id === id);
      if (!p) return;
      setRoutines(p.routines.map((r) => ({ ...r, id: makeId(), history: [] })));
      setPresetState((st) => ({ ...st, activeId: id }));
    },
    remove(id) {
      setPresetState((st) => ({
        presets: st.presets.filter((p) => p.id !== id),
        activeId: st.activeId === id ? null : st.activeId,
      }));
    },
  }), [presetState, setRoutines]);

  // v77: a paragraph shared from another app (Android only). Read once on
  // mount; the bridge clears the intent so a resume cannot replay it.
  const [sharedText, setSharedText] = useState(null);
  useEffect(() => {
    const n = nativeShell();
    if (!n || !n.takeSharedText) return;
    let cancelled = false;
    n.takeSharedText().then((t) => { if (!cancelled && t) setSharedText(t); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const [penalty, setPenalty] = useState(loadPenaltyState);
  const penaltyRef = useRef(penalty);
  penaltyRef.current = penalty;

  const settleNight = useCallback(() => {
    const today = getISTDateString(0);
    const yesterday = getISTDateString(-1);
    const st = penaltyRef.current;
    // First ever run: mark today as settled and charge nothing. Nobody should
    // be fined for a day the app was not watching.
    if (!st.lastDay) {
      const seeded = { ...st, lastDay: today };
      penaltyRef.current = seeded;
      setPenalty(seeded);
      savePenaltyState(seeded);
      return;
    }
    const days = penaltyDaysToSettle(st.lastDay, today, yesterday);
    if (!days.length) return;
    let ledger = st.ledger;
    for (const day of days) {
      const routinesDone = routinesRef.current.filter((r) => (r.history || []).includes(day)).length;
      // "at least one of the three": count only the quests actually drawn for
      // that day, not every quest in the library.
      const board = Array.isArray(st.boards && st.boards[day]) ? st.boards[day] : [];
      const questsKnown = board.length > 0;
      const questsDone = questsKnown
        ? board.filter((id) => inventoryRef.current.some((t) => String(t.id) === id && (t.history || []).includes(day))).length
        : 0;
      const actions = penaltyForDay(
        { day, routinesDone, questsDone, tags: tagsRef.current, questsKnown },
        st.cfg,
      );
      ledger = penaltyApplyLedger(ledger, actions);
    }
    const next = { ...st, ledger, lastDay: today };
    penaltyRef.current = next;
    setPenalty(next);
    savePenaltyState(next);
  }, []);

  // refs so the settle function never has to be rebuilt (and re-armed) when a
  // routine is ticked
  const routinesRef = useRef(routines);
  routinesRef.current = routines;
  const inventoryRef = useRef(inventory);
  inventoryRef.current = inventory;
  const tagsRef = useRef(null);

  /** Applies any tick pressed on the widget while this tab was closed.
   *
   *  The widget cannot write localStorage, so it queues {id, day} in native
   *  storage and the app drains that queue. It only ever ADDS a done day: a
   *  widget tap can complete something, never un-complete it, so firing it
   *  twice is harmless.
   */
  const drainWidgetActions = useCallback(() => {
    const n = nativeShell();
    if (!n || !n.takeWidgetActions) return;
    Promise.resolve(n.takeWidgetActions()).then((raw) => {
      let acts = [];
      try { acts = typeof raw === "string" ? JSON.parse(raw || "[]") : (raw || []); } catch { acts = []; }
      if (!Array.isArray(acts) || !acts.length) return;

      // v81: the queue carries two kinds now. A row tapped in the widget's
      // quest list is a QUEST completion and belongs on the board -- routing it
      // to the routine list would look for a routine with the same id and find
      // nothing.
      const quests = acts.filter((a) => (a && a.kind) === "quest");
      const routines = acts.filter((a) => !(a && a.kind) || a.kind === "routine");

      if (routines.length) {
        setRoutines((prev) => prev.map((r) => {
          const hit = routines.find((a) => String(a && a.id) === String(r.id));
          if (!hit) return r;
          const day = String(hit.day || getISTDateString(0));
          if ((r.history || []).includes(day)) return r;
          return { ...r, history: [...(r.history || []), day].slice(-60) };
        }));
      }

      if (quests.length) {
        // Add-only, exactly like the routine path: a tap can complete a quest,
        // never un-complete one, so a double tap is harmless.
        setInventory((prev) => prev.map((t) => {
          const hit = quests.find((a) => String(a && a.id) === String(t.id));
          if (!hit) return t;
          const day = String(hit.day || getISTDateString(0));
          if ((t.history || []).includes(day)) return t;
          return { ...t, history: [...(t.history || []), day].slice(-366) };
        }));
      }

      sound.check();
    }).catch(() => {});
  }, [setRoutines]);

  useEffect(() => { drainWidgetActions(); }, [drainWidgetActions]);

  // v76: in the Android shell the OS wakes us instead of a timer.
  useEffect(() => {
    const n = nativeShell();
    if (!n || !n.onResume) return undefined;
    const stop = n.onResume(() => { settleNight(); drainWidgetActions(); });
    return () => { if (typeof stop === "function") stop(); };
  }, [settleNight, drainWidgetActions]);

  // Keep the OS alarm in step with the rules: turning penalties off cancels it.
  useEffect(() => { nativeScheduleNight(penalty.cfg); }, [penalty.cfg]);

  useEffect(() => {
    settleNight();
    // A tab left open across 03:00 has to notice. 30s is far more often than
    // the night changes, and costs a string compare.
    const t = setInterval(settleNight, 30000);
    const onVis = () => { if (!document.hidden) settleNight(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [settleNight]);

  const [daily, setDaily] = useState(() => loadStored(STORAGE_KEY_DAILY, { day: "", picks: {}, done: [] }));

  // v78/v81: keep the home-screen widget in step with the routines AND today's
  // quest board. Declared here, after `daily`, because the dependency array is
  // evaluated during render -- above the declaration it is a temporal dead zone
  // crash, not a warning.



  // Keep the day's drawn board so tomorrow's night can judge it. Records only
  // when the picks actually change, so this is a no-op on every other render.
  useEffect(() => {
    if (!daily || !daily.day) return;
    const ids = Object.values(daily.picks || {}).filter((x) => x !== null && x !== undefined).map((x) => String(x));
    if (!ids.length) return;
    const st = penaltyRef.current;
    const have = st.boards && st.boards[daily.day];
    if (Array.isArray(have) && have.length === ids.length && have.every((v, i) => v === ids[i])) return;
    const next = { ...st, boards: capBoards({ ...(st.boards || {}), [daily.day]: ids }) };
    penaltyRef.current = next;
    setPenalty(next);
    savePenaltyState(next);
  }, [daily]);

  // v35 merged good+bad into one list. On first launch after the upgrade the
  // merged key is absent, so fold the two old lists together; mergeHabitLists
  // is arithmetically identity-preserving, so nobody's XP or level moves.
  const [habits, setHabits] = useState(() => {
    const merged = loadStored(STORAGE_KEY_HABITS, null);
    if (Array.isArray(merged)) return merged;
    return mergeHabitLists(
      loadStored(STORAGE_KEY_GOOD_HABITS, seedGoodHabits),
      loadStored(STORAGE_KEY_BAD_HABITS, seedBadHabits),
    );
  });
  const [rewards, setRewards] = useState(() => loadStored(STORAGE_KEY_REWARDS, seedRewards));
  const totalXP = useMemo(
    () => computeTotalXP(habits, inventory),
    [habits, rewards, inventory]
  );
  const currentLevel = useMemo(() => levelFromXP(totalXP).level, [totalXP]);
  const themeCtl = useTheme(currentLevel);
  const petCtl = usePet(currentLevel);
  const { links, setLinks } = useLinks();
  const tagCtl = useTags();
  // the night needs the tag list, and it lives below the runner
  tagsRef.current = tagCtl.tags;
  const [linkTarget, setLinkTarget] = useState(null);   // ref string or null

  // any view can request the link sheet without prop-drilling
  useEffect(() => linkUIBridge.register((ref) => setLinkTarget(ref)), []);

  // One place that knows how to fan a completion out to linked items.
  useEffect(() => linkBridge.register((kind, id, done) => {
    propagateCompletion(
      refOf(kind, id), done, links,
      { setRoutines, setVaultHabits, setHabits },
      getISTDateString(0)
    );
  }), [links]);

  // Achievements read a single derived snapshot. Memoised so the evaluation
  // effect only re-runs when something it actually depends on changes.
  const todayStr = getISTDateString(0);
  const achSnapshot = useMemo(() => {
    const meta = loadStored(STORAGE_KEY_META, {});
    return {
      level: currentLevel,
      tasksDone: tasks.filter((t) => t.done).length,
      bestStreak: Math.max(
        habits.reduce((m, h) => Math.max(m, computeStreak(normaliseHistory(h.history).filter((e) => e.t === "done").map((e) => e.d))), 0),
        routines.reduce((m, r) => Math.max(m, computeStreak(r.history)), 0)
      ),
      doneToday: habits.filter((h) => habitDoneOn(h, todayStr)).length,
      totalHabits: habits.length,
      routinesDoneToday: routines.filter((r) => (r.history || []).includes(todayStr)).length,
      totalRoutines: routines.length,
      vaultCount: vaultHabits.length,
      friendship: petCtl.pet.friendship,
      petStage: petCtl.pet.stage,
      chats: petCtl.pet.chats,
      calmSessions: meta.calmSessions || 0,
      earlyFinish: !!meta.earlyFinish,
      lateFinish: !!meta.lateFinish,
      returnedAfterGap: !!meta.returnedAfterGap,
    };
  }, [currentLevel, tasks, habits, routines, vaultHabits, petCtl.pet, todayStr]);

  const achCtl = useAchievements(achSnapshot);

  // v66: the nav needs to know where the selection sits, not just which tab
  // is on, because the magnification and the travelling puck are both
  // functions of distance from it.
  const TAB_DEFS = useMemo(
    () => TAB_DEFS_BASE.map(([id, label]) => [id, id === "pet" ? petCtl.pet.name.toLowerCase() : label]),
    [petCtl.pet.name],
  );
  const activeTabIndex = Math.max(0, TAB_DEFS.findIndex(([id]) => id === tab));


  /** v45: a quest can now be completed from the Tasks board or from Today,
   *  so the rule about paying for it lives in exactly one place. Two buttons
   *  wired to two copies of this is how a quest gets paid for twice. */
  const completeQuest = useCallback((id, coins) => {
    if ((daily.done || []).includes(id)) return;          // paid once, never twice
    // the guard above answers "should this pay?"; the updater below is
    // idempotent anyway, because the two are not the same question and
    // React does not promise the updater runs when you call it
    setDaily((d) => ((d.done || []).includes(id) ? d : { ...d, done: [...(d.done || []), id] }));
    achCtl.addCoins(coins);
    // v53: the same tick also writes the day into the task's own history,
    // which is what the radar and the level read. Stamped with the QUEST day
    // rather than the calendar day -- the board rolls at the first routine,
    // so something finished at 01:00 belongs to the day you were awake for,
    // and dating it tomorrow would let that task be completed twice.
    setInventory((prev) => logDailyDone(prev, id, questDayRef.current));
    sound.success();
    petBus.emit("habitDone");
  }, [daily, achCtl]);

  // Level-up detection. Stored separately from XP so a reward screen fires
  // once per level crossed, even if the app was closed when it happened.
  const [levelReward, setLevelReward] = useState(null);
  useEffect(() => {
    const meta = loadStored(STORAGE_KEY_META, null);

    // FIRST RUN: the starter data ships with enough logged history to put a
    // brand-new profile at level 2, so the old `seen || 1` fallback fired a
    // "LEVEL UP" celebration at the user before they had done anything. The
    // same applies to importing a backup. Record where they actually are and
    // stay quiet -- only levels crossed *while using the app* are a moment.
    if (!meta || meta.seenLevel === undefined) {
      saveMeta({ seenLevel: currentLevel });
      return;
    }

    const seen = meta.seenLevel;
    if (currentLevel > seen) {
      const coins = LEVEL_COIN_REWARD(currentLevel);
      achCtl.addCoins(coins);
      // If several levels were crossed at once, report every theme unlocked
      // in the span -- not just one landing exactly on the new level.
      const spanned = THEMES.filter((t) => t.unlockLevel > seen && t.unlockLevel <= currentLevel);
      setLevelReward({
        level: currentLevel,
        coins,
        unlockedTheme: spanned.length ? spanned[spanned.length - 1] : null,
        extraThemes: spanned.length > 1 ? spanned.length - 1 : 0,
        evolvedTo: formForLevel(currentLevel).stage > formForLevel(seen).stage ? formForLevel(currentLevel).stage : null,
      });
      saveMeta({ seenLevel: currentLevel });
    } else if (currentLevel < seen) {
      saveMeta({ seenLevel: currentLevel });
    }
  }, [currentLevel]);
  const [input, setInput] = useState("");
  const [priority, setPriority] = useState("mid");
  const [filter, setFilter] = useState("all");
  const inputRef = useRef(null);
  const importInputRef = useRef(null);
  const [dataMsg, setDataMsg] = useState(null);
  const now = useNow();
  const [notifyEnabled, setNotifyEnabled] = useState(
    () => localStorage.getItem(STORAGE_KEY_NOTIFY_ENABLED) === "1"
  );
  const [notifyBusy, setNotifyBusy] = useState(false);
  // Backup choice popup. DESIGN.md forbids modals for EDITING -- inline only --
  // but this is a one-shot confirmation with a consequence attached, and
  // burying "this file contains your API keys" in a panel nobody scrolls to is
  // how a key ends up in a group chat. It gets its own moment.
  const [backupAsk, setBackupAsk] = useState(false);
  const [showThemes, setShowThemes] = useState(false);
  const remEngine = useReminderEngine();
  useAlarmSources(routines);
  const widgetShop = useShopEngine();
  const [widgetSettings] = useWidgetSettings();
  const skins = useSkinApply();
  useEffect(() => {
    const today = getISTDateString(0);
    const model = widgetModel(routines, Date.now(), widgetQuests(daily, inventory, today));
    model.widget = { view: widgetSettings.view, design: resolveSkins(widgetShop).widget,
      summary: widgetSummary({ routines, habits, inventory, today, totalXP, level: currentLevel, protectedDays: widgetShop.protectedDays }) };
    pushWidgetModel(model);
  }, [routines, daily, inventory, habits, totalXP, currentLevel, widgetShop, widgetSettings]);

  // Sync the schedule whenever it changes, regardless of the notification
  // toggle. Push was the original reason this existed, but the home-screen
  // widget reads the same KV entry via GET /next -- gating on notifyEnabled
  // meant a user with notifications off had a widget frozen on whatever the
  // schedule looked like the last time they were on.
  //
  // Only { id, time, label, duration } goes up. No habits, no XP, no tasks.
  useEffect(() => {
    syncRoutinesToWorker(routines);
  }, [routines]);

  //
  // v91: this used to run once per version, keyed on a localStorage string, and
  // only when the notification switch was on. Both halves were wrong, and he
  // paid for it: after 5.36.0 his shade still showed a routine twice, each card
  // saying "routine" -- the body text v87 deleted -- wearing the launcher icon.
  // A card is a photograph of the alarm that fired. A repeating alarm keeps the
  // payload it was armed with until something cancels and re-arms it, so those
  // were alarms from a build before v87 that had never been touched: the sweep
  // was skipped because the version key said it had already run, and the whole
  // reconcile path sits behind `if (!notifyEnabled) return`.
  //
  // So the sweep now runs on EVERY launch, unconditionally, before anything is
  // scheduled. It is a handful of cancellations, it is idempotent, and it is
  // the only thing that can reach an alarm whose id the app no longer knows.
  // Notifications off does not mean "leave old alarms armed" -- it means the
  // opposite.
  useEffect(() => {
    const n = nativeShell();
    if (!n) return;
    let cancelled = false;
    const stop = whenNative(async () => {
      if (cancelled) return;
      try {
        // one pass, in order: empty the queue, then arm exactly the current
        // list if the switch is on. Sequencing matters -- a sweep that lands
        // after a schedule would cancel the good alarms along with the bad.
        if (notifyEnabled && n.resyncRoutines) {
          await reconcileNotifications(routines);
        } else if (n.sweepAlarms) {
          await n.sweepAlarms();
        }
      } catch { /* shell gone */ }
    });
    return () => { cancelled = true; stop(); };
  }, []);

  // v87: notifications are reconciled, not scheduled once.
  //
  // Runs on boot, on resume, and whenever the list or the switch changes. It
  // waits for the bridge instead of giving up when the bridge is not there yet,
  // which is the bug that let a deleted routine keep ringing for days.
  useEffect(() => {
    if (!notifyEnabled) return;
    let cancelled = false;

    const run = () => { if (!cancelled) reconcileNotifications(routines); };

    // 1. the boot pass owns the first run (see the v91 effect above); this one
    //    only has to react to edits and to coming back to the foreground.
    // 2. after any burst of edits settles
    const t = setTimeout(run, 1200);
    // 3. every time the app comes back to the foreground
    const onVis = () => { if (!document.hidden) run(); };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelled = true;
      clearTimeout(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [routines, notifyEnabled]);

  const toggleNotify = async () => {
    if (notifyBusy) return;

    // v83: in the Android shell there is no Web Push to subscribe to, because a
    // WebView has no PushManager. The OS itself schedules the reminder, so this
    // asks the app's own scheduler first. Previously web push was attempted
    // unconditionally and failed with a message about browsers, which is
    // technically true here and useless to the person reading it.
    const n = nativeShell();
    if (n && n.scheduleAll) {
      setNotifyBusy(true);
      try {
        if (notifyEnabled) {
          // v85: turning off used to call n.cancelRoutine, which the bridge has
          // never exposed -- so the switch said "off" and every alarm stayed
          // armed. It sweeps what the OS actually holds instead.
          const swept = n.clearRoutineAlarms ? await n.clearRoutineAlarms() : { cleared: 0 };
          localStorage.setItem(STORAGE_KEY_NOTIFY_ENABLED, "0");
          setNotifyEnabled(false);
          showDataMsg("success", `Notifications off — ${swept.cleared || 0} alarm${(swept.cleared || 0) === 1 ? "" : "s"} removed`);
          setNotifyBusy(false);
          return;
        }
        const perm = n.notifyPermission ? await n.notifyPermission() : { granted: true };
        if (!perm || !perm.granted) {
          showDataMsg("error", "Notification permission was refused — allow it in Android settings, then try again.");
          setNotifyBusy(false);
          return;
        }
        // v85: sweep then schedule. Turning this on is also the moment to clear
        // whatever armed itself under an older version of the list.
        const slim = routines.map((r) => ({
          id: r.id, label: r.label, time: r.time, duration: r.duration,
        }));
        const res = n.resyncRoutines ? await n.resyncRoutines(slim) : await n.scheduleAll(slim);
        localStorage.setItem(STORAGE_KEY_NOTIFY_ENABLED, "1");
        setNotifyEnabled(true);
        showDataMsg("success", `Notifications on — ${res.ok} routine${res.ok === 1 ? "" : "s"} scheduled by the phone${res.cleared ? ` · ${res.cleared} stale alarm${res.cleared === 1 ? "" : "s"} removed` : ""}`);
      } catch (err) {
        showDataMsg("error", err.message || "Couldn't set up notifications");
      } finally {
        setNotifyBusy(false);
      }
      return;
    }

    setNotifyBusy(true);
    try {
      if (notifyEnabled) {
        await unsubscribeFromPush();
        localStorage.setItem(STORAGE_KEY_NOTIFY_ENABLED, "0");
        setNotifyEnabled(false);
        showDataMsg("success", "Notifications turned off");
      } else {
        await subscribeToPush();
        await syncRoutinesToWorker(routines, { force: true });
        localStorage.setItem(STORAGE_KEY_NOTIFY_ENABLED, "1");
        setNotifyEnabled(true);
        showDataMsg("success", "Notifications on — you'll get pinged when a routine starts");
      }
    } catch (err) {
      showDataMsg("error", err.message || "Couldn't set up notifications");
    } finally {
      setNotifyBusy(false);
    }
  };

  const showDataMsg = (type, text) => {
    setDataMsg({ type, text });
  };

  useEffect(() => {
    if (!dataMsg) return;
    const t = setTimeout(() => setDataMsg(null), 3200);
    return () => clearTimeout(t);
  }, [dataMsg]);

  // BACKUP (v34)
  //
  // Sweeps every `tasksh.*` key out of localStorage rather than listing eight
  // of them by hand. The old export named its keys explicitly and silently
  // dropped the other fifteen -- edited sub-area tags, achievements, wallet,
  // pet, links, themes, sound. You only discovered that on restore, which is
  // the worst possible moment. A list that has to be updated every time a
  // feature adds a key is a list that will be wrong.
  //
  // `full` decides whether AI keys ride along. Default export excludes them
  // (AGENTS.md R12: backups get shared between devices and people). The
  // "with keys" variant is opt-in and says so on the button, because a file
  // that quietly contains credentials is how credentials leak.
  const exportData = (full = false) => {
    try {
      // deviceId is per-install: restoring it onto a second device would
      // make both phones share one push subscription.
      const store = collectStore(full, [STORAGE_KEY_DEVICE_ID]);

      const payload = {
        app: "tasks.sh",
        version: 2,
        exportedAt: new Date().toISOString(),
        containsKeys: full,
        // `store` is the real backup: raw key -> raw JSON string.
        store,
        // `data` is kept so v2 files still restore in an older build, and so
        // the file stays readable by eye.
        data: { tasks, routines, vaultHabits, projects, notes, habits, rewards },
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const stamp = getISTDateString(0);
      const a = document.createElement("a");
      a.href = url;
      a.download = `tasks-sh-backup-${stamp}${full ? "-with-keys" : ""}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showDataMsg("ok", full ? "backup exported — contains your API keys" : "backup exported");
    } catch {
      showDataMsg("err", "export failed");
    }
  };

  const triggerImport = () => importInputRef.current?.click();

  const handleImportFile = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = ""; // so re-selecting the same file later still fires onChange
    if (!file) return;

    const reader = new FileReader();
    reader.onerror = () => showDataMsg("err", "couldn't read that file");
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== "object") throw new Error("bad shape");

        // v2: whole-store restore. Write every key back, then reload so each
        // hook re-reads its own slice. Reloading is deliberate -- half these
        // keys are only read in a useState initialiser, so setting them
        // without a reload would leave the UI showing stale values.
        if (parsed.store && typeof parsed.store === "object") {
          const keys = Object.keys(parsed.store).filter((k) => k.startsWith("tasksh."));
          if (!keys.length) throw new Error("empty store");
          for (const k of keys) {
            if (k === STORAGE_KEY_DEVICE_ID) continue;   // never clone a device id
            try { localStorage.setItem(k, parsed.store[k]); } catch {}
          }
          showDataMsg("ok", `restored ${keys.length} keys — reloading`);
          setTimeout(() => window.location.reload(), 700);
          return;
        }

        // v1 fallback: the old eight-array format.
        const data = parsed.data ? parsed.data : parsed;
        if (!data || typeof data !== "object") throw new Error("bad shape");

        const setters = {
          tasks: setTasks,
          routines: setRoutines,
          vaultHabits: setVaultHabits,
          projects: setProjects,
          notes: setNotes,
          habits: setHabits,
          rewards: setRewards,
        };

        let applied = 0;
        for (const key of Object.keys(setters)) {
          if (Array.isArray(data[key])) {
            setters[key](data[key]);
            applied++;
          }
        }

        if (applied === 0) {
          showDataMsg("err", "no recognizable data in that file");
          return;
        }

        ensureIdSeedAbove(collectMaxId(data));
        showDataMsg("ok", `imported ${applied} data set${applied === 1 ? "" : "s"}`);
      } catch {
        showDataMsg("err", "couldn't read that file — is it a tasks.sh backup?");
      }
    };
    reader.readAsText(file);
  };

  // in-app banner: fires when the "current" routine changes, so it's
  // visible no matter which tab you're on
  // v38: keep the running code fresh, and the data recoverable if it isn't.
  const update = useAppUpdate();
  useCloudAutoBackup();

  const ist = useISTClock();
  const nowMinutes = ist.hour * 60 + ist.minute;
  const { currentId: liveCurrentId, sorted: liveSorted } = useRoutineStatus(routines, nowMinutes);
  const [banner, setBanner] = useState(null);
  const prevCurrentIdRef = useRef(undefined);

  useEffect(() => {
    // skip the very first render so opening the app doesn't fire a banner
    if (prevCurrentIdRef.current === undefined) {
      prevCurrentIdRef.current = liveCurrentId;
      return;
    }
    if (liveCurrentId !== prevCurrentIdRef.current) {
      const routine = liveSorted.find((r) => r.id === liveCurrentId);
      if (routine) {
        setBanner({ id: liveCurrentId, label: routine.label, time: routine.time });
      }
      prevCurrentIdRef.current = liveCurrentId;
    }
  }, [liveCurrentId, liveSorted]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 6000);
    return () => clearTimeout(t);
  }, [banner]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_TASKS, JSON.stringify(tasks)); } catch {}
  }, [tasks]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_ROUTINES, JSON.stringify(routines)); } catch {}
  }, [routines]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_VAULT_HABITS, JSON.stringify(vaultHabits)); } catch {}
  }, [vaultHabits]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(projects)); } catch {}
  }, [projects]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_NOTES, JSON.stringify(notes)); } catch {}
  }, [notes]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_INVENTORY, JSON.stringify(inventory)); } catch {}
  }, [inventory]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_DAILY, JSON.stringify(daily)); } catch {}
  }, [daily]);

  // Redraw when the quest day rolls over. Keyed on the day STRING rather than
  // a timer so it also fires correctly after the app has been closed for days.
  const questDay = questDayString(routines, nowMinutes);
  // completeQuest is declared further up this component and needs the same
  // date to stamp a task's history with. A ref, not a dependency: it must be
  // readable before this line runs and must never be stale afterwards.
  questDayRef.current = questDay || getISTDateString(0);
  useEffect(() => {
    if (!questDay) return;
    if (daily.day !== questDay) setDaily(drawDaily(inventory, questDay));
  }, [questDay, inventory, daily.day]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_HABITS, JSON.stringify(habits)); } catch {}
  }, [habits]);


  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_REWARDS, JSON.stringify(rewards)); } catch {}
  }, [rewards]);

  const stats = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => t.done).length;
    const pending = total - done;
    const pct = total === 0 ? 0 : Math.round((done / total) * 100);
    return { total, done, pending, pct };
  }, [tasks]);

  const prioBreakdown = useMemo(() => {
    const open = tasks.filter((t) => !t.done);
    return PRIORITIES.map((p) => ({
      key: p.key,
      label: p.label,
      color: p.color,
      value: open.filter((t) => t.priority === p.key).length,
    }));
  }, [tasks]);

  const visible = useMemo(() => {
    let list = tasks;
    if (filter === "active") list = list.filter((t) => !t.done);
    if (filter === "done") list = list.filter((t) => t.done);
    return [...list].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      const order = { high: 0, mid: 1, low: 2 };
      return order[a.priority] - order[b.priority];
    });
  }, [tasks, filter]);

  const addTask = () => {
    const raw = input.trim();
    if (!raw) return;
    // natural-language quick add: "gym tomorrow 6pm !high #health" (src/lib/nlparse.mjs)
    const q = parseQuickAdd(raw, Date.now());
    const task = { id: makeId(), text: q.text, done: false, priority: q.priority || priority, createdAt: Date.now() };
    if (q.due) task.due = q.due;
    if (q.time) task.dueTime = q.time;
    setTasks((prev) => [...prev, task]);
    setInput("");
    inputRef.current?.focus();
    sound.click();
  };

  const toggleTask = (id) => {
    const willBeDone = !tasks.find((t) => t.id === id)?.done;
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
    if (willBeDone) { sound.check(); petBus.emit("taskDone"); } else { sound.untick(); }
  };

  const deleteTask = (id) => {
    const snapshot = tasks;
    const gone = tasks.find((t) => t.id === id);
    setTasks((prev) => prev.filter((t) => t.id !== id));
    sound.delete();
    undoBus.offer(() => setTasks(snapshot), gone ? `deleted "${gone.text}"` : "deleted a task");
  };

  const clearDone = () => {
    const snapshot = tasks;
    const n = tasks.filter((t) => t.done).length;
    setTasks((prev) => prev.filter((t) => !t.done));
    sound.whoosh();
    if (n > 0) undoBus.offer(() => setTasks(snapshot), `cleared ${n} done task${n === 1 ? "" : "s"}`);
  };

  return (
    <div className="app-root">
      <UpdatePill />
      {achCtl.current && (
        <AchievementToast id={achCtl.current} onDone={achCtl.shift} />
      )}
      <UndoToast />
      {levelReward && (
        <LevelRewardScreen
          level={levelReward.level}
          coins={levelReward.coins}
          unlockedTheme={levelReward.unlockedTheme}
          extraThemes={levelReward.extraThemes}
          evolvedTo={levelReward.evolvedTo}
          onDone={() => setLevelReward(null)}
        />
      )}
      {petCtl.evolution && (
        <EvolutionOverlay
          from={petCtl.evolution.from}
          to={petCtl.evolution.to}
          petName={petCtl.pet.name}
          onDone={petCtl.clearEvolution}
        />
      )}
      {linkTarget && (
        <LinkManager
          selfRef={linkTarget}
          data={{ routines, habits, vaultHabits }}
          links={links}
          setLinks={setLinks}
          onClose={() => setLinkTarget(null)}
        />
      )}
      {showThemes && (
        <ThemePicker
          ctl={themeCtl}
          level={currentLevel}
          totalXP={totalXP}
          earned={achCtl.earned}
          coins={achCtl.coins}
          onClose={() => setShowThemes(false)}
        />
      )}
      <style>{APP_CSS}{BUTTONS_CSS}{SHOP_CSS}{CHARTS_CSS}{SKINS_CSS}</style>
        <SceneLayer scene={skins.scene} />
        <BootSplash boot={skins.boot} />
      <AlarmTakeover open={() => window.dispatchEvent(new CustomEvent("tasksh-open-tool", { detail: "reminders" }))} />
      <ReminderAlerts alerts={remEngine.alerts} dismiss={remEngine.dismiss} snooze={remEngine.snooze} open={() => window.dispatchEvent(new CustomEvent("tasksh-open-tool", { detail: "reminders" }))} />

      <div className="panel">
        {update.pending && (
          <div
            className="update-bar"
            role="button"
            tabIndex={0}
            onClick={update.apply}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") update.apply(); }}
          >
            <span className="update-bar-icon">▲</span>
            <span>new build ready — tap to reload</span>
          </div>
        )}
        {banner && (
          <div className="quest-banner" onClick={() => setBanner(null)}>
            <span className="quest-banner-icon">▸</span>
            <span className="quest-banner-text">
              <b>Now:</b> {banner.label}
            </span>
            <button
              className="quest-banner-close"
              onClick={(e) => {
                e.stopPropagation();
                setBanner(null);
              }}
              aria-label="Dismiss"
            >
              <svg viewBox="0 0 24 24" width="12" height="12">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        )}
        <div className="titlebar">
          <div className="titlebar-left">
            <div className="dots">
              <span className="dot red" />
              <span className="dot amber" />
              <span className="dot green" />
            </div>
            <TypedName />
            <VersionBadge />
          </div>
          <div className="titlebar-right">
            <input
              type="file"
              accept="application/json"
              ref={importInputRef}
              onChange={handleImportFile}
              style={{ display: "none" }}
            />
            <button
              className={`titlebar-icon-btn ${notifyEnabled ? "notify-on" : ""}`}
              onClick={toggleNotify}
              disabled={notifyBusy}
              aria-label={notifyEnabled ? "Turn off notifications" : "Turn on notifications"}
              title={notifyEnabled ? "Notifications on — tap to turn off" : "Turn on routine notifications"}
            >
              {notifyEnabled ? (
                <svg viewBox="0 0 24 24" width="14" height="14">
                  <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="14" height="14">
                  <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M3 3l18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              )}
            </button>
            <button
              className="titlebar-icon-btn"
              onClick={toggleSound}
              aria-label={soundOn ? "Mute sound" : "Unmute sound"}
              title={soundOn ? "Mute sound" : "Unmute sound"}
            >
              {soundOn ? (
                <svg viewBox="0 0 24 24" width="14" height="14">
                  <path d="M4 9v6h4l5 5V4L8 9H4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M16.5 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="14" height="14">
                  <path d="M4 9v6h4l5 5V4L8 9H4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              )}
            </button>
            <button
              className="titlebar-icon-btn"
              onClick={() => { setPaletteOpen(true); sound.open(); }}
              aria-label="Search"
              title="Search (ctrl+k)"
            >
              <svg viewBox="0 0 24 24" width="15" height="15">
                <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M16.5 16.5L21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
            <button
              className="titlebar-icon-btn"
              onClick={() => { setShowThemes(true); sound.click(); }}
              aria-label="Themes"
              title="Themes"
            >
              <svg viewBox="0 0 24 24" width="14" height="14">
                <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M12 3a9 9 0 0 0 0 18" fill="currentColor" opacity="0.55" />
              </svg>
            </button>
            <button className="titlebar-icon-btn" onClick={triggerImport} aria-label="Import backup" title="Import backup">
              <svg viewBox="0 0 24 24" width="14" height="14">
                <path d="M12 16V4M7 9l5-5 5 5M4 20h16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <button className="titlebar-icon-btn" onClick={() => { setBackupAsk(true); sound.click(); }} aria-label="Export backup" title="Export backup">
              <svg viewBox="0 0 24 24" width="14" height="14">
                <path d="M12 4v12M7 11l5 5 5-5M4 20h16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <span className="clock">
              {new Date(now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })}
            </span>
          </div>
        </div>

        {backupAsk && (
          <div className="backup-ask-backdrop" onClick={() => setBackupAsk(false)}>
            <div className="backup-ask" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Export backup">
              <div className="backup-ask-head">
                <span className="note-prompt">~/backup</span>
                <span className="note-when">everything in one file</span>
              </div>
              <pre className="backup-ask-body">
tasks, routines, habits, notes, tags, achievements,
pet, wallet and themes are always included.
              </pre>
              <div className="backup-ask-warn">
                ⚠ including API keys makes this file a credential.
                anyone you send it to can spend your quota.
              </div>
              <div className="note-actions backup-ask-actions">
                <button className="note-btn save" onClick={() => { setBackupAsk(false); exportData(false); }}>
                  export
                </button>
                <button className="note-btn danger" onClick={() => { setBackupAsk(false); exportData(true); }}>
                  export with API keys
                </button>
                <button className="note-btn" onClick={() => setBackupAsk(false)}>cancel</button>
              </div>
            </div>
          </div>
        )}

        {dataMsg && (
          <div className={`data-toast ${dataMsg.type}`}>{dataMsg.text}</div>
        )}

        {/* A real tablist: screen readers announce "tab 3 of 6, selected"
            instead of six unrelated buttons. aria-selected also gives the
            active tab a programmatic state, not just a CSS class. */}


        <div
          key={tab}
          className="tab-content"
          id="tab-panel"
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
        >
        {tab === "today" ? (
          <TodayView
            routines={routines}
            setRoutines={setRoutines}
            tasks={tasks}
            setTasks={setTasks}
            daily={daily}
            inventory={inventory}
            onQuestComplete={completeQuest}
            tags={tagCtl.tags}
            vaultHabits={vaultHabits}
            habits={habits}
            rewards={rewards}
            setRewards={setRewards}
            totalXP={totalXP}
            coins={achCtl.coins}
            spend={(n) => achCtl.addCoins(-n)}
            setTab={changeTab}
            notes={notes}
            setNotes={setNotes}
            setInventory={setInventory}
          />
        ) : tab === "tasks" ? (
          <DailyView
            inventory={inventory}
            setInventory={setInventory}
            daily={daily}
            setDaily={setDaily}
            routines={routines}
            onReward={(c) => achCtl.addCoins(c)}
            onComplete={completeQuest}
            coins={achCtl.coins}
            tags={tagCtl.tags}
          />
        ) : tab === "routines" ? (
          <RoutinesView routines={routines} setRoutines={setRoutines} presetCtl={presetCtl} />
        ) : tab === "vault" ? (
          <VaultView penaltyCtl={{ penalty, setPenalty, settleNight }} />
        ) : tab === "tools" ? (
          <ToolsView onReward={(c) => achCtl.addCoins(c)} sharedText={sharedText} coins={achCtl.coins} spend={(n) => achCtl.addCoins(-n)} setInventory={setInventory} />
        ) : tab === "quest" ? (
          <QuestView
            tagCtl={tagCtl}
            penaltyLedger={penalty.ledger}
            habits={habits}
            setHabits={setHabits}
            inventory={inventory}
            setInventory={setInventory}
            rewards={rewards}
            setRewards={setRewards}
            coins={achCtl.coins}
            spend={(n) => achCtl.addCoins(-n)}
          />
        ) : (
          <CompanionView
            petCtl={petCtl}
            state={{
              routines, vaultHabits, habits, rewards, totalXP,
              tags: tagCtl.tags, inventory, notes,
              expenses: money.items, expenseCats: money.cats,
              recurring: money.rules, currency: money.currency,
              coins: achCtl.coins,
            }}
            setters={{
              setRoutines, setVaultHabits, setHabits, setRewards,
              setInventory, setNotes, setMoney, tagCtl,
            }}
            showDataMsg={showDataMsg}
            ctx={{
              pet: petCtl.pet,
              level: currentLevel,
              hour: getISTParts().hour,
              phase: themeCtl.phase.id,
              doneToday: habits.filter((h) => habitDoneOn(h, getISTDateString(0))).length,
              totalToday: habits.length,
              streak: habits.reduce((m, h) => Math.max(m, computeStreak(normaliseHistory(h.history).filter((e) => e.t === "done").map((e) => e.d))), 0),
              routineNow: null,
              nextRoutine: null,
            }}
          />
        )}
        </div>

        {recurNote && <div className="recur-note">{recurNote}</div>}

        {paletteOpen && (
          <CommandPalette
            onClose={() => { setPaletteOpen(false); sound.close(); }}
            onRun={(fn) => fn()}
            buildItems={() => {
              const items = [];
              for (const [id, label] of TAB_DEFS) {
                items.push({ key: `tab-${id}`, kind: "tab", label, run: () => changeTab(id) });
              }
              for (const h of habits) {
                items.push({
                  key: `q-${h.id}`, kind: "quest", label: h.label,
                  hint: (habitTags(h, tagCtl.tags)[0] || ""),
                  run: () => { changeTab("quest"); setTimeout(() => scrollToQuest(h.id), 260); },
                });
              }
              for (const t of TOOLS) {
                items.push({ key: `t-${t.id}`, kind: "tool", label: t.name, run: () => changeTab("tools") });
              }
              for (const t of tasks.filter((x) => !x.done).slice(0, 40)) {
                items.push({ key: `task-${t.id}`, kind: "task", label: t.text, run: () => changeTab("tasks") });
              }
              return items;
            }}
          />
        )}

        <div className="tabs" role="tablist" aria-label="Sections">
          {TAB_DEFS.map(([id, label], i) => {
            const dist = Math.abs(i - activeTabIndex);
            // the magnification ladder: the selected tab stands up, its
            // neighbours lean in, the far ends settle back
            // 1, 0.955, 0.91, 0.865 -- a real falloff at every step, not a
            // single hard step with a flat tail
            const mag = 1 - Math.min(dist, 3) * 0.045;
            return (
              <button
                key={id}
                role="tab"
                id={`tab-${id}`}
                aria-selected={tab === id}
                aria-controls="tab-panel"
                aria-label={label}
                title={label}
                style={{ "--mag": mag, "--dist": dist }}
                className={`${id === "pet" ? "tab-pet " : ""}${tab === id ? "active" : ""}`.trim()}
                onClick={() => changeTab(id)}
              >
                {/* the magnification scales this wrapper, not the button:
                    transform shrinks the hit area too, and at 360px the far
                    tabs fell to 43.99px -- under the 44px minimum */}
                <span className="tab-dot" style={{ animationDelay: `${i * 0.21}s` }} />
                <span className="tab-inner">
                  <TabIcon id={id} />
                  <span className="tab-label">{label}</span>
                </span>
              </button>
            );
          })}
          {/* one puck that travels, so switching tabs reads as a move rather
              than as one underline vanishing and another appearing */}
          <span
            className="tab-puck"
            aria-hidden="true"
            style={{
              width: `${100 / TAB_DEFS.length}%`,
              transform: `translateX(${activeTabIndex * 100}%)`,
            }}
          />
          {/* v72: back to the tick. He asked for the gradient leak, then asked
              for the old bar back, so the old bar is back -- but rebuilt
              rather than restored: the tick is a soft light that fades at
              both ends instead of a hard 1px line, and the diodes are a
              single breathing dot under the selected tab. */}
          <span className="tab-sweep" aria-hidden="true" />
          <span
            className="tab-comet"
            aria-hidden="true"
            style={{ transform: `translateX(${activeTabIndex * 100}%)` }}
          />
        </div>
      </div>
    </div>
  );
}

export { TodoApp };
