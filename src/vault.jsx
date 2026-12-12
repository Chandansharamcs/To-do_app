import React, { useState, useRef, useEffect, useCallback } from "react";
import { getISTDateString, makeId, streakFreezeInfo } from "./core.jsx";
import { linkBridge, linkUIBridge, refOf } from "./links.jsx";
import { petBus } from "./pet.jsx";
import { AMBIENT_SCENES, audioStatus, playTestChime, ringAlarm, sound, stopAlarm, useAmbient, useSoundToggle } from "./sound.jsx";
import { RadialProgress } from "./charts.jsx";
import { useFlash } from "./chrome.jsx";
import { colorForId, savePenaltyState } from "./quest.jsx";
import { Checkbox } from "./daily.jsx";
import { CloudBackupRow, backupDepth, backupDepthLine, collectStore, fmtAgo, fmtSize, readCloudConfig, storageInventory } from "./cloud.jsx";
import { AppUpdateRow, LastCrashRow, UpdateLogRow } from "./appUpdate.jsx";


// ============================================================
// VAULT TAB — habit-streak tracking (weekly-goal habits, monthly
// calendar grid) + lightweight project manager
// ============================================================

// current IST month info, used to build the monthly calendar grid
function getISTMonthInfo() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = +parts.find((p) => p.type === "year").value;
  const m = +parts.find((p) => p.type === "month").value; // 1-12
  const daysInMonth = new Date(y, m, 0).getDate();
  const monthLabel = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    month: "short",
    year: "numeric",
  }).format(now);
  return { y, m, daysInMonth, monthLabel };
}

