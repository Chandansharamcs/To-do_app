import { addDays } from "./lib/ist.mjs";
import { remindAbout } from "./remindersState.jsx";
import { parseQuickAdd } from "./lib/nlparse.mjs";
import React, { useState, useMemo, useRef, useEffect } from "react";
import { DIFF_VALUE, PRIORITIES, getISTDateString, makeId } from "./core.jsx";
import { LINK_KINDS, addLink, describeRef, linkedTo, refOf, removeLink } from "./links.jsx";
import { ACHIEVEMENTS, achievementById } from "./achievements.jsx";
import { undoBus } from "./pet.jsx";
import { THEMES } from "./themes.jsx";
import { sound } from "./sound.jsx";
import { AnimatedNumber } from "./charts.jsx";
import { useFlash } from "./chrome.jsx";
import { APP_VERSION_CODE, BUNDLE_VERSION, DEFAULT_TAGS, MAX_TAGS, RELEASES_URL, TAG_PALETTE, VERSION_URL, updateChoice } from "./questModel.jsx";
import { computeDailyTotalXP, dailyDoneCount, dailyItemXP, dailyLastDone, dailyTags, daysAgoLabel, habitDoneOn, habitSlipOn, nativeShell, titleForLevel } from "./quest.jsx";


// ============================================================
// DAILY QUESTS (v36)
//
// The Tasks tab used to be an open-ended to-do list, which grew without bound
// and stopped being looked at. It is now an INVENTORY of things you might do,
// plus exactly three drawn for today -- one per difficulty.
//
// Difficulty sets the payout, and the payout is COINS, not XP. Levelling stays
// driven by habits; a daily draw is luck, and luck should not decide your
// level. Coins spend in the reward centre, which is where luck belongs.
// ============================================================

const STORAGE_KEY_INVENTORY = "tasksh.inventory.v1";
const STORAGE_KEY_DAILY = "tasksh.daily.v1";

// One number per difficulty, read from DIFF_VALUE so the coins you are paid
// and the points your tag is credited can never drift apart. They are the
// same figure on purpose: "100 push ups" is hard, so it pays 100 ◉ and 100
// into Body.
const DIFFICULTIES = [
  { key: "easy", label: "easy", coins: DIFF_VALUE.easy, color: "#7EE787" },
  { key: "mid",  label: "mid",  coins: DIFF_VALUE.mid,  color: "#F5A623" },
  { key: "hard", label: "hard", coins: DIFF_VALUE.hard, color: "#F0576B" },
];

const diffMeta = (k) => DIFFICULTIES.find((d) => d.key === k) || DIFFICULTIES[0];

/** Best-effort tag for a daily task, from its words.
 *
 *  Used in two places and trusted in neither: once when upgrading an old
 *  inventory (a radar that goes blank after an update reads as "the update
 *  ate my progress"), and behind a `suggest` button in the editor. Every
 *  result is editable, and anything it cannot place it leaves alone rather
 *  than guessing -- a wrong tag is worse than no tag, because a wrong one
 *  looks decided.
 *
 *  Ordered, longest-signal-first, and capped at two so the full-credit rule
 *  cannot be gamed into "everything counts everywhere" by a keyword pile-up.
 */
const DAILY_TAG_HINTS = [
  ["body",       /push\s?up|pushup|press\s?up|squat|punch|kick|\blaps?\b|\brun\b|running|jog|sprint|\bhangs?\b|pull\s?up|plank|workout|work out|\bgym\b|karate|spar|crunch|burpee|\babs\b|dumbbell|lift/i],
  ["health",     /water|hydrat|sleep|slept|bed\s?time|eat\b|meal|diet|fruit|veg|junk|walk|stretch|meditat|breath|yoga|bath|shower|brush|floss|nap\b|sun\b|sunlight/i],
  ["work",       /stud(y|ied)|revis|chapter|read|homework|assignment|exam|test\b|notes?\b|project|code|build|ship|write|essay|upload|learn|practice|practise|skill/i],
  ["self",       /draw|sketch|paint|art\b|music|guitar|sing|journal|gratitude|pray|temple|plant|garden|happy|rest\b|hobby|create|creative|new thing|something new/i],
  ["discipline", /\bno\b|\bnot\b|skip|avoid|quit|limit|less than|under \d|screen|scroll|phone|lock in|wake|early|clean|tidy|save|budget|streak|follow (the|something)/i],
];

// v92: due date chip for tasks added with natural language ("call mum friday")
function DueChip({ due, time, done }) {
  const today = getISTDateString(0);
  const cls = done ? "" : due < today ? "late" : due === today ? "today" : "";
  const label = due === today ? "today" : due === addDaysStr(today, 1) ? "tomorrow" : due.slice(5);
  return <span className={`task-due ${cls}`} title={due}>{label}{time ? " " + time : ""}</span>;
}
const addDaysStr = (d, n) => addDays(d, n);

function guessDailyTags(text, tags) {
  const known = new Set((tags || []).map((t) => t.key));
  const s = String(text || "");
  const out = [];
  for (const [key, re] of DAILY_TAG_HINTS) {
    if (out.length >= 2) break;
    if (known.has(key) && re.test(s)) out.push(key);
  }
  return out;
}

/** v52 -> v53: every inventory item gains `tags` and `history`.
 *
 *  `history` starts empty on purpose. The app never recorded which daily
 *  tasks were completed on which day -- only today's board did, and only for
 *  today -- so there is no past to backfill from. Inventing one would put
 *  points on the chart that were never earned. */
function migrateInventory(inv, tags) {
  if (!Array.isArray(inv)) return inv;
  return inv.map((t) => {
    if (!t || typeof t !== "object") return t;
    const has = Array.isArray(t.tags);
    return {
      ...t,
      tags: has ? t.tags : guessDailyTags(t.text, tags),
      history: Array.isArray(t.history) ? t.history : [],
    };
  });
}

