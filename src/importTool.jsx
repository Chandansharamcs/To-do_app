import React, { useMemo, useState } from "react";
import { sound } from "./sound.jsx";
import { makeId } from "./core.jsx";
import { parseImport } from "./lib/importers.mjs";

// IMPORT (v94): paste or pick a file from Todoist (CSV), Google Tasks (Takeout JSON) or any list.
function ImportTool({ setInventory }) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const r = useMemo(() => parseImport(text), [text]);
  const readFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { setMsg("that file is over 2 MB"); return; }
    setText(await f.text()); setMsg("");
  };
  const go = () => {
    if (!r.items.length || !setInventory) return;
    setInventory((prev) => {
      const have = new Set(prev.map((t) => String(t.text).toLowerCase()));
      const fresh = r.items.filter((i) => !have.has(i.text.toLowerCase())).map((i) => ({ id: makeId(), text: i.text, diff: "mid", tags: [], history: [], ...(i.due ? { due: i.due } : {}), ...(i.dueTime ? { dueTime: i.dueTime } : {}) }));
      setMsg(`imported ${fresh.length}${fresh.length < r.items.length ? `, ${r.items.length - fresh.length} already there` : ""}`);
      return [...prev, ...fresh];
    });
    sound.success(); setText("");
  };
  return (
    <div className="rem-wrap" role="region" aria-label="import tasks">
      <div className="shop-hint">paste tasks, or pick a Todoist CSV / Google Tasks JSON / text file. They land on your tasks tab.</div>
      <textarea className="imp-text" rows={6} value={text} onChange={(e) => setText(e.target.value)} aria-label="tasks to import" placeholder={"call mum 2026-12-20\npay rent\n..."} />
      <div className="goal-actions">
        <label className="rem-btn">pick file<input type="file" accept=".csv,.json,.txt,text/*,application/json" onChange={readFile} hidden /></label>
        <button type="button" className="rem-btn" disabled={!r.items.length} onClick={go}>{r.items.length ? `import ${r.items.length}` : "import"}</button>
      </div>
      {r.items.length > 0 && <div className="shop-hint" role="status">{r.format} · {r.items.length} task{r.items.length > 1 ? "s" : ""}{r.items.filter((i) => i.due).length ? ` · ${r.items.filter((i) => i.due).length} with dates` : ""}</div>}
      {msg && <div className="shop-hint" role="status">{msg}</div>}
    </div>
  );
}
export { ImportTool };
