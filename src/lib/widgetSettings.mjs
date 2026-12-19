// App-wide Android widget preferences. Only the view is saved here; the skin
// uses the existing shop ownership/equipment system.
import { addDays } from './ist.mjs';
import { streakInfo } from './streak.mjs';
export const WIDGET_SETTINGS_KEY = 'tasksh.widget.settings.v1';
export const WIDGET_SETTINGS_EVENT = 'tasksh-widget-settings';
export const WIDGET_VIEWS = [
  ['routines', 'routines & quests'], ['clock', 'time & date'],
  ['streak', 'current streak'], ['calendar', '7-day activity calendar'],
  ['stats', 'level & daily stats'],
];
export function cleanWidgetSettings(raw) {
  return { view: WIDGET_VIEWS.some(([id]) => id === raw?.view) ? raw.view : 'routines' };
}
// Activity means at least one routine, quest or daily-task completion. It is
// deliberately not described as a streak: the streak uses the existing rules.
export function widgetSummary({ routines = [], habits = [], inventory = [], today, totalXP = 0, level = 1, protectedDays = [] }) {
  const histories = [
    ...routines.map(r => Array.isArray(r.history) ? r.history : []),
    ...habits.map(h => (Array.isArray(h.history) ? h.history : []).map(e => typeof e === 'string' ? e : e?.t === 'done' ? e.d : null).filter(Boolean)),
    ...inventory.map(t => Array.isArray(t.history) ? t.history : []),
  ];
  const activity = new Set(histories.flat().filter(d => typeof d === 'string'));
  const days = Array.from({length: 7}, (_, i) => { const date = addDays(today, i - 6); return {date, done: activity.has(date)}; });
  return { level, totalXP, bestStreak: Math.max(0, ...histories.map(h => streakInfo(h, today, protectedDays).streak)), days };
}