function istDateStringFor(y, m, day) {
  return `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// count of history entries within the last 7 IST days (incl. today)
function weeklyCount(history) {
  const set = new Set(history || []);
  let c = 0;
  for (let o = -6; o <= 0; o++) if (set.has(getISTDateString(o))) c++;
  return c;
}

function daysToGoLabel(dueDate) {
  if (!dueDate) return null;
  const due = new Date(dueDate + "T00:00:00+05:30");
  const today = new Date(getISTDateString(0) + "T00:00:00+05:30");
  const diff = Math.round((due - today) / 86400000);
  if (diff < 0) return { text: `${Math.abs(diff)}d overdue`, overdue: true };
  if (diff === 0) return { text: "due today", overdue: false };
  return { text: `${diff}d to go`, overdue: false };
}

const seedVaultHabits = [
  { id: 1, icon: "◆", label: "6 Hr Deep Work", weeklyGoal: 7, history: [getISTDateString(0), getISTDateString(-1), getISTDateString(-2)] },
  { id: 2, icon: "◇", label: "Eat Healthy", weeklyGoal: 7, history: [getISTDateString(-1)] },
  { id: 3, icon: "▢", label: "Reading", weeklyGoal: 4, history: [] },
  { id: 4, icon: "▲", label: "Workout", weeklyGoal: 6, history: [getISTDateString(0)] },
];

const seedProjects = [
  {
    id: 1,
    name: "Notion Template",
    dueDate: getISTDateString(7),
    tasks: [
      { id: makeId(), text: "Design layout", done: true },
      { id: makeId(), text: "Write docs", done: false },
      { id: makeId(), text: "Publish", done: false },
    ],
  },
  {
    id: 2,
    name: "Content Creation",
    dueDate: getISTDateString(7),
    tasks: [
      { id: makeId(), text: "Script draft", done: false },
      { id: makeId(), text: "Record", done: false },
    ],
  },
];

// compact monthly calendar grid, filled cells = history hit for that IST date
function MonthGrid({ history }) {
  const { y, m, daysInMonth, monthLabel } = getISTMonthInfo();
  const set = new Set(history || []);
  const today = getISTDateString(0);
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  return (
    <div className="month-grid-wrap">
      <span className="month-grid-label">{monthLabel}</span>
      <div className="month-grid">
        {days.map((d) => {
          const ds = istDateStringFor(y, m, d);
          return (
            <span
              key={d}
              className={`month-cell ${set.has(ds) ? "filled" : ""} ${ds === today ? "today" : ""}`}
              style={{ animationDelay: `${d * 6}ms` }}
              title={ds}
            />
          );
        })}
      </div>
    </div>
  );
}

function VaultHabitCard({ habit, onToggleToday, onDelete, onSave }) {
  const doneToday = (habit.history || []).includes(getISTDateString(0));
  const { streak, freezeUsed } = streakFreezeInfo(habit.history);
  const wk = weeklyCount(habit.history);
  const pct = Math.min(100, Math.round((wk / habit.weeklyGoal) * 100));

  const [editing, setEditing] = useState(false);
  const [eIcon, setEIcon] = useState(habit.icon);
  const [eLabel, setELabel] = useState(habit.label);
  const [eGoal, setEGoal] = useState(habit.weeklyGoal);

  const openEdit = () => {
    setEIcon(habit.icon);
    setELabel(habit.label);
    setEGoal(habit.weeklyGoal);
    setEditing(true);
  };
  const saveEdit = () => {
    const text = eLabel.trim();
    if (!text) return;
    onSave(habit.id, { icon: eIcon.trim() || habit.icon, label: text, weeklyGoal: Math.max(1, Math.min(7, +eGoal || habit.weeklyGoal)) });
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="vault-card">
        <div className="routine-edit">
          <div className="edit-row">
            <input
              className="duration-input"
              style={{ width: 44 }}
              value={eIcon}
              onChange={(e) => setEIcon(e.target.value)}
              maxLength={2}
            />
            <input
              className="edit-label"
              style={{ flex: 1 }}
              value={eLabel}
              onChange={(e) => setELabel(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveEdit()}
              autoFocus
            />
          </div>
          <div className="edit-row">
            <input
              type="number"
              min="1"
              max="7"
              className="duration-input"
              value={eGoal}
              onChange={(e) => setEGoal(e.target.value)}
            />
            <span className="edit-unit">x / week</span>
          </div>
          <div className="edit-actions">
            <button className="edit-cancel" onClick={() => setEditing(false)}>cancel</button>
            <button className="edit-save" onClick={saveEdit}>save</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="vault-card" style={{ borderLeft: `3px solid ${colorForId(habit.id)}` }}>
      <div className="vault-card-top">
        <span className="vault-card-icon" style={{ color: colorForId(habit.id) }}>{habit.icon}</span>
        <div className="vault-card-title">
          <span className="vault-card-label">{habit.label}</span>
          <span className="vault-card-goal">weekly: {habit.weeklyGoal}x</span>
        </div>
        <button className="vault-card-edit" onClick={openEdit} aria-label="Edit habit">
          <svg viewBox="0 0 24 24" width="13" height="13">
            <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button className="vault-card-del" onClick={() => onDelete(habit.id)} aria-label="Delete habit">
          <svg viewBox="0 0 24 24" width="13" height="13">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <MonthGrid history={habit.history} />
      <div className="vault-card-bottom">
        <div className="vault-card-ring-row">
          <RadialProgress pct={pct} size={34} stroke={3.5} color={colorForId(habit.id)} />
          <span className="vault-card-pct">
            {pct}% <span className="muted">({wk}/{habit.weeklyGoal})</span>
          </span>
        </div>
        {streak > 0 && (
          <span className="streak-tag">
            🔥{streak}
            {freezeUsed && <span className="freeze-tag" title="a missed day was covered by a streak freeze">❄️</span>}
          </span>
        )}
      </div>
      <button className="link-btn" onClick={(e) => { e.stopPropagation(); linkUIBridge.open(refOf("vault", habit.id)); sound.click(); }} aria-label="Links" title="Link to other items">
        <svg viewBox="0 0 24 24" width="12" height="12">
          <path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          <path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      </button>
      <button className={`vault-check ${doneToday ? "done" : ""}`} onClick={() => onToggleToday(habit.id)}>
        {doneToday ? "✓ completed today" : "mark complete today"}
      </button>
    </div>
  );
}

function VaultHabitsSection({ habits, setHabits }) {
  const [label, setLabel] = useState("");
  const [goal, setGoal] = useState(7);
  const [flash, triggerFlash] = useFlash();

  const add = () => {
    const text = label.trim();
    if (!text) {
      triggerFlash();
      sound.error();
      return;
    }
    setHabits((prev) => [...prev, { id: makeId(), icon: "◆", label: text, weeklyGoal: goal, history: [] }]);
    setLabel("");
    setGoal(7);
    sound.click();
  };
  const del = (id) => { setHabits((prev) => prev.filter((h) => h.id !== id)); sound.delete(); };
  const saveHabit = (id, patch) => setHabits((prev) => prev.map((h) => (h.id === id ? { ...h, ...patch } : h)));
  const toggleToday = (id) => {
    const today = getISTDateString(0);
    const willBeDone = !(habits.find((h) => h.id === id)?.history || []).includes(today);
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== id) return h;
        const has = (h.history || []).includes(today);
        const history = has ? h.history.filter((d) => d !== today) : [...(h.history || []), today];
        return { ...h, history: history.slice(-370) };
      })
    );
    linkBridge.propagate("vault", id, willBeDone);
    if (willBeDone) { sound.check(); petBus.emit("vaultDone"); } else { sound.untick(); }
  };

  return (
    <>
      <div className="section-header"><span>HABIT-STREAK-TRACKING</span></div>
      <div className="vault-grid">
        {habits.length === 0 ? (
          <div className="empty-state">
            <div className="glyph">{"{ }"}</div>
            <div className="msg">no habits yet — add your first</div>
          </div>
        ) : (
          habits.map((h) => (
            <VaultHabitCard key={h.id} habit={h} onToggleToday={toggleToday} onDelete={del} onSave={saveHabit} />
          ))
        )}
      </div>
      <div className={`composer ${flash ? "shake" : ""}`}>
        <input
          type="text"
          placeholder="new habit..."
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <button className="add-btn" onClick={add} aria-label="Add habit">
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="duration-chips">
        {[3, 4, 5, 6, 7].map((g) => (
          <button key={g} className={goal === g ? "active" : ""} onClick={() => setGoal(g)}>
            {g}x/wk
          </button>
        ))}
      </div>
    </>
  );
}

function ProjectTaskRow({ projectId, task, onToggle, onDelete, onEdit }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(task.text);

  const save = () => {
    const t = text.trim();
    if (t) onEdit(projectId, task.id, t);
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="project-task-row">
        <input
          className="project-task-edit"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
          onBlur={save}
          autoFocus
        />
      </div>
    );
  }

  return (
    <div className="project-task-row">
      <Checkbox checked={task.done} onChange={() => onToggle(projectId, task.id)} color="#5EEAD4" />
      <span className={`project-task-text ${task.done ? "done" : ""}`} onClick={() => setEditing(true)}>
        {task.text}
      </span>
      <button className="del-btn" onClick={() => onDelete(projectId, task.id)} aria-label="Delete task">
        <svg viewBox="0 0 24 24" width="13" height="13">
          <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

function ProjectCard({ project, onDelete, onAddTask, onToggleTask, onDeleteTask, onEditTask, onSave }) {
  const [taskText, setTaskText] = useState("");
  const total = project.tasks.length;
  const done = project.tasks.filter((t) => t.done).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const due = daysToGoLabel(project.dueDate);

  const [editing, setEditing] = useState(false);
  const [eName, setEName] = useState(project.name);
  const [eDue, setEDue] = useState(project.dueDate || "");

  const addTask = () => {
    const text = taskText.trim();
    if (!text) return;
    onAddTask(project.id, text);
    setTaskText("");
  };

  const openEdit = () => {
    setEName(project.name);
    setEDue(project.dueDate || "");
    setEditing(true);
  };
  const saveEdit = () => {
    const text = eName.trim();
    if (!text) return;
    onSave(project.id, { name: text, dueDate: eDue || null });
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="project-card">
        <div className="routine-edit">
          <input
            className="edit-label"
            value={eName}
            onChange={(e) => setEName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveEdit()}
            autoFocus
          />
          <div className="edit-row">
            <input type="date" className="time-input" value={eDue} onChange={(e) => setEDue(e.target.value)} />
          </div>
          <div className="edit-actions">
            <button className="edit-cancel" onClick={() => setEditing(false)}>cancel</button>
            <button className="edit-save" onClick={saveEdit}>save</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="project-card" style={{ borderLeft: `3px solid ${colorForId(project.id)}` }}>
      <div className="project-card-top">
        <span className="project-name">{project.name}</span>
        <div className="project-card-actions">
          <button className="vault-card-edit" onClick={openEdit} aria-label="Edit project">
            <svg viewBox="0 0 24 24" width="13" height="13">
              <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button className="vault-card-del" onClick={() => onDelete(project.id)} aria-label="Delete project">
            <svg viewBox="0 0 24 24" width="13" height="13">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>
      {due && <span className={`project-due ${due.overdue ? "overdue" : ""}`}>{due.text}</span>}
      <div className="progress-track small">
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="vault-card-pct">{done}/{total} tasks · {pct}%</span>
      <div className="project-tasks">
        {project.tasks.map((t) => (
          <ProjectTaskRow
            key={t.id}
            projectId={project.id}
            task={t}
            onToggle={onToggleTask}
            onDelete={onDeleteTask}
            onEdit={onEditTask}
          />
        ))}
      </div>
      <div className="project-add-task">
        <input
          type="text"
          placeholder="+ add task..."
          value={taskText}
          onChange={(e) => setTaskText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addTask()}
        />
      </div>
    </div>
  );
}

function VaultProjectsSection({ projects, setProjects }) {
  const [name, setName] = useState("");
  const [due, setDue] = useState("");
  const [flash, triggerFlash] = useFlash();

  const add = () => {
    const text = name.trim();
    if (!text) {
      triggerFlash();
      sound.error();
      return;
    }
    setProjects((prev) => [...prev, { id: makeId(), name: text, dueDate: due || null, tasks: [] }]);
    setName("");
    setDue("");
    sound.click();
  };
  const del = (id) => { setProjects((prev) => prev.filter((p) => p.id !== id)); sound.delete(); };
  const saveProject = (id, patch) => setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const addTask = (projectId, text) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, tasks: [...p.tasks, { id: makeId(), text, done: false }] } : p))
    );
    sound.click();
  };
  const toggleTask = (projectId, taskId) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id !== projectId ? p : { ...p, tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)) }
      )
    );
    sound.success();
  };
  const deleteTask = (projectId, taskId) => {
    setProjects((prev) =>
      prev.map((p) => (p.id !== projectId ? p : { ...p, tasks: p.tasks.filter((t) => t.id !== taskId) }))
    );
    sound.delete();
  };
  const editTask = (projectId, taskId, text) =>
    setProjects((prev) =>
      prev.map((p) =>
        p.id !== projectId ? p : { ...p, tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, text } : t)) }
      )
    );

  return (
    <>
      <div className="section-header"><span>PROJECT-MANAGER</span></div>
      <div className="vault-grid">
        {projects.length === 0 ? (
          <div className="empty-state">
            <div className="glyph">{"{ }"}</div>
            <div className="msg">no projects yet</div>
          </div>
        ) : (
          projects.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              onDelete={del}
              onAddTask={addTask}
              onToggleTask={toggleTask}
              onDeleteTask={deleteTask}
              onEditTask={editTask}
              onSave={saveProject}
            />
          ))
        )}
      </div>
      <div className={`composer ${flash ? "shake" : ""}`}>
        <input
          type="text"
          placeholder="new project..."
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <input type="date" className="time-input" value={due} onChange={(e) => setDue(e.target.value)} />
        <button className="add-btn" onClick={add} aria-label="Add project">
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </>
  );
}

// ---- notes -----------------------------------------------------------------
// Somewhere to dump an idea before it evaporates. Deliberately the least
// structured thing in the app: a title, a body, nothing else. No tags, no
// folders, no due dates -- the moment capture has friction it stops happening.
//
// Styled as a terminal buffer to match the rest of the app: monospace, a
// `~/notes/` path header, a block cursor on the empty state. Editing is inline
// per DESIGN.md (no modals anywhere in this app).

const STORAGE_KEY_NOTES = "tasksh.notes.v1";

const seedNotes = [
  {
    id: 1,
    title: "ideas.md",
    body: "things to build next:\n- undo toast on delete\n- keyboard shortcuts (ctrl+k)\n- xp sparkline over time",
    updated: Date.now(),
  },
];

/** Relative "when", coarse on purpose -- exact timestamps are noise here. */
function relativeWhen(ts) {
  if (!ts) return "";
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

function NoteCard({ note, onSave, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const bodyRef = useRef(null);

  // Grow the textarea to fit rather than scrolling inside a small box -- a
  // note you cannot see all of is a note you stop trusting.
  const autoSize = useCallback(() => {
    const el = bodyRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => { if (editing) autoSize(); }, [editing, autoSize]);

  const commit = () => {
    const t = title.trim() || "untitled";
    onSave(note.id, { title: t, body, updated: Date.now() });
    setEditing(false);
    sound.click();
  };

  const cancel = () => {
    setTitle(note.title);
    setBody(note.body);
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="note-card editing">
        <div className="note-head">
          <span className="note-prompt">~/notes/</span>
          <input
            className="note-title-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="filename"
            aria-label="Note title"
            autoFocus
          />
        </div>
        <textarea
          ref={bodyRef}
          className="note-body-input"
          value={body}
          onChange={(e) => { setBody(e.target.value); autoSize(); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") cancel();
            // ctrl/cmd+enter saves; plain enter must stay a newline
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) commit();
          }}
          placeholder="type here..."
          rows={3}
          aria-label="Note body"
        />
        <div className="note-actions">
          <button className="note-btn save" onClick={commit}>save</button>
          <button className="note-btn" onClick={cancel}>cancel</button>
          <button className="note-btn danger" onClick={() => onDelete(note.id)}>delete</button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="note-card"
      onClick={() => setEditing(true)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter") setEditing(true); }}
      aria-label={`Edit note ${note.title}`}
    >
      <div className="note-head">
        <span className="note-prompt">~/notes/</span>
        <span className="note-title">{note.title}</span>
        <span className="note-when">{relativeWhen(note.updated)}</span>
      </div>
      {note.body.trim()
        ? <pre className="note-body">{note.body}</pre>
        : <pre className="note-body empty">empty<span className="note-caret" /></pre>}
    </div>
  );
}

function VaultNotesSection({ notes, setNotes }) {
  const [draft, setDraft] = useState("");
  const [flash, triggerFlash] = useFlash();

  const add = () => {
    const text = draft.trim();
    if (!text) { triggerFlash(); sound.error(); return; }
    // First line becomes the title, the rest the body -- so a note can be
    // captured in one keystroke without filling in two fields.
    const [first, ...rest] = text.split("\n");
    setNotes((prev) => [
      { id: makeId(), title: first.slice(0, 40), body: rest.join("\n"), updated: Date.now() },
      ...prev,
    ]);
    setDraft("");
    sound.click();
  };

  const save = (id, patch) =>
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  const del = (id) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    sound.delete();
  };

  return (
    <>
      <div className="section-header"><span>NOTES</span></div>

      <div className={`composer ${flash ? "shake" : ""}`}>
        <input
          type="text"
          placeholder="new note..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          aria-label="New note"
        />
        <button onClick={add} aria-label="Add note">+</button>
      </div>

      {notes.length === 0 ? (
        <div className="note-empty">
          <span className="note-prompt">~/notes/</span> is empty
          <span className="note-caret" />
        </div>
      ) : (
        <div className="note-list">
          {notes.map((n) => (
            <NoteCard key={n.id} note={n} onSave={save} onDelete={del} />
          ))}
        </div>
      )}
    </>
  );
}

/** v44: slimmed to the two things that are not features -- your backup and
 *  your build.
 *
 *  Habits, projects and notes were removed from this screen at the owner's
 *  request. The UI is gone; the DATA is not. `tasksh.vaulthabits.v1`,
 *  `tasksh.projects.v1` and `tasksh.notes.v1` are untouched in
 *  localStorage and still ride along in every export and cloud snapshot,
 *  so putting the sections back is a revert, not a recovery.
 */
/** The sound panel (v47).
 *
 *  It lives in the vault rather than behind the titlebar speaker because the
 *  speaker's one job is muting in a hurry — putting a settings sheet behind
 *  it would cost a tap at exactly the moment you cannot afford one. The
 *  vault had room since v44 took three sections out of it.
 */
function SoundRow() {
  const [cfg, setCfg] = useAmbient();
  const [on, toggle] = useSoundToggle();
  const [ringing, setRinging] = useState(false);
  const [pinged, setPinged] = useState(false);
  const [status, setStatus] = useState(audioStatus);
  // the context can go running at any moment (the first tap anywhere does it),
  // so the reading is refreshed rather than taken once
  useEffect(() => {
    const t = setInterval(() => setStatus(audioStatus()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => () => stopAlarm(), []);

  const demoAlarm = () => {
    if (ringing) { stopAlarm(); setRinging(false); return; }
    setRinging(true);
    ringAlarm(cfg.alarmSeconds);
    setTimeout(() => setRinging(false), cfg.alarmSeconds * 1000 + 300);
  };

  return (
    <>
      <div className="section-header"><span>SOUND</span></div>
      <div className="snd">
        <button className={`snd-mute ${on ? "on" : ""}`} onClick={toggle}>
          {on ? "sound is on" : "muted"}
        </button>

        {/* v71: the state of the audio system, in words. "Sound doesn't work"
            is impossible to act on; "context: suspended" is a diagnosis. */}
        <div className="snd-status">
          <span className={`snd-state snd-${status.state.replace(/ /g, "-")}`}>
            {status.state}
          </span>
          <span className="snd-status-bit">
            bed: {status.bed || "—"}
          </span>
          <span className="snd-status-bit">
            {`${status.volume}%`}
          </span>
          <button
            className="snd-ping"
            onClick={() => { setPinged(true); playTestChime(); setStatus(audioStatus()); }}
          >
            {pinged ? "again" : "test tone"}
          </button>
        </div>
        {status.state === "suspended" && (
          <div className="snd-hint">
            the browser is holding the audio until you touch the app — tap
            anywhere, or press test tone.
          </div>
        )}
        {status.muted && (
          <div className="snd-hint">muted — nothing will play until sound is on.</div>
        )}

        <label className="snd-slider">
          <span className="snd-label">volume</span>
          <input
            type="range" min="0" max="100" step="5" value={cfg.volume}
            onChange={(e) => setCfg({ volume: +e.target.value })}
          />
          <span className="snd-val">{cfg.volume}</span>
        </label>

        <div className="snd-sub">AMBIENT</div>
        <div className="snd-scenes">
          {AMBIENT_SCENES.map((sc) => (
            <button
              key={sc.id}
              className={cfg.ambient === sc.id ? "on" : ""}
              onClick={() => { setCfg({ ambient: sc.id }); sound.click(); }}
              title={sc.desc}
            >
              {sc.label}
            </button>
          ))}
        </div>
        <div className="snd-hint">
          {(AMBIENT_SCENES.find((x) => x.id === cfg.ambient) || {}).desc}
          {cfg.ambient !== "off" && " · stops when the app is in the background"}
        </div>

        {cfg.ambient !== "off" && (
          <label className="snd-slider">
            <span className="snd-label">bed level</span>
            <input
              type="range" min="0" max="100" step="5" value={cfg.ambientVolume}
              onChange={(e) => setCfg({ ambientVolume: +e.target.value })}
            />
            <span className="snd-val">{cfg.ambientVolume}</span>
          </label>
        )}

        <div className="snd-sub">POMODORO RING</div>
        <div className="snd-scenes">
          {[[0, "silent"], [3, "3s"], [10, "10s"], [20, "20s"]].map(([v, l]) => (
            <button key={v} className={cfg.alarmSeconds === v ? "on" : ""}
                    onClick={() => { setCfg({ alarmSeconds: v }); sound.click(); }}>{l}</button>
          ))}
          <button className={`snd-test ${ringing ? "on" : ""}`} onClick={demoAlarm}>
            {ringing ? "stop" : "test"}
          </button>
        </div>
        <div className="snd-hint">
          the in-app ring only fires while the app is open. the push
          notification is the one that works with the screen off.
        </div>
      </div>
    </>
  );
}

/** How much of this device's storage the app is actually using.
 *
 *  localStorage is a hard ~5MB and the app writes to it constantly: routines,
 *  quests, thirty-odd daily items, expenses, and a whole game save with a roll
 *  history. When writes start failing the app degrades silently (every write
 *  is wrapped in try/catch, on purpose), so the one screen where you would
 *  look for the problem had nothing to show. This reads, totals and ranks the
 *  keys -- it never writes.
 */
function useStoreBreakdown() {
  const [state, setState] = useState(() => readStore());
  useEffect(() => {
    // recompute when the tab is shown, and again whenever the page regains
    // focus -- that is when data has usually changed
    setState(readStore());
    const onShow = () => setState(readStore());
    window.addEventListener("focus", onShow);
    return () => window.removeEventListener("focus", onShow);
  }, []);
  return state;
}

function readStore() {
  const entries = [];
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith("tasksh.")) continue;
      const v = localStorage.getItem(k) || "";
      // UTF-16: roughly two bytes per character, which is what a browser quota
      // counts. Close enough to be useful, and said to be an estimate.
      const bytes = (k.length + v.length) * 2;
      entries.push({ key: k, bytes, chars: v.length });
      total += bytes;
    }
  } catch { /* storage disabled entirely: report nothing rather than throw */ }
  entries.sort((a, b) => b.bytes - a.bytes);
  return { entries, total, count: entries.length };
}

const STORE_QUOTA_BYTES = 5 * 1024 * 1024;

function StoreRow() {
  const { entries, total, count } = useStoreBreakdown();
  const frac = Math.min(1, total / STORE_QUOTA_BYTES);
  const kb = (b) => (b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(2)} MB`);
  return (
    <details className="store-row">
      <summary>
        <span className="store-head">
          <span className="store-title">STORAGE</span>
          <span className="store-total">{kb(total)} · {count} key{count === 1 ? "" : "s"}</span>
        </span>
        <span className="store-bar"><i style={{ width: `${Math.max(2, frac * 100)}%` }} /></span>
        <span className="store-sub">
          {frac > 0 && frac < 0.01 ? "under 1%" : `about ${Math.round(frac * 100)}%`} of the ~5 MB a browser gives one site
        </span>
      </summary>
      <div className="store-list">
        {entries.length === 0 && <div className="store-empty">nothing stored on this device yet</div>}
        {entries.map((e) => (
          <div className="store-line" key={e.key}>
            <span className="store-key">{e.key.replace(/^tasksh\./, "")}</span>
            <span className="store-size">{kb(e.bytes)}</span>
            <span className="store-share">{total ? Math.round((e.bytes / total) * 100) : 0}%</span>
          </div>
        ))}
      </div>
      <div className="store-foot">estimate: two bytes a character, which is what a quota counts</div>
    </details>
  );
}

