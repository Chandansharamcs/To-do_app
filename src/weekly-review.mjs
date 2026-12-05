// Seven rolling IST calendar days, supplied by the app's shared clock.
export function weeklySummary(dates, inventory = [], routines = []) {
  const days = new Set(dates);
  const count = (history) => new Set((Array.isArray(history) ? history : []).filter(d => days.has(d))).size;
  const tasks = (Array.isArray(inventory) ? inventory : []).reduce((sum, item) => sum + count(item?.history), 0);
  const list = Array.isArray(routines) ? routines : [];
  const routineMarks = list.reduce((sum, item) => sum + count(item?.history), 0);
  const possible = list.length * days.size;
  return { tasks, routineMarks, possible, consistency: possible ? Math.round(100 * routineMarks / possible) : null };
}
