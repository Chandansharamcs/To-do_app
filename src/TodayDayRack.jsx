import React from "react";

/** The day, as ticks.
 *
 *  One pip per thing that was actually scheduled today -- every routine that
 *  has not been and gone, plus the three drawn quests. Filled means done.
 *  The landing tab could say what was happening now and what was open, but it
 *  could not answer "how much of today is left", which is the only question
 *  worth asking at 18:30. The pips are discrete rather than a smooth bar
 *  because the count is small and exact: 3 of 9, not 34%.
 */
export default function TodayDayRack({ items }) {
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