/** The night, made legible and adjustable.
 *
 *  v73: the rules are his numbers, not mine -- 10 routines, 10 points, 50 for
 *  the board -- so they are here as inputs, not as constants in the code. The
 *  ledger below is the receipt: what was charged, for which day, against which
 *  tag, and why. Nothing is silent.
 */
function PenaltyRow({ penaltyCtl }) {
  const { penalty, setPenalty, settleNight } = penaltyCtl;
  const cfg = penalty.cfg;
  const [open, setOpen] = useState(false);

  const patch = (p) => {
    const next = { ...penalty, cfg: { ...penalty.cfg, ...p } };
    setPenalty(next);
    savePenaltyState(next);
    sound.tick();
  };
  const setNum = (key, v) => {
    const n = Math.max(0, Math.min(999, Math.round(Number(v) || 0)));
    patch({ [key]: n });
  };

  const recent = [...penalty.ledger].reverse().slice(0, 8);
  const tonight = penalty.ledger.filter((e) => e.day === getISTDateString(-1));

  return (
    <>
      <div className="section-header"><span>NIGHTLY-PENALTIES</span></div>
      <div className="note-card pen-card">
        <div className="note-head">
          <span className="note-prompt">~/night</span>
          <span className="note-when">{cfg.on ? "on" : "off"}</span>
        </div>
        <pre className="note-body">
          {cfg.on
            ? `fewer than ${cfg.routineMin} routines in a day: −${cfg.routineFine} on every tag
none of the day's 3 daily quests: −${cfg.questFine} on one random tag`
            : "penalties are off — nothing is deducted"}
        </pre>

        <div className="note-actions">
          <button className={`note-btn ${cfg.on ? "save" : ""}`} onClick={() => { patch({ on: !cfg.on }); }}>
            {cfg.on ? "turn off" : "turn on"}
          </button>
          <button className="note-btn" onClick={() => { setOpen((v) => !v); sound.click(); }}>
            {open ? "hide rules" : "rules"}
          </button>
          <button
            className="note-btn"
            title="settle the night again right now (safe: one charge per day)"
            onClick={() => { settleNight(); sound.success(); }}
          >run check now</button>
        </div>

        {open && (
          <div className="pen-rules">
            <label className="pen-field">
              <span>at least</span>
              <input type="number" min="0" max="999" value={cfg.routineMin}
                     onChange={(e) => setNum("routineMin", e.target.value)} />
              <span>routines a day</span>
            </label>
            <label className="pen-field">
              <span>or −</span>
              <input type="number" min="0" max="999" value={cfg.routineFine}
                     onChange={(e) => setNum("routineFine", e.target.value)} />
              <span>on every tag</span>
            </label>
            <label className="pen-field">
              <span>at least</span>
              <input type="number" min="0" max="999" value={cfg.questMin}
                     onChange={(e) => setNum("questMin", e.target.value)} />
              <span>of the day's quests</span>
            </label>
            <label className="pen-field">
              <span>or −</span>
              <input type="number" min="0" max="999" value={cfg.questFine}
                     onChange={(e) => setNum("questFine", e.target.value)} />
              <span>on one random tag</span>
            </label>
            <div className="pen-hint">
              0 turns a rule off. checks run at the 03:00 rollover and are
              caught up the first time you open the app after it — never for
              more than 7 missed days.
            </div>
          </div>
        )}

        {tonight.length > 0 && (
          <div className="pen-ledger">
            <div className="pen-ledger-head">last night</div>
            {tonight.map((e, i) => (
              <div className="pen-entry" key={i}>
                <span className={`pen-amt ${e.amount < 0 ? "neg" : ""}`}>{e.amount}</span>
                <span className="pen-tag">{e.tag}</span>
                <span className="pen-detail">{e.detail}</span>
              </div>
            ))}
          </div>
        )}
        {tonight.length === 0 && penalty.ledger.length > 0 && (
          <div className="pen-ledger">
            <div className="pen-ledger-head">earlier</div>
            {recent.map((e, i) => (
              <div className="pen-entry" key={i}>
                <span className={`pen-amt ${e.amount < 0 ? "neg" : ""}`}>{e.amount}</span>
                <span className="pen-tag">{e.tag}</span>
                <span className="pen-detail">{e.day} · {e.detail}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}


/** v84: what is in storage, and what the ceiling is.
 *
 *  Two questions he asked in one place: "does it hold everything" and "what is
 *  the maximum". Both are measurable, so both are measured -- sizes are taken
 *  from the exact serialised value with a Blob, because a character count is
 *  not a byte count and localStorage counts characters.
 *
 *  The ceiling is the BROWSER's, not the cloud's: about 5 MB per site for the
 *  whole origin, all keys together. The backup blob is a different budget --
 *  it is encrypted and lives on the worker.
 */
const STORAGE_CAP_BYTES = 5000000;
const STORAGE_TOP_N = 8;

function StorageRow({ cloudOn }) {
  const [inv, setInv] = useState(() => storageInventory());
  const [deep, setDeep] = useState(() => backupDepth(collectStore(true, [])));

  useEffect(() => {
    const onStorage = () => {
      setInv(storageInventory());
      setDeep(backupDepth(collectStore(true, [])));
    };
    // every screen writes at its own pace; re-measuring on the tab coming back
    // is enough, and it costs one pass over a handful of keys
    const t = setInterval(onStorage, 4000);
    window.addEventListener("focus", onStorage);
    document.addEventListener("visibilitychange", onStorage);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onStorage);
      document.removeEventListener("visibilitychange", onStorage);
    };
  }, []);

  const top = inv.rows.slice(0, STORAGE_TOP_N);
  const rest = inv.rows.length - top.length;

  return (
    <>
      <div className="section-header"><span>STORAGE</span></div>
      <div className="note-card storage-card">
        <div className="note-head">
          <span className="note-prompt">~/local</span>
          <span className="note-when">{inv.rows.length} keys</span>
        </div>
        <pre className="note-body">
          {fmtSize(inv.bytes)} used of {fmtSize(inv.cap)} ({inv.pct}%)
        </pre>
        <div className="storage-bar">
          <div className="storage-fill" style={{ width: `${Math.max(1, inv.pct)}%` }} />
        </div>
        <div className="storage-note">
          the limit is the browser&apos;s — about {fmtSize(inv.cap)} per site, all
          keys together. the cloud copy is separate and not capped by this.
        </div>

        <div className="storage-list">
          {top.map((r) => (
            <div className="storage-row" key={r.key}>
              <span className="storage-key">{r.key.replace("tasksh.", "")}</span>
              <span className="storage-size">{fmtSize(r.bytes)}</span>
            </div>
          ))}
          {rest > 0 && <div className="storage-more">+{rest} smaller keys</div>}
        </div>

        <div className="storage-note storage-depth">
          <span className="storage-depth-label">
            {cloudOn ? "in every backup" : "would be backed up"}
          </span>
          {" "}{backupDepthLine(deep)}
        </div>
      </div>
    </>
  );
}

/** v84: what the last restore actually did.
 *
 *  The restore reloads the page, so it cannot report into its own screen --
 *  it leaves a note in sessionStorage and this reads it on the next mount.
 *  Without this card a restore that came back empty looks identical to one
 *  that came back complete. */
function RestoreReportRow() {
  const [rep, setRep] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("tasksh.restored.v1") || "null"); } catch { return null; }
  });
  if (!rep) return null;
  const d = rep.depth || {};
  return (
    <>
      <div className="section-header"><span>LAST-RESTORE</span></div>
      <div className="note-card update-card storage-card">
        <div className="note-head">
          <span className="note-prompt">~/restore</span>
          <span className="note-when">{fmtAgo(rep.at, Date.now())}</span>
        </div>
        <pre className="note-body">
          {rep.keys} keys written{"  ·  "}
          {rep.bad ? `${rep.bad} did not stick` : "all verified"}
        </pre>
        <div className="storage-note">{backupDepthLine(d)}</div>
        <div className="note-actions">
          <button className="note-btn" onClick={() => { sound.click(); setRep(null); try { sessionStorage.removeItem("tasksh.restored.v1"); } catch {} }}>dismiss</button>
        </div>
      </div>
    </>
  );
}

function VaultView({ penaltyCtl }) {
  const cloudOn = !!readCloudConfig();
  return (
    <div className="task-list vault-scroll">
      <CloudBackupRow />
      <RestoreReportRow />
      <StorageRow cloudOn={cloudOn} />
      <PenaltyRow penaltyCtl={penaltyCtl} />
      <AppUpdateRow />
      <UpdateLogRow />
      <LastCrashRow />
      <SoundRow />
      <StoreRow />
      <pre className="cap-note">
        habits, projects and notes moved out of here in v44. habits live on
        the quest tab; notes are on today. nothing was ever deleted.
      </pre>
    </div>
  );
}

export { STORAGE_CAP_BYTES, STORAGE_KEY_NOTES, VaultNotesSection, VaultView, seedNotes, seedProjects, seedVaultHabits };
