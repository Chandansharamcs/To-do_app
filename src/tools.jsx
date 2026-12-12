import { ReminderTool } from "./remindersTool.jsx";
import { TodayBrief } from "./briefView.jsx";
import { ImportTool } from "./importTool.jsx";
import { ShopTool } from "./shopTool.jsx";
import { ReviewTool } from "./reviewTool.jsx";
import React, { useState, useMemo, useRef, useEffect } from "react";
import { DAY_ROLLOVER_MINUTES, formatDuration, getISTDateString, last7Days, minutesToLabel, timeToMinutes } from "./core.jsx";
import { linkBridge } from "./links.jsx";
import { petBus } from "./pet.jsx";
import { sound } from "./sound.jsx";
import { AnimatedNumber, CalendarHeatmap } from "./charts.jsx";
import { useISTClock, useRoutineStatus } from "./chrome.jsx";
import { VaultNotesSection } from "./vault.jsx";
import { DEFAULT_TAGS, normaliseHistory } from "./questModel.jsx";
import { dailyTags, useSwipeMark } from "./quest.jsx";
import { DIFFICULTIES } from "./daily.jsx";
import { POMO_PHASES, PomodoroTool, loadPomodoro } from "./pomodoro.jsx";
import { CaptionsTool } from "./captions.jsx";
import { RNGI_BADGE_TOTAL, RngdleTool, STORAGE_KEY_RNGI } from "./rngdle.jsx";
import { ExpensesTool, STORAGE_KEY_EXPENSES, expenseMonthKey, formatMoney } from "./expenses.jsx";
import { SightTool } from "./sight.jsx";



const TOOLS = [
  {
    id: "rngdle",
    glyph: "∞",
    name: "rngdle ∞",
    desc: `roll numbers, collect ${RNGI_BADGE_TOTAL} badges, buy your way faster`,
    Component: RngdleTool,
  },
  {
    id: "expenses",
    glyph: "₹",
    name: "expenses",
    desc: "what you spent, by day and by category",
    Component: ExpensesTool,
  },
  {
    id: "reminders",
    glyph: "⏰",
    name: "reminders",
    desc: "anything, any time, repeating on the days you pick",
    Component: ReminderTool,
  },
  {
    id: "shop",
    glyph: "◉",
    name: "shop",
    desc: "streak freezes, theme sets and button styles",
    Component: ShopTool,
  },
  {
    id: "import",
    glyph: "⇩",
    name: "import",
    desc: "bring tasks over from Todoist, Google Tasks or a list",
    Component: ImportTool,
  },
  {
    id: "review",
    glyph: "▦",
    name: "weekly review",
    desc: "your week at a glance, from the marks you already keep",
    Component: ReviewTool,
  },
  {
    id: "pomodoro",
    glyph: "◴",
    name: "pomodoro",
    desc: "focus timer with breaks · rings in the background",
    Component: PomodoroTool,
  },
  {
    id: "captions",
    glyph: "▤",
    name: "ai captions",
    desc: "word-timed captions burned into a clip · under 60s",
    Component: CaptionsTool,
  },
  {
    id: "sight",
    glyph: "▦",
    name: "sight",
    desc: "paste copy, write it one sight at a time · hindi and punjabi too",
    Component: SightTool,
  },
  {
    id: "memory",
    glyph: "✎",
    name: "memory motivation",
    desc: "leave a message for your future self · dated, with a year of days",
    Component: MemoryTool,
  },
];

// v88: MEMORY MOTIVATION
//
// He asked for a place to leave a message or a quote for his future self, kept
// as a list with the date it was written, plus a calendar that shows which days
// he did and did not write one.
//
// The calendar is a full year of squares, one per day, because that is the view
// that answers the question he actually has: "am I keeping this up?" A month
// grid answers it for thirty days at a time and hides the shape of the year.
//
// The whole feature is one array of { id, at, text } plus one lookup by day.
// No scoring, no streaks to break, nothing that turns a note to yourself into
// another thing to fail at.
// ============================================================