/**
 * Which day the quest board belongs to.
 *
 * v63: this used to roll the board at the first routine's start time (05:30
 * for him), which meant the "day" began whenever the routine list said so.
 * There is now one rollover -- 03:00 IST -- living in getISTDateString, so
 * this is just "what day is it". The arguments stay for the call site.
 */
function questDayString(routines, nowMinutes) {
  return getISTDateString(0);
}

/**
 * Where a quest sits once it has been answered.
 *
 * 0 pending, 1 done, 2 slipped. Done above slipped, and pending on top: the
 * list you work through first, then proof of what you did, then the one state
 * that wants attention. Alphabetical inside each band, so an untouched list
 * is stable and predictable rather than whatever order rows were created in.
 */
function questSortRank(habit, dayStr) {
  if (habitSlipOn(habit, dayStr)) return 2;
  if (habitDoneOn(habit, dayStr)) return 1;
  return 0;
}

/** Sorted COPY. The stored order is never rewritten -- sorting is a view. */
function sortQuests(list, dayStr) {
  return [...(list || [])].sort((a, b) => {
    const ra = questSortRank(a, dayStr);
    const rb = questSortRank(b, dayStr);
    if (ra !== rb) return ra - rb;
    const byName = String(a.label || "").localeCompare(String(b.label || ""), "en", { sensitivity: "base" });
    return byName !== 0 ? byName : (a.id - b.id);
  });
}

/** A random element, clamped.
 *
 *  v69: the picks here used `list[Math.floor(Math.random() * list.length)]`
 *  and trusted the ceiling. Any drift -- a mocked RNG, a future source of
 *  randomness, a bad length -- yields `undefined`, and the next property
 *  access throws during render, which is a blank screen.
 */
function pickRandom(list) {
  if (!Array.isArray(list) || list.length === 0) return undefined;
  const i = Math.floor(Math.random() * list.length);
  return list[Math.min(list.length - 1, Math.max(0, i))];
}

/** One random task per difficulty. Tiers with an empty pool simply draw nothing. */
function drawDaily(inventory, day) {
  const picks = {};
  for (const d of DIFFICULTIES) {
    const pool = (inventory || []).filter((t) => t.diff === d.key);
    picks[d.key] = pool.length ? pickRandom(pool).id : null;
  }
  return { day, picks, done: [] };
}

/** v35 tasks -> inventory. Priority maps onto difficulty; nothing is thrown away. */
function migrateTasksToInventory(tasks) {
  const byPrio = { high: "hard", mid: "mid", low: "easy" };
  return (Array.isArray(tasks) ? tasks : []).map((t) => ({
    id: t.id,
    text: t.text,
    diff: byPrio[t.priority] || "mid",
    tags: [],
    history: [],
  }));
}

const seedInventory = [
  { id: 9001, text: "100 pushups",      diff: "hard", tags: ["body"],   history: [] },
  { id: 9002, text: "Read 20 pages",    diff: "mid",  tags: ["work"],   history: [] },
  { id: 9003, text: "Water the plants", diff: "easy", tags: ["self"],   history: [] },
];

const seedTasks = [
  { id: 1, text: "ship rice theme v2 captions", done: false, priority: "high", createdAt: Date.now() - 8000000 },
  { id: 2, text: "review conky widget layout", done: false, priority: "mid", createdAt: Date.now() - 5000000 },
  { id: 3, text: "reply to anilist thread", done: true, priority: "low", createdAt: Date.now() - 3000000 },
];

function useNow(intervalMs = 1000 * 30) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function timeAgo(ts, now) {
  const s = Math.floor((now - ts) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

function Checkbox({ checked, onChange, color }) {
  return (
    <button
      onClick={onChange}
      aria-checked={checked}
      role="checkbox"
      className="checkbox-btn"
      style={{
        "--c": color,
      }}
    >
      <svg viewBox="0 0 24 24" width="14" height="14">
        <polyline
          points="4,13 9,18 20,6"
          fill="none"
          stroke="#0B0D10"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            strokeDasharray: 24,
            strokeDashoffset: checked ? 0 : 24,
            transition: "stroke-dashoffset 260ms cubic-bezier(.65,0,.35,1)",
          }}
        />
      </svg>
    </button>
  );
}

/** The tag row shared by the composer and the inline editor. Chips, not a
 *  dropdown: tapping two of them is the whole interaction, and a <select>
 *  cannot express "two at once" without a modal. */
function DailyTagPicker({ tags, picked, onToggle, onSuggest }) {
  return (
    <div className="duration-chips inv-tag-chips">
      {tags.map((t) => {
        const on = picked.includes(t.key);
        return (
          <button
            key={t.key}
            className={on ? "active" : ""}
            style={{ "--ac": t.color }}
            onClick={() => onToggle(t.key)}
            aria-pressed={on}
          >
            {on ? "✓ " : ""}{t.label}
          </button>
        );
      })}
      {onSuggest && (
        <button className="inv-suggest" onClick={onSuggest} title="guess from the words">
          suggest
        </button>
      )}
    </div>
  );
}

