import React, { useState, useMemo, useRef, useEffect } from "react";
import { formatDuration, getISTDateLabel, getISTDateString, last7Days, makeId, minutesToInputValue, minutesToLabel, streakFreezeInfo, timeToMinutes } from "./core.jsx";
import { DURATION_PRESETS, linkBridge, linkUIBridge, refOf } from "./links.jsx";
import { petBus } from "./pet.jsx";
import { sound } from "./sound.jsx";
import { DayTimeline } from "./charts.jsx";
import { useFlash, useISTClock, useRoutineStatus } from "./chrome.jsx";
import { presetRoutinesFrom } from "./questModel.jsx";
import { cardStateVars } from "./quest.jsx";


// compact 7-day dot strip, oldest -> newest (today last)

function RoutineRow({ routine, status, index, total = 1, nowMinutes = 0, onDelete, onToggleToday, onSave }) {
  const startMin = timeToMinutes(routine.time);
  const endMin = startMin + routine.duration;
  const progressPct = routine.duration > 0
    ? Math.max(0, Math.min(100, ((nowMinutes - startMin) / routine.duration) * 100))
    : 0;
  const { streak, freezeUsed } = streakFreezeInfo(routine.history);
  const doneToday = (routine.history || []).includes(getISTDateString(0));

  /** v55: the last seven days as seven dots.
   *
   *  A streak number says "12" and tells you nothing about the shape of the
   *  week; seven dots tell you instantly whether you are steady or whether
   *  you did six days and stopped. Oldest on the left, today on the right,
   *  which is the direction a week is read in. */
  const week = useMemo(() => last7Days(routine.history), [routine.history]);

  const [dragX, setDragX] = useState(0);
  const draggingRef = useRef(false);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const axisRef = useRef(null); // 'x' | 'y' | null (undecided)
  const movedRef = useRef(false);
  const [removing, setRemoving] = useState(false);
  const [justDone, setJustDone] = useState(false);
  const exitTimer = useRef(null);
  // swipe-to-delete defers onDelete for the exit animation; drop the timer if
  // this row unmounts first so it can't fire against a stale id
  useEffect(() => () => { if (exitTimer.current) clearTimeout(exitTimer.current); }, []);

  const [editing, setEditing] = useState(false);
  const [eLabel, setELabel] = useState(routine.label);
  const [eTime, setETime] = useState(routine.time);
  const [eDuration, setEDuration] = useState(routine.duration);
  const [eAlts, setEAlts] = useState(routine.alternatives || []);

  const openEdit = () => {
    setELabel(routine.label);
    setETime(routine.time);
    setEDuration(routine.duration);
    setEAlts(routine.alternatives || []);
    setEditing(true);
  };

  const saveEdit = () => {
    const text = eLabel.trim();
    if (!text) return;
    onSave(routine.id, {
      label: text,
      time: eTime || routine.time,
      duration: Math.max(5, +eDuration || routine.duration),
      alternatives: eAlts.map((a) => a.trim()).filter(Boolean),
    });
    setEditing(false);
  };

  const onPointerDown = (e) => {
    if (editing) return;
    draggingRef.current = true;
    movedRef.current = false;
    axisRef.current = null;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
  };
  const onPointerMove = (e) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;

    if (axisRef.current === null) {
      // not enough movement yet to tell whether this is a scroll or a swipe
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      axisRef.current = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (axisRef.current === "y") {
        // vertical gesture - this is a scroll, not a swipe. back off completely
        // and let the browser handle it natively.
        draggingRef.current = false;
        return;
      }
    }

    if (axisRef.current !== "x") return;
    if (Math.abs(dx) > 4) movedRef.current = true;
    // v73: only the completing direction moves. Dragging left does nothing at
    // all -- the skip/delete gesture is gone, so a wrong swipe can never lose
    // a routine or mark a day off by accident.
    setDragX(Math.max(0, Math.min(140, dx)));
  };
  const finishDrag = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (dragX >= 70 && !doneToday) {
      // the same rule the mark button uses: complete, never toggle off, so a
      // swipe cannot un-complete a day you already did
      onToggleToday(routine.id);
      setJustDone(true);
      setTimeout(() => setJustDone(false), 900);
      setDragX(0);
      return;
    }
    setDragX(0);
    if (!movedRef.current) openEdit();
  };

  return (
    <div
      className={`routine-row-wrap ${removing ? "removing" : ""}`}
      style={{ animationDelay: `${index * 35}ms` }}
    >
      {/* v73: the reveal behind the row. It used to be a delete cross for the
          swipe-left gesture; it is now the tick for swipe-right to complete. */}
      <div className={`routine-done-bg ${dragX > 30 ? "show" : ""} ${dragX >= 70 ? "armed" : ""}`} aria-hidden="true">
        {doneToday ? "done today" : dragX >= 70 ? "release to complete" : "swipe to complete"}
      </div>
      <div
        className={`routine-row ${status} edge ${justDone ? "just-done" : ""}`}
        style={{
          transform: `translateX(${dragX}px)`,
          transition: draggingRef.current ? "none" : "transform 220ms cubic-bezier(.65,0,.35,1)",
          ...cardStateVars(doneToday ? "done" : null),
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerLeave={finishDrag}
        onPointerCancel={finishDrag}
      >
        <div className="routine-line">
          <span className={`routine-node ${doneToday ? "quest-done" : ""}`} />
        </div>

        {editing ? (
          <div className="routine-edit" onPointerDown={(e) => e.stopPropagation()}>
            <input
              className="edit-label"
              value={eLabel}
              onChange={(e) => setELabel(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveEdit()}
              autoFocus
            />
            <div className="edit-row">
              <input
                type="time"
                className="time-input"
                value={eTime}
                onChange={(e) => setETime(e.target.value)}
              />
              <input
                type="number"
                min="5"
                step="5"
                className="duration-input"
                value={eDuration}
                onChange={(e) => setEDuration(e.target.value)}
              />
              <span className="edit-unit">min</span>
            </div>
            <div className="alt-composer">
              <span className="alt-composer-hint">optional: other things you could do instead</span>
              {eAlts.map((a, i) => (
                <div className="alt-composer-row" key={i}>
                  <input
                    type="text"
                    placeholder={`alternative ${i + 1}`}
                    value={a}
                    onChange={(e) => {
                      const next = [...eAlts];
                      next[i] = e.target.value;
                      setEAlts(next);
                    }}
                    onKeyDown={(e) => e.key === "Enter" && saveEdit()}
                  />
                  <button
                    type="button"
                    className="alt-remove-btn"
                    onClick={() => setEAlts(eAlts.filter((_, j) => j !== i))}
                    aria-label="Remove alternative"
                  >
                    ×
                  </button>
                </div>
              ))}
              <button type="button" className="alt-add-btn" onClick={() => setEAlts([...eAlts, ""])}>
                + another option
              </button>
            </div>
            <div className="edit-actions">
              <button className="edit-cancel" onClick={() => setEditing(false)}>cancel</button>
              <button className="edit-save" onClick={saveEdit}>save</button>
            </div>
          </div>
        ) : (
          <div className="routine-main">
            <div className="routine-top">
              <span className="routine-time">{minutesToLabel(startMin)}</span>
              {status === "current" && <span className="live-tag">NOW</span>}
              {streak > 0 && (
                <span className="streak-tag">
                  🔥{streak}
                  {freezeUsed && <span className="freeze-tag" title="a missed day was covered by a streak freeze">❄️</span>}
                </span>
              )}
            </div>
            <span className="routine-label">{routine.label}</span>
            {routine.alternatives && routine.alternatives.length > 0 && (
              <span className="routine-alts">or: {routine.alternatives.join(" · ")}</span>
            )}
            <span className="routine-span">
              {minutesToLabel(startMin)} – {minutesToLabel(endMin)} · {formatDuration(routine.duration)}
            </span>

            {/* v55: the week, at a glance. Seven dots cost one line and say
                more than the streak number above them. */}
            <div className="routine-week" aria-label={`${week.filter((w) => w.on).length} of the last 7 days`}>
              {week.map((w) => (
                <span
                  key={w.d}
                  className={`rw-dot ${w.on ? "on" : ""} ${w.today ? "today" : ""}`}
                  title={w.d}
                />
              ))}
              <span className="rw-count">{week.filter((w) => w.on).length}/7</span>
            </div>

            {/* only the routine you are actually inside gets a progress bar --
                a row of full/empty bars on every card is decoration, not data */}
            {status === "current" && (
              <div className="routine-progress">
                <span className="rp-fill" style={{ width: `${Math.round(progressPct)}%` }} />
              </div>
            )}
          </div>
        )}

        {!editing && (
          <button
            className="link-btn routine-link"
            onClick={(e) => { e.stopPropagation(); linkUIBridge.open(refOf("routine", routine.id)); sound.click(); }}
            aria-label="Links"
            title="Link to other items"
          >
            <svg viewBox="0 0 24 24" width="12" height="12">
              <path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              <path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            </svg>
          </button>
        )}

      </div>
    </div>
  );
}

// aggregate completion % across all routines, last 7 IST days

function RoutinesView({ routines, setRoutines, presetCtl }) {
  const ist = useISTClock();
  const nowMinutes = ist.hour * 60 + ist.minute;
  const { sorted, currentId, nextId } = useRoutineStatus(routines, nowMinutes);
  const current = sorted.find((r) => r.id === currentId);
  const next = sorted.find((r) => r.id === nextId);

  const [label, setLabel] = useState("");
  const [time, setTime] = useState(() => minutesToInputValue(nowMinutes));
  const [duration, setDuration] = useState(30);
  const [flash, triggerFlash] = useFlash();
  const [alts, setAlts] = useState([]);
  const [showAlts, setShowAlts] = useState(false);

  const addRoutine = () => {
    const text = label.trim();
    if (!text) {
      triggerFlash();
      sound.error();
      return;
    }
    const finalTime = time || minutesToInputValue(nowMinutes);
    const alternatives = alts.map((a) => a.trim()).filter(Boolean);
    setRoutines((prev) => [
      ...prev,
      { id: makeId(), time: finalTime, label: text, duration: Math.max(5, +duration || 30), history: [], alternatives },
    ]);
    setLabel("");
    setTime(minutesToInputValue(nowMinutes));
    setDuration(30);
    setAlts([]);
    setShowAlts(false);
    sound.click();
  };

  const deleteRoutine = (id) => { setRoutines((prev) => prev.filter((r) => r.id !== id)); sound.delete(); };

  // ---- v73: presets ----
  const { presets, activeId } = presetCtl;
  const [ask, setAsk] = useState(false);          // the copy-or-scratch question
  const [newName, setNewName] = useState("");
  const [confirmApply, setConfirmApply] = useState(null);

  const createPreset = (mode) => {
    const name = newName.trim() || (mode === "copy" ? "copied" : "empty");
    const list = mode === "copy" ? presetRoutinesFrom(routines, makeId) : [];
    presetCtl.create(name, list);
    setAsk(false);
    setNewName("");
    sound.success();
  };

  const toggleToday = (id) => {
    const today = getISTDateString(0);
    const willBeDone = !(routines.find((r) => r.id === id)?.history || []).includes(today);
    setRoutines((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const has = (r.history || []).includes(today);
        const history = has ? r.history.filter((d) => d !== today) : [...(r.history || []), today];
        return { ...r, history: history.slice(-60) };
      })
    );
    linkBridge.propagate("routine", id, willBeDone);
    if (willBeDone) { sound.check(); petBus.emit("routineDone"); } else { sound.untick(); }
  };

  const saveRoutine = (id, patch) =>
    setRoutines((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const currentEnd = current ? timeToMinutes(current.time) + current.duration : 0;
  const untilNext = next
    ? ((timeToMinutes(next.time) - nowMinutes + 1440) % 1440) || 1440
    : 0;

  const todayStr = getISTDateString(0);
  const doneToday = sorted.filter((r) => (r.history || []).includes(todayStr)).length;

  return (
    <div className="task-list routine-list">
      {/* ---- v73: presets ------------------------------------------------
          Winter is a different set of times for the same life, so a preset is
          the whole list, saved under a name. Creating one asks the question
          outright: copy what you have, or start from an empty sheet. */}
      <div className="section-header"><span>PRESETS</span></div>
      <div className="preset-box">
        {presets.length === 0 && (
          <div className="preset-empty">no presets yet — save this list as one for winter</div>
        )}
        {presets.map((p) => (
          <div className={`preset-row ${activeId === p.id ? "active" : ""}`} key={p.id}>
            <div className="preset-main">
              <span className="preset-name">{p.name}</span>
              <span className="preset-meta">
                {p.routines.length} routine{p.routines.length === 1 ? "" : "s"}
                {activeId === p.id ? " · active" : ""}
              </span>
            </div>
            {confirmApply === p.id ? (
              <div className="preset-confirm">
                <span className="preset-warn">replace your {routines.length} routines?</span>
                <button className="preset-btn danger" onClick={() => { presetCtl.apply(p.id); setConfirmApply(null); sound.success(); }}>
                  yes, apply
                </button>
                <button className="preset-btn" onClick={() => setConfirmApply(null)}>cancel</button>
              </div>
            ) : (
              <div className="preset-actions">
                <button className="preset-btn" onClick={() => { setConfirmApply(p.id); sound.click(); }}>
                  apply
                </button>
                <button
                  className="preset-btn"
                  title="overwrite this preset with the routines you have now"
                  onClick={() => { presetCtl.updateFromCurrent(p.id, routines, makeId); sound.success(); }}
                >update</button>
                <button
                  className="preset-btn danger"
                  onClick={() => { presetCtl.remove(p.id); sound.delete(); }}
                  aria-label={`delete ${p.name}`}
                >×</button>
              </div>
            )}
          </div>
        ))}

        {ask ? (
          <div className="preset-ask">
            <input
              className="preset-name-input"
              placeholder="preset name (winter, summer…)"
              value={newName}
              maxLength={24}
              onChange={(e) => setNewName(e.target.value)}
            />
            <div className="preset-ask-q">start from what?</div>
            <div className="preset-ask-actions">
              <button className="preset-btn save" onClick={() => createPreset("copy")}>
                copy my {routines.length} routines
              </button>
              <button className="preset-btn" onClick={() => createPreset("scratch")}>
                start from scratch
              </button>
              <button className="preset-btn" onClick={() => { setAsk(false); setNewName(""); }}>cancel</button>
            </div>
            <div className="preset-hint">
              copying keeps the times you have and drops the history, so a new
              season starts with a clean streak
            </div>
          </div>
        ) : (
          <button className="preset-new" onClick={() => { setAsk(true); sound.open(); }}>
            + new preset
          </button>
        )}
      </div>

      <div className="hero-card">
        <div className="hero-clock-row">
          <span className="hero-clock">
            {String(ist.hour % 12 === 0 ? 12 : ist.hour % 12).padStart(2, "0")}:
            {String(ist.minute).padStart(2, "0")}
            <span className="hero-sec">:{String(ist.second).padStart(2, "0")}</span>
            <span className="hero-ampm">{ist.hour < 12 ? "AM" : "PM"}</span>
          </span>
          <span className="hero-tz">IST · INDIA</span>
        </div>
        <span className="hero-date">{getISTDateLabel()}</span>

        <div className="hero-divider" />

        {current ? (
          <div className="hero-current">
            <span className="hero-label">CURRENT ROUTINE</span>
            <div className="hero-current-name">
              <span className="pulse-dot" />
              {current.label}
            </div>
            <span className="hero-sub">
              until {minutesToLabel(currentEnd)} · next: {next?.label} in {formatDuration(untilNext)}
            </span>
          </div>
        ) : (
          <span className="hero-sub">no routines yet</span>
        )}
      </div>

      <DayTimeline routines={sorted} nowMinutes={nowMinutes} doneToday={doneToday}
                   onToggleToday={toggleToday} />

      <div className={`composer ${flash ? "shake" : ""}`}>
        <input
          type="text"
          placeholder="new routine..."
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addRoutine()}
        />
        <input
          type="time"
          className="time-input"
          value={time}
          onChange={(e) => setTime(e.target.value)}
        />
        <button
          type="button"
          className={`alt-toggle-btn ${showAlts ? "active" : ""}`}
          onClick={() => setShowAlts((v) => !v)}
          aria-label="Add optional alternatives for this slot"
          title="Add optional alternatives for this slot"
        >
          or
        </button>
        <button className="add-btn" onClick={addRoutine} aria-label="Add routine">
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {showAlts && (
        <div className="alt-composer">
          <span className="alt-composer-hint">optional: other things you could do in this slot instead</span>
          {alts.map((a, i) => (
            <div className="alt-composer-row" key={i}>
              <input
                type="text"
                placeholder={`alternative ${i + 1}, e.g. "Drawing"`}
                value={a}
                onChange={(e) => {
                  const next = [...alts];
                  next[i] = e.target.value;
                  setAlts(next);
                }}
                onKeyDown={(e) => e.key === "Enter" && addRoutine()}
              />
              <button
                type="button"
                className="alt-remove-btn"
                onClick={() => setAlts(alts.filter((_, j) => j !== i))}
                aria-label="Remove alternative"
              >
                ×
              </button>
            </div>
          ))}
          <button type="button" className="alt-add-btn" onClick={() => setAlts([...alts, ""])}>
            + another option
          </button>
        </div>
      )}

      <div className="duration-chips">
        {DURATION_PRESETS.map((d) => (
          <button key={d} className={duration === d ? "active" : ""} onClick={() => setDuration(d)}>
            {formatDuration(d)}
          </button>
        ))}
        <input
          type="number"
          min="5"
          step="5"
          className="duration-custom"
          value={duration}
          onChange={(e) => setDuration(+e.target.value || 5)}
        />
      </div>

      {sorted.length === 0 ? (
        <div className="empty-state">
          <div className="glyph">{"{ }"}</div>
          <div className="msg">no quests yet — add your first routine</div>
        </div>
      ) : (
        sorted.map((r, i) => (
          <RoutineRow
            key={r.id}
            routine={r}
            index={i}
            total={sorted.length}
            status={r.id === currentId ? "current" : r.id === nextId ? "next" : "idle"}
            nowMinutes={nowMinutes}
            onDelete={deleteRoutine}
            onToggleToday={toggleToday}
            onSave={saveRoutine}
          />
        ))
      )}

    </div>
  );
}

export { RoutinesView };