const STORAGE_KEY_MEMORY = "tasksh.memory.v1";

function loadMemory() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_MEMORY) || "null");
    return Array.isArray(raw) ? raw.filter((m) => m && typeof m.text === "string") : [];
  } catch { return []; }
}

function saveMemory(list) {
  try { localStorage.setItem(STORAGE_KEY_MEMORY, JSON.stringify(list)); } catch { /* full */ }
}

/** The IST day a message belongs to, using the same rollover as everything
 *  else, so a note written at 1am counts as the night before. */
function memoryDay(at) {
  // Same rule as getISTDateString: the day turns over at 03:00 IST. Kept as its
  // own function because it takes a timestamp, not an offset -- a note written
  // at 01:00 belongs to the day you were still awake for.
  const d = new Date(Number(at) - DAY_ROLLOVER_MINUTES * 60000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}

/** Every day of the last 365, oldest first, with whether something was
 *  written. One pass, no date parsing per cell. */
function memoryYear(entries, now = Date.now()) {
  const days = new Set(entries.map((e) => memoryDay(e.at)));
  const out = [];
  for (let i = 364; i >= 0; i--) {
    const d = getISTDateString(-i);
    out.push({ d, on: days.has(d), today: i === 0 });
  }
  return out;
}

function MemoryTool() {
  const [entries, setEntries] = useState(() => loadMemory());
  const [draft, setDraft] = useState("");
  const [confirmDel, setConfirmDel] = useState(null);

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    const next = [{ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: Date.now(), text: text.slice(0, 600) }, ...entries];
    setEntries(next);
    saveMemory(next);
    setDraft("");
    sound.success();
  };

  const remove = (id) => {
    const next = entries.filter((e) => e.id !== id);
    setEntries(next);
    saveMemory(next);
    setConfirmDel(null);
    sound.delete();
  };

  const year = useMemo(() => memoryYear(entries), [entries]);
  const written = year.filter((d) => d.on).length;
  const todayWritten = year[year.length - 1] && year[year.length - 1].on;

  return (
    <div className="memory-tool">
      <div className="section-header"><span>FOR FUTURE ME</span></div>

      <div className="memory-compose">
        <textarea
          className="memory-input"
          value={draft}
          maxLength={600}
          rows={3}
          placeholder="a note, a quote, a thing you want to remember you believed today…"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); add(); }
          }}
        />
        <div className="memory-compose-row">
          <span className="memory-count">{draft.length}/600</span>
          <button
            className="memory-save"
            disabled={!draft.trim()}
            onClick={add}
          >{todayWritten ? "add another" : "save for later"}</button>
        </div>
      </div>

      <div className="section-header"><span>THE YEAR</span><em className="memory-year-count">{written} day{written === 1 ? "" : "s"}</em></div>
      <div className="memory-year" role="img" aria-label={`${written} of the last 365 days have a message`}>
        {year.map((d) => (
          <span
            key={d.d}
            className={`memory-cell ${d.on ? "on" : ""} ${d.today ? "today" : ""}`}
            title={`${d.d} — ${d.on ? "a message" : "nothing"}`}
          />
        ))}
      </div>
      <div className="memory-legend">
        <span className="memory-cell" /> nothing
        <span className="memory-cell on" /> a message
      </div>

      <div className="section-header"><span>MESSAGES</span><em className="memory-year-count">{entries.length}</em></div>
      {entries.length === 0 ? (
        <pre className="cap-note">
          nothing yet. the first one is the hardest — write something the you of
          next year will be glad to read.
        </pre>
      ) : (
        <div className="memory-list">
          {entries.map((e) => (
            <div className="memory-card" key={e.id}>
              <div className="memory-meta">
                <span className="memory-date">{memoryDay(e.at)}</span>
                <span className="memory-time">
                  {new Date(e.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true })}
                </span>
                {confirmDel === e.id ? (
                  <button className="memory-del armed" onClick={() => remove(e.id)}>sure?</button>
                ) : (
                  <button className="memory-del" onClick={() => setConfirmDel(e.id)} aria-label="Delete message">×</button>
                )}
              </div>
              <p className="memory-text">{e.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// v88 ends here

/** One true line about each tool, straight from what is on the device.
 *
 *  A grid of four cards that all say what they *could* do is a menu. Each card
 *  now says what it currently holds: how much of the catalogue is collected,
 *  what this month has cost, whether a timer is running. Read-only -- nothing
 *  here writes, and a tool with nothing true to report gets no line at all
 *  rather than a decorative one.
 */
function toolStatuses() {
  const out = {};

  try {
    const save = JSON.parse(localStorage.getItem(STORAGE_KEY_RNGI) || "null");
    if (save) {
      const seen = Object.keys(save.seen || {}).length;
      out.rngdle = `${seen} / ${RNGI_BADGE_TOTAL} badges · ${save.totalRolls || 0} rolls`;
    } else {
      out.rngdle = "not started";
    }
  } catch { /* unreadable save: say nothing rather than something wrong */ }

  try {
    const money = JSON.parse(localStorage.getItem(STORAGE_KEY_EXPENSES) || "null");
    if (money && Array.isArray(money.items)) {
      const month = getISTDateString(0).slice(0, 7);
      const total = money.items
        .filter((e) => expenseMonthKey(e.d) === month)
        .reduce((n, e) => n + (e.amt || 0), 0);
      out.expenses = money.items.length
        ? `${formatMoney(total, money.currency || "₹", { compact: true })} this month`
        : "nothing logged yet";
    }
  } catch { /* ignore */ }

  try {
    const pomo = loadPomodoro();
    const live = pomo.session && pomo.session.running && pomo.session.endsAt;
    if (live) {
      const left = Math.max(0, pomo.session.endsAt - Date.now());
      const mins = Math.ceil(left / 60000);
      out.pomodoro = left > 0
        ? `${(POMO_PHASES[pomo.session.phase] || {}).label || "focus"} · ${mins}m left`
        : "block finished";
    } else {
      out.pomodoro = `${pomo.settings.work}m focus · idle`;
    }
  } catch { /* ignore */ }

  try {
    const mem = loadMemory();
    const days = new Set(mem.map((e) => memoryDay(e.at))).size;
    out.memory = mem.length
      ? `${mem.length} message${mem.length === 1 ? "" : "s"} · ${days} day${days === 1 ? "" : "s"}`
      : "nothing written yet";
  } catch { /* ignore */ }

  return out;
}

function ToolsView({ onReward, sharedText = null, coins = 0, spend = () => {}, setInventory }) {
  const [open, setOpen] = useState(() => {
    // deep link: ?tool=reminders (notification taps) and the command palette
    try { const t = new URLSearchParams(location.search).get("tool"); return t && TOOLS.some((x) => x.id === t) ? t : null; } catch { return null; }
  });
  useEffect(() => {
    const h = (e) => { if (e && e.detail && TOOLS.some((x) => x.id === e.detail)) setOpen(e.detail); };
    window.addEventListener("tasksh-open-tool", h);
    return () => window.removeEventListener("tasksh-open-tool", h);
  }, []);

  // a share-in should land in the tool that consumes text, not on the grid
  useEffect(() => {
    if (sharedText) setOpen("sight");
  }, [sharedText]);
  const tool = TOOLS.find((t) => t.id === open) || null;
  // recomputed whenever the grid is shown, so a tool used a moment ago is
  // reflected the next time you come back to the list
  const statuses = useMemo(() => (open ? {} : toolStatuses()), [open]);

  if (tool) {
    const Body = tool.Component;
    return (
      <div className="task-list vault-scroll">
        <div className="section-header tool-header">
          <button className="tool-back" onClick={() => { setOpen(null); sound.whoosh(); }}>
            ← tools
          </button>
          <span>{tool.name.toUpperCase()}</span>
        </div>
        <Body onReward={onReward} coins={coins} spend={spend} setInventory={setInventory} incoming={tool.id === "sight" ? sharedText : undefined} />
      </div>
    );
  }

  return (
    <div className="task-list vault-scroll">
      <div className="section-header"><span>TOOLS</span></div>
      <div className="tool-grid">
        {TOOLS.map((t) => (
          <button key={t.id} className="tool-card" onClick={() => { setOpen(t.id); sound.click(); }}>
            <span className="tool-glyph">{t.glyph}</span>
            <span className="tool-name">{t.name}</span>
            <span className="tool-desc">{t.desc}</span>
            {statuses[t.id] && <span className="tool-status">{statuses[t.id]}</span>}
          </button>
        ))}
        {/* An honest empty slot beats padding the grid with things that
            don't exist yet. */}
        <div className="tool-card ghost">
          <span className="tool-glyph">+</span>
          <span className="tool-name">more soon</span>
          <span className="tool-desc">converters, text tools, calculators</span>
        </div>
      </div>
    </div>
  );
}

function loadStored(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

// collects every numeric id found in an exported data payload (including
// nested project task ids), so the id seed can be moved past all of them
function collectMaxId(data) {
  let max = 0;
  const consider = (v) => {
    if (typeof v === "number" && Number.isFinite(v) && v > max) max = v;
  };
  (data.tasks || []).forEach((t) => consider(t?.id));
  (data.routines || []).forEach((r) => consider(r?.id));
  (data.vaultHabits || []).forEach((h) => consider(h?.id));
  (data.habits || []).forEach((h) => consider(h?.id));
  (data.goodHabits || []).forEach((h) => consider(h?.id));
  (data.badHabits || []).forEach((h) => consider(h?.id));
  (data.rewards || []).forEach((r) => consider(r?.id));
  (data.projects || []).forEach((p) => {
    consider(p?.id);
    (p?.tasks || []).forEach((t) => consider(t?.id));
  });
  return max;
}

/** One of today's drawn quests, on the Today tab. Swipe right or tap the
 *  box -- the gesture and the button do the same thing on purpose. */
/** Whether a scroll container has nothing below it.
 *
 *  The edge fade only makes sense while there is something to scroll to; at
 *  the end of the list it would dim the last card for no reason. */
function useScrollFade(deps = []) {
  const ref = useRef(null);
  const [state, setState] = useState({ scrollable: false, atEnd: true });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const overflow = el.scrollHeight - el.clientHeight;
      setState({
        scrollable: overflow > 8,
        atEnd: el.scrollTop >= overflow - 8,
      });
    };
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(el);
    return () => {
      el.removeEventListener("scroll", measure);
      if (ro) ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return [ref, state];
}

/** The day, as ticks.
 *
 *  One pip per thing that was actually scheduled today -- every routine that
 *  has not been and gone, plus the three drawn quests. Filled means done.
 *  The landing tab could say what was happening now and what was open, but it
 *  could not answer "how much of today is left", which is the only question
 *  worth asking at 18:30. The pips are discrete rather than a smooth bar
 *  because the count is small and exact: 3 of 9, not 34%.
 */
function TodayDayRack({ items }) {
  const done = items.filter((i) => i.done).length;
  const total = items.length;
  if (!total) return null;
  return (
    <div className="today-rack" aria-label={`${done} of ${total} done today`}>
      <div className="today-rack-top">
        <span className="today-rack-label">TODAY</span>
        <span className={`today-rack-count ${done === total ? "all" : ""}`}>
          {done}/{total} done
          {done === total ? " · clear" : ` · ${total - done} left`}
        </span>
      </div>
      <div className="today-rack-pips">
        {items.map((it, i) => (
          <span
            key={i}
            className={`tr-pip ${it.done ? "on" : ""} ${it.kind}`}
            style={{ animationDelay: `${i * 18}ms` }}
            title={`${it.label}${it.done ? " — done" : ""}`}
          />
        ))}
      </div>
    </div>
  );
}

function TodayQuestRow({ quest, index, onComplete }) {
  const swipe = useSwipeMark({
    onRight: () => { if (!quest.done) onComplete(); },
    enabled: !quest.done,
  });
  return (
    <div className="swipe-rail">
      <div className={`swipe-hint right ${swipe.dx > 0 ? "show" : ""} ${swipe.armed === "right" ? "armed" : ""}`}>
        <span>✓ done</span>
      </div>
      <div
        className={`today-task-row quest ${quest.done ? "is-done" : ""}`}
        style={{
          animationDelay: `${index * 35}ms`,
          transform: swipe.dx ? `translateX(${swipe.dx}px)` : undefined,
          transition: swipe.dragging ? "none" : "transform 200ms cubic-bezier(.65,0,.35,1)",
        }}
        {...swipe.handlers}
      >
        <button
          className={`today-task-check ${quest.done ? "on" : ""}`}
          style={{ "--dc": quest.diff.color }}
          onClick={() => !quest.done && onComplete()}
          aria-label={quest.done ? "Completed" : "Complete quest"}
        />
        <span className={`today-task-text ${quest.done ? "done" : ""}`}>
          {quest.text}
          {/* v53: where the points land, inline. Two tags is the cap, so this
              never pushes the coin figure off a 360px row. */}
          {(quest.tagMeta || []).map((m) => (
            <span key={m.key} className="today-quest-chip" style={{ "--tc": m.color }}>{m.label}</span>
          ))}
        </span>
        <span className="today-quest-tag" style={{ color: quest.diff.color }}>
          {quest.done ? "✓" : `+${quest.diff.coins}◉`}
        </span>
      </div>
    </div>
  );
}

// combined "today" dashboard: next/current routine, top open tasks, and
// any rewards currently affordable -- so none of that requires switching
// tabs to check
function TodayView({ routines, setRoutines, tasks, setTasks, vaultHabits, habits, rewards, setRewards, totalXP, setTab, coins = 0,
                     daily, inventory, onQuestComplete, spend, tags = DEFAULT_TAGS,
                     notes = [], setNotes, setInventory }) {
  const spendableXP = coins;   // v41: rewards cost coins, XP is progression only
  const ist = useISTClock();
  const nowMinutes = ist.hour * 60 + ist.minute;
  const { sorted, currentId, nextId } = useRoutineStatus(routines, nowMinutes);
  const current = sorted.find((r) => r.id === currentId);
  const next = sorted.find((r) => r.id === nextId);
  const todayStr = getISTDateString(0);

  const toggleRoutineToday = (id) => {
    const willBeDone = !(routines.find((r) => r.id === id)?.history || []).includes(todayStr);
    setRoutines((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const has = (r.history || []).includes(todayStr);
        const history = has ? r.history.filter((d) => d !== todayStr) : [...(r.history || []), todayStr];
        return { ...r, history: history.slice(-60) };
      })
    );
    linkBridge.propagate("routine", id, willBeDone);
    if (willBeDone) { sound.check(); petBus.emit("routineDone"); } else { sound.untick(); }
  };

  /** v45 (#5): today's drawn quests belong here.
   *
   *  The Tasks tab became the quest board in v35 and Today's "open tasks"
   *  kept listing the old free-form task list, which nothing writes to any
   *  more -- so the one thing you are actually meant to do today was the one
   *  thing the Today tab did not show. Quests come first, hardest first;
   *  whatever is left of the legacy list follows so nothing is orphaned.
   */
  const openQuests = useMemo(() => {
    const picks = (daily && daily.picks) || {};
    const done = (daily && daily.done) || [];
    return DIFFICULTIES
      .map((d) => {
        const id = picks[d.key];
        const item = id ? (inventory || []).find((t) => t.id === id) : null;
        if (!item) return null;
        const tagMeta = dailyTags(item, tags).map((k) => tags.find((t) => t.key === k)).filter(Boolean);
        return { ...item, diff: d, done: done.includes(item.id), tagMeta };
      })
      .filter(Boolean);
  }, [daily, inventory, tags]);

  const openTasks = useMemo(() => {
    const order = { high: 0, mid: 1, low: 2 };
    return [...tasks].filter((t) => !t.done).sort((a, b) => order[a.priority] - order[b.priority]);
  }, [tasks]);

  const questsLeft = openQuests.filter((q) => !q.done).length;

  const toggleTask = (id) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
    sound.success();
  };

  const affordable = useMemo(() => rewards.filter((r) => spendableXP >= r.cost), [rewards, spendableXP]);

  /** v51: this used to hand the reward over without charging for it.
   *
   *  QuestView's copy checked the balance and called spend(); this one did
   *  neither, so every reward claimed from the Today tab was free — and the
   *  same reward cost 100 coins one tab over. Two implementations of one
   *  rule, and only one of them knew the rule. There is one now, passed in
   *  from the root alongside the balance it spends. */
  const claimReward = (id) => {
    const reward = rewards.find((r) => r.id === id);
    if (!reward || coins < reward.cost) { sound.error(); return; }
    if (spend) spend(reward.cost);
    setRewards((prev) =>
      prev.map((r) => (r.id === id ? { ...r, claimed: [...(r.claimed || []), todayStr] } : r))
    );
    sound.success();
    petBus.emit("rewardClaimed");
  };

  // aggregate every completion across routines + vault habits + good habits
  // into a per-day count, for a GitHub-style activity heatmap
  const activityCounts = useMemo(() => {
    const counts = {};
    const add = (history) => {
      (history || []).forEach((d) => {
        counts[d] = (counts[d] || 0) + 1;
      });
    };
    routines.forEach((r) => add(r.history));
    vaultHabits.forEach((h) => add(h.history));
    habits.forEach((h) => add(normaliseHistory(h.history).filter((e) => e.t === "done").map((e) => e.d)));
    return counts;
  }, [routines, vaultHabits, habits]);

  /** What "today" is actually made of: every routine scheduled today, plus
   *  the three drawn quests.
   *
   *  The denominator is deliberately the whole day, not "what is left from
   *  here on". The first version counted only routines not yet finished, so
   *  marking a routine that had already gone by made the total grow -- one
   *  tap read as 1/8 turning into 2/9. A counter whose total moves is not a
   *  counter. Every routine today, every quest today, done or not. */
  const dayItems = useMemo(() => {
    const done = (h) => (h || []).includes(todayStr);
    const routineItems = sorted.map((r) => ({ kind: "routine", label: r.label, done: done(r.history) }));
    const questItems = openQuests.map((q) => ({ kind: "quest", label: q.text, done: q.done }));
    return [...routineItems, ...questItems];
  }, [sorted, todayStr, openQuests]);

  const [fadeRef, fade] = useScrollFade([dayItems.length, openTasks.length, affordable.length]);

  const spotlight = current || next;
  const spotlightIsNow = !!current;
  const nextDoneToday = spotlight ? (spotlight.history || []).includes(todayStr) : false;

  return (
    <div
      ref={fadeRef}
      className={`task-list today-view ${fade.scrollable ? "scrollable" : ""} ${fade.atEnd ? "at-end" : ""}`}
    >
      <TodayDayRack items={dayItems} />
      {setInventory && <TodayBrief inventory={inventory || []} setInventory={setInventory} routines={routines} coins={coins} setTab={setTab} />}
      <div className="filters today-section-header">
        <span>{spotlightIsNow ? "HAPPENING NOW" : "NEXT UP"}</span>
      </div>
      {spotlight ? (
        <div className="today-card">
          <div className="today-card-row">
            <span className="today-card-time">{minutesToLabel(timeToMinutes(spotlight.time))}</span>
            <span className="today-card-label">{spotlight.label}</span>
          </div>
          <div className="today-card-sub">
            {spotlightIsNow
              ? `in progress · ${formatDuration(spotlight.duration)}`
              : `in ${Math.max(0, timeToMinutes(spotlight.time) - nowMinutes)}m · ${formatDuration(spotlight.duration)}`}
          </div>
          {/* the same seven dots the routine's own card carries, so the
              landing tab can show whether this one is actually holding */}
          <div className="routine-week" aria-label={`${last7Days(spotlight.history).filter((w) => w.on).length} of the last 7 days`}>
            {last7Days(spotlight.history).map((w) => (
              <span key={w.d} className={`rw-dot ${w.on ? "on" : ""} ${w.today ? "today" : ""}`} title={w.d} />
            ))}
            <span className={`rw-count ${last7Days(spotlight.history).some((w) => w.on) ? "has" : ""}`}>
              {last7Days(spotlight.history).filter((w) => w.on).length}/7
            </span>
          </div>
          <button
            className={`today-mark-btn ${nextDoneToday ? "done" : ""}`}
            onClick={() => toggleRoutineToday(spotlight.id)}
          >
            {nextDoneToday ? "✓ completed today" : "mark complete"}
          </button>
        </div>
      ) : (
        <div className="empty-state">
          <div className="glyph">{"{ }"}</div>
          <div className="msg">no routines set up yet</div>
        </div>
      )}

      <div className="filters today-section-header">
        <span>ACTIVITY</span>
      </div>
      <CalendarHeatmap counts={activityCounts} weeksBack={12} />

      <div className="filters today-section-header">
        <span>OPEN TASKS</span>
        <span className="today-header-right">
          {questsLeft > 0 && (
            <span className="today-header-left-count">
              {questsLeft} quest{questsLeft === 1 ? "" : "s"} left
            </span>
          )}
          {(openQuests.length > 0 || openTasks.length > 0) && (
            <button className="today-view-all" onClick={() => setTab("tasks")}>
              view all in tasks →
            </button>
          )}
        </span>
      </div>
      {openQuests.length === 0 && openTasks.length === 0 ? (
        <div className="empty-state">
          <div className="glyph">{"{ }"}</div>
          <div className="msg">nothing pending — nice</div>
        </div>
      ) : (
        <div className="today-list">
          {openQuests.map((q, i) => (
            <TodayQuestRow
              key={`q${q.id}`}
              quest={q}
              index={i}
              onComplete={() => onQuestComplete && onQuestComplete(q.id, q.diff.coins)}
            />
          ))}
          {openTasks.slice(0, 5).map((t, i) => (
            <div key={t.id} className="today-task-row" style={{ animationDelay: `${(openQuests.length + i) * 35}ms` }}>
              <button
                className="today-task-check"
                onClick={() => toggleTask(t.id)}
                aria-label="Complete task"
              />
              <span className="today-task-text">{t.text}</span>
              <span className={`today-prio-dot ${t.priority}`} />
            </div>
          ))}
          {openTasks.length > 5 && (
            <button className="today-more" onClick={() => setTab("tasks")}>
              +{openTasks.length - 5} more
            </button>
          )}
          {openQuests.length > 0 && (
            <div className="today-quest-note">
              {questsLeft === 0
                ? "every quest done today"
                : `${questsLeft} quest${questsLeft === 1 ? "" : "s"} left · swipe right to complete`}
            </div>
          )}
        </div>
      )}

      <div className="filters today-section-header">
        <span>REWARDS YOU CAN AFFORD</span>
        <span className="today-xp-total"><AnimatedNumber value={coins} /> ◉</span>
      </div>
      {affordable.length === 0 ? (
        <div className="empty-state">
          <div className="glyph">{"{ }"}</div>
          <div className="msg">keep earning coins — nothing unlocked yet</div>
        </div>
      ) : (
        <div className="today-list">
          {affordable.map((r, i) => (
            <div key={r.id} className="today-task-row" style={{ animationDelay: `${i * 35}ms` }}>
              <span className="today-task-text">{r.label}</span>
              <span className="today-reward-cost">{r.cost} ◉</span>
              <button className="today-claim-btn" onClick={() => claimReward(r.id)}>
                claim
              </button>
            </div>
          ))}
        </div>
      )}

      {/* v64: the notes lived in a component nobody rendered -- v44 moved
          them out of the vault and never put them anywhere. They are here
          now, under the reward shelf, where a scratchpad belongs. */}
      <VaultNotesSection notes={notes} setNotes={setNotes} />
    </div>
  );
}

export { TOOLS, TodayView, ToolsView, collectMaxId, loadStored };