function DailyView({ inventory, setInventory, daily, setDaily, routines, onReward, onComplete,
                     coins = 0, tags = DEFAULT_TAGS }) {
  const [text, setText] = useState("");
  const [diff, setDiff] = useState("mid");
  const [pick, setPick] = useState([]);
  const [flash, triggerFlash] = useFlash();
  const [armed, setArmed] = useState(null);
  const [editId, setEditId] = useState(null);
  const [editText, setEditText] = useState("");
  const [editDiff, setEditDiff] = useState("mid");
  const [editTags, setEditTags] = useState([]);
  const armTimer = useRef(null);
  const tagMeta = (k) => tags.find((t) => t.key === k) || null;
  /** Two tags is the cap, same as a quest. Past that the full-credit rule
   *  stops meaning anything -- tag a task with all five and it inflates
   *  every axis at once. */
  const toggleIn = (list, key) =>
    list.includes(key) ? list.filter((k) => k !== key) : list.length >= 2 ? list : [...list, key];
  useEffect(() => () => { if (armTimer.current) clearTimeout(armTimer.current); }, []);

  /** What today's board still owes, in the currency it actually pays.
   *  Three cards are drawn; without this the tab could not say whether any of
   *  them were left without reading all three. */
  const board = useMemo(() => {
    const picks = (daily && daily.picks) || {};
    const doneToday = (daily && daily.done) || [];
    const cards = DIFFICULTIES.map((d) => {
      const id = picks[d.key];
      const item = id ? (inventory || []).find((t) => t.id === id) : null;
      return item ? { item, diff: d, done: doneToday.includes(item.id) } : null;
    }).filter(Boolean);
    const claimed = cards.filter((c) => c.done).length;
    const left = cards.filter((c) => !c.done).reduce((n, c) => n + c.diff.coins, 0);
    return { cards, claimed, total: cards.length, left };
  }, [daily, inventory]);
  const boardClaimed = board.claimed;
  const boardTotal = board.total;
  const boardLeft = board.left;

  /** An item leaving a difficulty it was drawn under leaves a hole in today's
   *  board. Fill it from the rest of that difficulty rather than letting the
   *  slot vanish, which reads as "the app ate my quest". */
  const repairSlot = (itemId, slotKey) => {
    setDaily((d) => {
      const picks = { ...(d.picks || {}) };
      if (picks[slotKey] !== itemId) return d;
      const done = d.done || [];
      const taken = Object.values(picks);
      const pool = inventory.filter(
        (t) => t.id !== itemId && t.diff === slotKey && !taken.includes(t.id) && !done.includes(t.id)
      );
      if (pool.length) picks[slotKey] = pickRandom(pool).id;
      else delete picks[slotKey];
      return { ...d, picks };
    });
  };

  const slotOf = (itemId) =>
    Object.keys(daily.picks || {}).find((k) => daily.picks[k] === itemId) || null;

  const beginEdit = (t) => {
    setArmed(null);
    setEditId(t.id);
    setEditText(t.text);
    setEditDiff(t.diff);
    setEditTags(dailyTags(t, tags));
    sound.click();
  };

  const cancelEdit = () => { setEditId(null); sound.whoosh(); };

  const saveEdit = (t) => {
    const next = editText.trim();
    if (!next) { triggerFlash(); sound.error(); return; }
    // A drawn item that changes difficulty would otherwise keep sitting in
    // its old slot, paying the old slot's coins for the new difficulty.
    if (editDiff !== t.diff) {
      const slot = slotOf(t.id);
      if (slot) repairSlot(t.id, slot);
    }
    setInventory((prev) => prev.map((x) => (
      x.id === t.id ? { ...x, text: next, diff: editDiff, tags: editTags } : x
    )));
    setEditId(null);
    sound.success();
  };

  const add = () => {
    const raw = text.trim();
    if (!raw) { triggerFlash(); sound.error(); return; }
    // natural-language quick add: "call mum tomorrow 6pm" (src/lib/nlparse.mjs)
    const q = parseQuickAdd(raw, Date.now());
    const t = q.text || raw;
    // An untagged task still pays coins and still counts toward the level, so
    // nothing is lost by shipping one -- but the guess costs nothing either,
    // and an item that never reaches the chart is the whole bug v53 fixes.
    const chosen = pick.length ? pick : guessDailyTags(t, tags);
    setInventory((prev) => [...prev, { id: makeId(), text: t, diff, tags: chosen, history: [], ...(q.due ? { due: q.due } : {}), ...(q.time ? { dueTime: q.time } : {}) }]);
    setText("");
    setPick([]);
    sound.click();
  };

  const del = (id) => {
    if (armed !== id) {
      setArmed(id); sound.click();
      if (armTimer.current) clearTimeout(armTimer.current);
      armTimer.current = setTimeout(() => { setArmed(null); armTimer.current = null; }, 4000);
      return;
    }
    const slot = slotOf(id);
    if (slot) repairSlot(id, slot);
    setInventory((prev) => prev.filter((t) => t.id !== id));
    setArmed(null);
    sound.delete();
  };

  // v45: one implementation, shared with the Today tab's quest rows.
  const complete = (id, coins) => onComplete(id, coins);

  // v44: one reroll a day. It was unlimited, which made the draw meaningless
  // -- you could spin until you liked the board.
  const rerollKey = daily.day || "none";
  const rerollUsed = (daily.rerolledOn || null) === rerollKey;

  const reroll = () => {
    if (rerollUsed) { sound.error(); return; }
    setDaily({ ...drawDaily(inventory, daily.day), rerolledOn: rerollKey });
    sound.click();
  };

  const byId = (id) => inventory.find((t) => t.id === id) || null;
  const doneCount = DIFFICULTIES.filter((d) => {
    const id = daily.picks?.[d.key];
    return id && (daily.done || []).includes(id);
  }).length;
  const drawn = DIFFICULTIES.filter((d) => byId(daily.picks?.[d.key])).length;

  return (
    <div className="task-list vault-scroll">
      {/* v51: this is the screen coins are EARNED on and it showed no
          balance at all -- so completing a quest moved a number that was
          only visible one tab away, which reads as "it did nothing". */}
      <div className="section-header habits-header">
        <span>TODAY&apos;S QUESTS</span>
        <span className="keypool-hint">
          {doneCount}/{drawn} done · <span className="coin-total"><AnimatedNumber value={coins} /> ◉</span>
        </span>
      </div>

      {drawn === 0 ? (
        <div className="empty-state">
          <div className="glyph">{"{ }"}</div>
          <div className="msg">nothing in the inventory yet — add some below</div>
        </div>
      ) : (
        <div className="daily-grid">
          {DIFFICULTIES.map((d) => {
            const task = byId(daily.picks?.[d.key]);
            if (!task) return null;
            const done = (daily.done || []).includes(task.id);
            return (
              <button
                key={d.key}
                className={`daily-card ${done ? "done" : ""}`}
                style={{ "--dc": d.color }}
                onClick={() => complete(task.id, d.coins)}
                disabled={done}
              >
                <span className="daily-diff">{d.label}</span>
                <span className="daily-text">{task.text}</span>
                <span className="daily-coins">{done ? "✓ claimed" : `+${d.coins} ◉`}</span>
                {/* v53: what this pays into. Shown on the card you tap, not
                    one tab away, because the point of tagging a daily task
                    is seeing where the work lands. */}
                <span className="daily-tags">
                  {dailyTags(task, tags).length === 0 ? (
                    <span className="daily-tag none">untagged</span>
                  ) : dailyTags(task, tags).map((k) => {
                    const m = tagMeta(k);
                    return (
                      <span key={k} className="daily-tag" style={{ "--tc": m.color }}>
                        {done ? "✓" : "+"}{d.coins} {m.label}
                      </span>
                    );
                  })}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {(boardClaimed > 0 || boardTotal > 0) && (
        <div className="daily-standing">
          <span className="ds-count">{boardClaimed} of {boardTotal} claimed today</span>
          <span className="ds-left">
            {boardLeft > 0 ? `${boardLeft} ◉ still on the board` : "board clear"}
          </span>
        </div>
      )}

      <div className="daily-note">
        new draw when your first routine starts
        {routines?.length ? ` (${[...routines].map((r) => r.time).sort()[0]})` : ""}
        <button className="note-btn" onClick={reroll} disabled={rerollUsed}>
          {rerollUsed ? "rerolled today" : "reroll"}
        </button>
      </div>

      <div className="section-header habits-header">
        <span>INVENTORY</span>
        <span className="keypool-hint">
          {inventory.length} item{inventory.length === 1 ? "" : "s"} · {computeDailyTotalXP(inventory)} pts earned
        </span>
      </div>

      <div className={`composer ${flash ? "shake" : ""}`}>
        <input
          type="text"
          placeholder="something you might do..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <button className="add-btn" onClick={add} aria-label="Add to inventory">
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="duration-chips">
        {DIFFICULTIES.map((d) => (
          <button key={d.key} className={diff === d.key ? "active" : ""}
                  style={{ "--ac": d.color }} onClick={() => setDiff(d.key)}>
            {d.label} · {d.coins}◉
          </button>
        ))}
      </div>
      <DailyTagPicker
        tags={tags}
        picked={pick}
        onToggle={(k) => { setPick((p) => toggleIn(p, k)); sound.click(); }}
        onSuggest={text.trim() ? () => { setPick(guessDailyTags(text, tags)); sound.click(); } : null}
      />
      <div className="inv-tag-note">
        {pick.length === 0
          ? `no tag — coins and level only · ${diffMeta(diff).coins} pts go nowhere on the radar`
          : `+${diffMeta(diff).coins} ◉ and +${diffMeta(diff).coins} to ${pick.map((k) => (tagMeta(k) || {}).label).join(" and ")}`}
      </div>

      <div className="quest-habit-list">
        {inventory.length === 0 ? (
          <div className="empty-state">
            <div className="glyph">{"{ }"}</div>
            <div className="msg">inventory is empty</div>
          </div>
        ) : (
          inventory.map((t) => {
            const d = diffMeta(t.diff);
            const isToday = Object.values(daily.picks || {}).includes(t.id);
            const mine = dailyTags(t, tags);
            const times = dailyDoneCount(t);
            const last = dailyLastDone(t);
            return (
              <div className={`quest-habit-card good ${isToday ? "drawn" : ""}`} key={t.id}>
                {editId === t.id ? (
                  <div className="inv-edit">
                    <input
                      className="inv-edit-input"
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") saveEdit(t); if (e.key === "Escape") cancelEdit(); }}
                      aria-label="Edit inventory item"
                      autoFocus
                    />
                    <div className="duration-chips inv-edit-chips">
                      {DIFFICULTIES.map((x) => (
                        <button
                          key={x.key}
                          className={editDiff === x.key ? "active" : ""}
                          style={{ "--ac": x.color }}
                          onClick={() => { setEditDiff(x.key); sound.click(); }}
                        >
                          {x.label} · {x.coins}◉
                        </button>
                      ))}
                    </div>
                    <DailyTagPicker
                      tags={tags}
                      picked={editTags}
                      onToggle={(k) => { setEditTags((p) => toggleIn(p, k)); sound.click(); }}
                      onSuggest={() => { setEditTags(guessDailyTags(editText, tags)); sound.click(); }}
                    />
                    <div className="inv-edit-actions">
                      <button className="note-btn save" onClick={() => saveEdit(t)}>save</button>
                      <button className="note-btn" onClick={cancelEdit}>cancel</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <span className="area-dot" style={{ background: d.color }} />
                    {/* the whole row is the edit affordance: a pencil icon at
                        this size is a 12px tap target next to a delete ✕ */}
                    <button className="quest-habit-main inv-tap" onClick={() => beginEdit(t)}>
                      <span className="quest-habit-label">
                        {t.text}{t.due && <DueChip due={t.due} time={t.dueTime} done={false} />}{t.due && <button type="button" className="inv-remind" title="remind me at the due time" aria-label={`remind me about ${t.text}`} onClick={(e) => { e.stopPropagation(); e.preventDefault(); if (remindAbout(t.text, t.due, t.dueTime)) sound.success(); else sound.error(); }}>⏰</button>}
                        {mine.map((k) => {
                          const m = tagMeta(k);
                          return <span key={k} className="inv-tag-dot" style={{ background: m.color }} title={m.label} />;
                        })}
                      </span>
                      <span className="quest-habit-meta">
                        {d.label} · +{d.coins} ◉
                        {mine.length ? ` → ${mine.map((k) => (tagMeta(k) || {}).label).join(" + ")}` : " · untagged"}
                        {times ? ` · ${times}× = ${dailyItemXP(t)} pts` : ""}
                        {last ? ` · ${daysAgoLabel(last.days)}` : " · never done"}
                        {isToday ? " · drawn" : ""}
                      </span>
                    </button>
                    {armed === t.id ? (
                      <button className="del-btn armed" onClick={() => del(t.id)}>sure?</button>
                    ) : (
                      <button className="del-btn" onClick={() => del(t.id)} aria-label="Remove from inventory">
                        <svg viewBox="0 0 24 24" width="13" height="13">
                          <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function TaskRow({ task, now, onToggle, onDelete, index }) {
  const [leaving, setLeaving] = useState(false);
  const exitTimer = useRef(null);
  const prio = PRIORITIES.find((p) => p.key === task.priority) || PRIORITIES[0];

  // Deletion is deferred so the row can animate out. If the list re-renders
  // this row away first (import, undo, filter change), the pending timer would
  // otherwise fire onDelete for an id that no longer exists.
  useEffect(() => () => { if (exitTimer.current) clearTimeout(exitTimer.current); }, []);

  const handleDelete = () => {
    if (exitTimer.current) return;   // ignore double-taps mid-animation
    setLeaving(true);
    exitTimer.current = setTimeout(() => onDelete(task.id), 220);
  };

  return (
    <div
      className={`task-row ${leaving ? "leaving" : ""}`}
      style={{ animationDelay: `${index * 35}ms` }}
    >
      <Checkbox checked={task.done} onChange={() => onToggle(task.id)} color={prio.color} />
      <div className="task-main">
        <span className={`task-text ${task.done ? "done" : ""}`}>{task.text}</span>{task.due && <DueChip due={task.due} time={task.dueTime} done={task.done} />}
        <span className="task-meta">
          <span className="prio-dot" style={{ background: prio.color }} />
          <span className="prio-label">{prio.label}</span>
          <span className="dot-sep">·</span>
          <span>{timeAgo(task.createdAt, now)}</span>
        </span>
      </div>
      <button className="del-btn" onClick={handleDelete} aria-label="Delete task">
        <svg viewBox="0 0 24 24" width="15" height="15">
          <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

const STORAGE_KEY_TASKS = "tasksh.tasks.v1";
const STORAGE_KEY_ROUTINES = "tasksh.routines.v1";
const STORAGE_KEY_VAULT_HABITS = "tasksh.vaulthabits.v1";
const STORAGE_KEY_PROJECTS = "tasksh.projects.v1";
const STORAGE_KEY_GOOD_HABITS = "tasksh.goodhabits.v1";
const STORAGE_KEY_BAD_HABITS = "tasksh.badhabits.v1";
// v35: the merged list. GOOD/BAD keys are still read once, by the migration
// in the root state initialiser, then never written again.
const STORAGE_KEY_HABITS = "tasksh.habits.v1";
const STORAGE_KEY_REWARDS = "tasksh.rewards.v1";
const STORAGE_KEY_DEVICE_ID = "tasksh.deviceid.v1";
const STORAGE_KEY_NOTIFY_ENABLED = "tasksh.notifyenabled.v1";
// Gemini API key, entered by the user in the AI tab. Stays on this device --
// it is never included in export/import backups (those get shared around and
// a key is a credential, not data), and never synced to the worker's KV.
const STORAGE_KEY_AI_KEY = "tasksh.aikey.v1";

/** Rename, recolour, add and remove tags.
 *
 *  Flat now: v52 removed the four fixed parent areas, so this is one list.
 *  Deleting a tag has to repair every quest wearing it, or those quests fall
 *  off the radar with no way to get back on.
 */
function TagEditor({ tagCtl, onClose, onDropTag, usage }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [confirm, setConfirm] = useState(null);
  const tags = tagCtl.tags;
  const full = tags.length >= MAX_TAGS;

  const commitAdd = () => {
    if (draft.trim()) { tagCtl.addTag(draft); sound.success(); }
    setDraft(""); setAdding(false);
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <span className="sheet-title">tags</span>
          <button className="sheet-close" onClick={onClose} aria-label="Close">×</button>
        </div>

        {tags.map((t) => {
          const used = (usage && usage[t.key]) || 0;
          return (
            <div key={t.key} className="tag-row">
              <button
                className="tag-dot swatch"
                style={{ background: t.color }}
                title="change colour"
                onClick={() => {
                  const i = TAG_PALETTE.indexOf(t.color);
                  tagCtl.recolourTag(t.key, TAG_PALETTE[(i + 1) % TAG_PALETTE.length]);
                  sound.click();
                }}
              />
              <input
                className="tag-input"
                defaultValue={t.label}
                maxLength={14}
                onBlur={(e) => tagCtl.renameTag(t.key, e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }}
              />
              <span className="tag-use">{used}</span>
              {confirm === t.key ? (
                <button className="tag-del armed"
                        onClick={() => { tagCtl.removeTag(t.key, onDropTag); setConfirm(null); sound.delete(); }}>
                  sure?
                </button>
              ) : (
                <button
                  className="tag-del"
                  disabled={tags.length <= 1}
                  title={tags.length <= 1 ? "you need at least one tag" : "remove"}
                  onClick={() => { setConfirm(t.key); sound.click(); }}
                >×</button>
              )}
            </div>
          );
        })}

        {adding ? (
          <div className="tag-row">
            <input
              className="tag-input" autoFocus placeholder="new tag…" maxLength={14}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitAdd}
              onKeyDown={(e) => { if (e.key === "Enter") commitAdd(); if (e.key === "Escape") { setDraft(""); setAdding(false); } }}
            />
          </div>
        ) : (
          <button className="tag-add" disabled={full}
                  onClick={() => { setDraft(""); setAdding(true); }}>
            {full ? `${MAX_TAGS} is the most the radar can read` : "+ add tag"}
          </button>
        )}

        <div className="sheet-foot">
          the number is how many quests wear it. renaming keeps them; deleting
          takes the tag off them.
          <button className="tag-reset" onClick={() => { tagCtl.resetTags(); sound.click(); }}>reset to defaults</button>
        </div>
      </div>
    </div>
  );
}

/**
 * Link manager. Shows what an item is connected to and lets you connect it
 * to anything else — routines, quest habits or vault cards, in any mix.
 */
function LinkManager({ selfRef, data, links, setLinks, onClose }) {
  const [picking, setPicking] = useState(false);
  const self = describeRef(selfRef, data);
  const connected = linkedTo(links, selfRef);

  const candidates = useMemo(() => {
    const all = [
      ...data.routines.map((r) => ({ ref: refOf("routine", r.id), label: r.label, kind: "routine" })),
      ...(data.habits || []).map((h) => ({ ref: refOf("good", h.id), label: h.label, kind: "good" })),
      ...data.vaultHabits.map((h) => ({ ref: refOf("vault", h.id), label: h.label, kind: "vault" })),
    ];
    return all.filter((c) => c.ref !== selfRef && !connected.includes(c.ref));
  }, [data, selfRef, connected]);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <span className="sheet-title">links · {self?.label || "item"}</span>
          <button className="sheet-close" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="link-intro">
          ticking any of these completes all of them, both ways.
        </div>

        {connected.length === 0 ? (
          <div className="link-empty">not linked to anything yet</div>
        ) : (
          <div className="link-list">
            {connected.map((ref) => {
              const d = describeRef(ref, data);
              return (
                <div key={ref} className={`link-row ${d ? "" : "stale"}`}>
                  <span className="link-kind">{d ? d.meta : "missing"}</span>
                  <span className="link-label">{d ? d.label : "deleted item"}</span>
                  <button className="link-remove"
                          onClick={() => { setLinks((l) => removeLink(l, selfRef, ref)); sound.delete(); }}>
                    unlink
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {picking ? (
          <div className="link-picker">
            {candidates.length === 0 ? (
              <div className="link-empty">nothing else to link to</div>
            ) : candidates.map((c) => (
              <button key={c.ref} className="link-candidate"
                      onClick={() => { setLinks((l) => addLink(l, selfRef, c.ref)); setPicking(false); sound.success(); }}>
                <span className="link-kind">{LINK_KINDS[c.kind].label}</span>
                <span className="link-label">{c.label}</span>
                <span className="link-plus">+</span>
              </button>
            ))}
          </div>
        ) : (
          <button className="link-add-btn" onClick={() => setPicking(true)}>+ link to something</button>
        )}
      </div>
    </div>
  );
}

/** Slide-in toast when an achievement unlocks. Self-dismissing, queued. */
function AchievementToast({ id, onDone }) {
  const a = achievementById(id);
  useEffect(() => {
    const t = setTimeout(onDone, 4200);
    return () => clearTimeout(t);
  }, [id, onDone]);
  if (!a) return null;
  return (
    <div className="ach-toast">
      <span className="ach-toast-icon">{a.icon}</span>
      <span className="ach-toast-body">
        <span className="ach-toast-kicker">achievement</span>
        <span className="ach-toast-name">{a.name}</span>
        <span className="ach-toast-desc">{a.desc}</span>
      </span>
      <span className="ach-toast-coins">+{a.coins}</span>
      {/* v52: the toast used to be one big tap target pinned over the bottom
          of the list, and for its 4.2 seconds it swallowed every tap and
          swipe aimed at whatever was underneath -- a quest you were trying
          to swipe just did not respond. The body is inert now and only this
          button takes input. It self-dismisses regardless. */}
      <button className="ach-toast-x" onClick={onDone} aria-label="Dismiss">×</button>
    </div>
  );
}

/**
 * Level-up reward screen. Replaces the old silent level change with a
 * moment: what you gained, what it unlocked, what's next.
 */
/** Level-up is a notification now, not a screen.
 *
 *  v64: it used to be a full-screen backdrop with a continue button. It
 *  stopped the whole app to report something that had already happened, and
 *  on a phone that backdrop swallowed the next tap -- every test in the suite
 *  had to click at {5,5} to dismiss it. Same information, one line, and it
 *  leaves on its own. */
function LevelRewardScreen({ level, coins, unlockedTheme, extraThemes = 0, evolvedTo, onDone }) {
  // v64.1: the dismiss timer lived in an effect that depended on `onDone`,
  // which is a fresh arrow function on every render of the app -- so the
  // effect tore down and restarted the timeout several times a second and it
  // never fired. The toast stayed up until it was manually closed, and there
  // is no close button, so it stayed up forever.
  //
  // The timer now depends only on the level, and reaches the callback through
  // a ref so a new function identity cannot restart it.
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    // v66: sound.levelUp existed but nothing ever called it -- the old
    // full-screen version was silent, which is a strange thing for a
    // celebration to be. `level` is the dependency, not a callback, so this
    // cannot repeat the bug that stopped the dismiss timer from firing.
    sound.levelUp();
    const t = setTimeout(() => { if (doneRef.current) doneRef.current(); }, 5200);
    return () => clearTimeout(t);
  }, [level]);
  const next = THEMES.find((t) => t.unlockLevel > level);
  const bits = [`+${coins} coins`];
  if (unlockedTheme) bits.push(`${unlockedTheme.name} theme`);
  if (extraThemes > 0) bits.push(`+${extraThemes} more`);
  if (evolvedTo != null) bits.push("pet evolving");
  return (
    <div className="lvl-toast" role="status" aria-live="polite">
      <span className="lvl-toast-num">{level}</span>
      <span className="lvl-toast-body">
        <span className="lvl-toast-kicker">level up</span>
        <span className="lvl-toast-title">{titleForLevel(level)}</span>
        <span className="lvl-toast-meta">
          {bits.join(" · ")}
          {next ? <span className="lvl-toast-next"> · next theme at {next.unlockLevel}</span> : null}
        </span>
      </span>
      {/* no dismiss button on purpose: it would sit exactly where the
          titlebar's theme and search buttons are, and swallow them for five
          seconds. It leaves on its own. */}
    </div>
  );
}

/** Bring one quest row into view after the palette jumps to the quest tab. */
function scrollToQuest(id) {
  const el = document.querySelector(`[data-qid="${id}"]`);
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  el.classList.add("pal-hit");
  setTimeout(() => el.classList.remove("pal-hit"), 1200);
}

/** Ctrl+K: type a quest, a tab, a tool.
 *
 *  v64. Filtering, not browsing: with 29 quests plus six tabs, the chips only
 *  narrow by tag, so finding one row meant scrolling and reading. This is the
 *  keyboard way in; it also works on a phone via the titlebar magnifier.
 */
function CommandPalette({ onClose, buildItems, onRun }) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const inputRef = useRef(null);
  useEffect(() => { const t = setTimeout(() => inputRef.current?.focus(), 30); return () => clearTimeout(t); }, []);
  const all = useMemo(() => buildItems(), [buildItems]);
  const hits = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return all.slice(0, 8);
    return all.filter((it) => (it.label + " " + (it.hint || "")).toLowerCase().includes(needle)).slice(0, 10);
  }, [q, all]);
  useEffect(() => { setIdx(0); }, [q]);

  const run = (item) => { if (!item) return; onClose(); item.run(); };
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(hits.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); run(hits[idx]); }
  };

  return (
    <div className="pal-backdrop" onClick={onClose}>
      <div className="pal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Command palette">
        <input
          ref={inputRef}
          className="pal-input"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKey}
          placeholder="jump to a quest, tab or tool…"
          aria-label="Search"
        />
        {hits.length === 0 ? (
          <div className="pal-empty">nothing matches "{q}"</div>
        ) : (
          <div className="pal-list">
            {hits.map((it, i) => (
              <button
                key={it.key}
                className={`pal-row ${i === idx ? "on" : ""}`}
                onMouseEnter={() => setIdx(i)}
                onClick={() => run(it)}
              >
                <span className="pal-kind">{it.kind}</span>
                <span className="pal-label">{it.label}</span>
                {it.hint && <span className="pal-hint">{it.hint}</span>}
              </button>
            ))}
          </div>
        )}
        <div className="pal-foot">↑↓ move · enter open · esc close</div>
      </div>
    </div>
  );
}

/** The undo affordance. Top of the screen, not the bottom: the bottom is
 *  where cards are swiped, and v52 already established that a toast sitting
 *  in that lane eats gestures. */
function UndoToast() {
  const [ticket, setTicket] = useState(null);
  useEffect(() => undoBus.on(setTicket), []);
  useEffect(() => {
    if (!ticket) return;
    const t = setTimeout(() => undoBus.clear(), 6000);
    return () => clearTimeout(t);
  }, [ticket]);
  if (!ticket) return null;
  return (
    <div className="undo-toast" role="status" aria-live="polite">
      <span className="undo-toast-label">{ticket.label}</span>
      <button className="undo-toast-btn" onClick={() => undoBus.fire()}>undo</button>
    </div>
  );
}

/** v78: "v5.24.0 is out" — the only way a sideloaded APK can tell.
 *
 *  Checked once per launch (and again when the app comes back to the
 *  foreground), against a static version.json on Pages. It is dismissed for the
 *  session, not forever: a stale app is a bug report waiting to happen, so the
 *  reminder is cheap and repeatable.
 */
function UpdatePill() {
  const [choice, setChoice] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [status, setStatus] = useState("");   // "" | "downloading" | "restart" | "failed"

  useEffect(() => {
    // Only the APK needs this. On the web the service worker already handles it.
    if (!nativeShell()) return undefined;
    let alive = true;
    const check = () => {
      fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (!alive || !j) return;
          const n = nativeShell();
          // Whether the shell can write a bundle at all. The first build with
          // the plugin answers; older shells have no bundleDownload.
          const canBundle = !!(n && n.bundleDownload);
          const next = updateChoice(
            { versionCode: APP_VERSION_CODE, bundleVersion: BUNDLE_VERSION, canBundle },
            j,
          );
          if (next) setChoice(next);
        })
        .catch(() => { /* offline is not an error worth showing */ });
    };
    check();
    const n = nativeShell();
    const stop = n && n.onResume ? n.onResume(check) : null;
    return () => {
      alive = false;
      if (typeof stop === "function") stop();
    };
  }, []);

  if (!choice || dismissed) return null;

  const getBundle = () => {
    const n = nativeShell();
    if (!n || !n.bundleDownload) { setStatus("failed"); return; }
    setStatus("downloading");
    Promise.resolve(n.bundleDownload(choice.url, choice.sha256, choice.bytes))
      .then((r) => setStatus(r && r.ok ? "restart" : "failed"))
      .catch(() => setStatus("failed"));
  };

  return (
    <div className="update-pill" role="status">
      {status === "restart" ? (
        <>
          <span className="update-pill-text">updated · reopen to use it</span>
          <button className="update-pill-btn" onClick={() => { window.location.reload(); }}>reopen now</button>
        </>
      ) : status === "downloading" ? (
        <span className="update-pill-text">updating the app…</span>
      ) : status === "failed" ? (
        <>
          <span className="update-pill-text">update failed · open the page</span>
          <button
            className="update-pill-btn"
            onClick={() => { try { window.open(choice.kind === "apk" ? choice.apk : RELEASES_URL, "_system"); } catch { /* no shell */ } }}
          >open</button>
        </>
      ) : choice.kind === "bundle" ? (
        <>
          <span className="update-pill-text">v{choice.version} available</span>
          <button className="update-pill-btn" onClick={getBundle}>update app</button>
        </>
      ) : (
        <>
          <span className="update-pill-text">v{choice.version} needs a reinstall</span>
          <button
            className="update-pill-btn"
            onClick={() => { try { window.open(choice.apk, "_system"); } catch { window.location.href = choice.apk; } }}
          >get apk</button>
          <button
            className="update-pill-x"
            onClick={() => { try { window.open(choice.releases, "_system"); } catch { /* no shell */ } }}
            aria-label="release notes"
            title="release notes"
          >i</button>
        </>
      )}
      {status !== "downloading" && status !== "restart" && (
        <button className="update-pill-x" onClick={() => setDismissed(true)} aria-label="dismiss">×</button>
      )}
    </div>
  );
}

/** Fourteen days of net XP as a line.
 *
 *  v64: the radar shows which areas you feed and the donut shows the total,
 *  but nothing showed direction. A flat line at zero is a real answer, so it
 *  is drawn rather than hidden. */
function XPSpark({ data }) {
  const W = 300, H = 54, PAD = 4;
  const vals = data.map((d) => d.v);
  const hi = Math.max(1, ...vals);
  const lo = Math.min(0, ...vals);
  const span = hi - lo || 1;
  const x = (i) => PAD + (i * (W - PAD * 2)) / Math.max(1, data.length - 1);
  const y = (v) => H - PAD - ((v - lo) / span) * (H - PAD * 2);
  const line = data.map((d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join(" ");
  const zeroY = y(0);
  const best = Math.max(0, ...vals);
  const total = vals.reduce((a, b) => a + b, 0);
  return (
    <div className="spark-card">
      <svg className="spark-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
           aria-label={`net XP per day, last 14 days, best ${best}`}>
        <line x1={PAD} x2={W - PAD} y1={zeroY} y2={zeroY} className="spark-zero" />
        <path d={line} className="spark-line" fill="none" />
        {data.map((d, i) => (
          <circle key={d.d} cx={x(i)} cy={y(d.v)} r={d.v > 0 ? 1.9 : 1.2}
                  className={d.v > 0 ? "spark-dot" : "spark-dot idle"} />
        ))}
      </svg>
      <div className="spark-meta">
        <span>net xp · last 14 days</span>
        <span className="spark-nums">{total >= 0 ? `+${total}` : total} · best {best}</span>
      </div>
    </div>
  );
}

/** Achievement gallery, shown inside the themes sheet. */
function AchievementGrid({ earned, coins }) {
  const have = new Set(earned);
  const visible = ACHIEVEMENTS.filter((a) => !a.hidden || have.has(a.id));
  const hiddenLeft = ACHIEVEMENTS.filter((a) => a.hidden && !have.has(a.id)).length;
  return (
    <>
      <div className="ach-head">
        <span className="sheet-title">achievements</span>
        <span className="ach-count">{have.size}/{ACHIEVEMENTS.length} · ◉ {coins}</span>
      </div>
      <div className="ach-grid">
        {visible.map((a) => {
          const got = have.has(a.id);
          return (
            <div key={a.id} className={`ach-card ${got ? "got" : ""}`}>
              <span className="ach-icon">{got ? a.icon : "·"}</span>
              <span className="ach-name">{a.name}</span>
              <span className="ach-desc">{a.desc}</span>
              <span className="ach-coins">◉ {a.coins}</span>
            </div>
          );
        })}
      </div>
      {hiddenLeft > 0 && (
        <div className="ach-hidden-note">
          {hiddenLeft} hidden achievement{hiddenLeft === 1 ? "" : "s"} left to discover
        </div>
      )}
    </>
  );
}

export { AchievementGrid, AchievementToast, Checkbox, CommandPalette, DIFFICULTIES, DailyView, LevelRewardScreen, LinkManager, STORAGE_KEY_AI_KEY, STORAGE_KEY_BAD_HABITS, STORAGE_KEY_DAILY, STORAGE_KEY_DEVICE_ID, STORAGE_KEY_GOOD_HABITS, STORAGE_KEY_HABITS, STORAGE_KEY_INVENTORY, STORAGE_KEY_NOTIFY_ENABLED, STORAGE_KEY_PROJECTS, STORAGE_KEY_REWARDS, STORAGE_KEY_ROUTINES, STORAGE_KEY_TASKS, STORAGE_KEY_VAULT_HABITS, TagEditor, UndoToast, UpdatePill, XPSpark, drawDaily, migrateInventory, migrateTasksToInventory, pickRandom, questDayString, scrollToQuest, seedInventory, seedTasks, sortQuests, useNow };
