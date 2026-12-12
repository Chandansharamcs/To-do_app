// Streak maths, date-parameterised so it is testable and so the shop can ask
// "what would this streak have been on that morning?".
//
// Rules (unchanged from the original streakFreezeInfo, plus one):
//   * a streak counts consecutive IST days present in `history`, anchored at
//     today if it is done, else yesterday (today is allowed to be pending);
//   * ONE missed day inside a streak is bridged for free, and the free bridge
//     regenerates after 7 more completed days;
//   * NEW: days in `protectedDays` (bought with a shop freeze) are bridged
//     without costing the free bridge and without counting toward the streak.
//     A protected yesterday also keeps a streak alive when today is pending.
import { addDays } from "./ist.mjs";

export function streakInfo(history, todayStr, protectedDays = []) {
  if (!history || history.length === 0) return { streak: 0, freezeUsed: false };
  const set = new Set(history);
  const prot = new Set(protectedDays);
  const dayAt = (o) => addDays(todayStr, o);

  let anchor;
  if (set.has(dayAt(0))) anchor = 0;
  else if (set.has(dayAt(-1))) anchor = -1;
  else if (prot.has(dayAt(-1)) || (prot.has(dayAt(0)) && set.has(dayAt(-1)))) anchor = -1;
  else return { streak: 0, freezeUsed: false };

  let streak = 0, offset = anchor, daysSinceFreeze = 0, freezeAvailable = true, freezeUsed = false, guard = 0;
  while (guard++ < 4000) {
    const d = dayAt(offset);
    if (set.has(d)) {
      streak++; daysSinceFreeze++;
      if (!freezeAvailable && daysSinceFreeze >= 7) { freezeAvailable = true; daysSinceFreeze = 0; }
      offset -= 1;
    } else if (prot.has(d)) {
      offset -= 1;                       // paid-for gap: free of charge to the streak
    } else if (freezeAvailable) {
      freezeAvailable = false; daysSinceFreeze = 0; freezeUsed = true; offset -= 1;
    } else break;
  }
  return { streak: anchor === -1 && streak === 0 ? 0 : streak, freezeUsed };
}
