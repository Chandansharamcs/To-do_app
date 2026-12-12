import React, { useMemo, useEffect, useState } from "react";
import { sound } from "./sound.jsx";
import { useReminders } from "./remindersState.jsx";
import { readShopProtected } from "./reviewData.mjs";
import { buildBrief } from "./lib/brief.mjs";
import { readJSON } from "./lib/store.mjs";
import { STORAGE_KEY_SHOP } from "./lib/shop.mjs";
import { fmt12, istParts } from "./lib/ist.mjs";

const fmtWhen = (ms) => {
  const p = istParts(ms), now = istParts(Date.now());
  const hhmm = `${String(p.h).padStart(2, "0")}:${String(p.m).padStart(2, "0")}`;
  return `${p.date === now.date ? "today" : p.date.slice(5)} ${fmt12(hhmm)}`;
};

/** v94: one glance at what needs you. Pure logic is src/lib/brief.mjs. */
function TodayBrief({ inventory, setInventory, routines, coins, setTab }) {
  const [reminders] = useReminders();
  const [tick, setTick] = useState(0);
  useEffect(() => { const i = setInterval(() => setTick((t) => t + 1), 60000); return () => clearInterval(i); }, []);
  const b = useMemo(() => {
    const shop = readJSON(STORAGE_KEY_SHOP, null) || {};
    return buildBrief({ inventory, routines, reminders, freezes: shop.freezes || 0, protectedDays: readShopProtected(), nowMs: Date.now() });
  }, [inventory, routines, reminders, tick]);

  const finish = (id) => { setInventory((prev) => prev.map((t) => (t.id === id ? { ...t, doneDue: true } : t))); sound.success(); };
  const nothing = !b.overdue.length && !b.dueToday.length && !b.soon.length && !b.atRisk.length && !b.nextReminder;
  if (nothing) return null;
  const Row = ({ t, cls }) => (
    <li className={`brief-row ${cls}`}>
      <button type="button" className="brief-check" aria-label={`mark ${t.text} done`} onClick={() => finish(t.id)}>○</button>
      <span className="brief-text">{t.text}</span>
      <span className="brief-when">{t.due === b.today ? (t.time ? fmt12(t.time) : "today") : t.due.slice(5)}</span>
    </li>
  );
  return (
    <section className="rv-card brief" aria-label="today brief">
      <h4>needs you</h4>
      {b.atRisk.length > 0 && (
        <div className="brief-risk" role="status">
          {b.atRisk.slice(0, 2).map((r) => (
            <span key={r.id}>🔥 {r.label}: {r.streak}-day streak ends in {r.hoursLeft}h</span>
          ))}
          <button type="button" className="rem-btn" onClick={() => window.dispatchEvent(new CustomEvent("tasksh-open-tool", { detail: "shop" }))}>
            {b.canFreeze ? `${b.freezes} freeze${b.freezes > 1 ? "s" : ""} held, auto-covers` : "buy a freeze"}
          </button>
        </div>
      )}
      <ul className="brief-list">
        {b.overdue.map((t) => <Row key={t.id} t={t} cls="over" />)}
        {b.dueToday.map((t) => <Row key={t.id} t={t} cls="today" />)}
        {b.soon.map((t) => <Row key={t.id} t={t} cls="soon" />)}
      </ul>
      {b.nextReminder && (
        <button type="button" className="brief-rem" onClick={() => window.dispatchEvent(new CustomEvent("tasksh-open-tool", { detail: "reminders" }))}>
          ⏰ next: {b.nextReminder.title} · {fmtWhen(b.nextReminder.ms)}
        </button>
      )}
    </section>
  );
}
export { TodayBrief };
