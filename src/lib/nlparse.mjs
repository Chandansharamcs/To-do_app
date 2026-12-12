// Natural-language quick add. Offline, deterministic, no AI call.
//   "gym tomorrow 6pm !high"        -> { text:"gym", due:"2026-12-12", time:"18:00", priority:"high" }
//   "call mum on friday"            -> { text:"call mum", due:<next friday> }
//   "water plants in 3 days"        -> { due: today+3 }
// Anything it cannot place stays in the text: a wrong guess looks decided.
import { istParts, addDays, dowOf, DOW_NAMES, hhmm, parseDate } from "./ist.mjs";

const DAY_WORDS = {
  sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, weds: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6,
};
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
  january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };

const clean = (s) => s.replace(/\s{2,}/g, " ").replace(/\s+([,.;])/g, "$1").trim();

/** Pulls a clock time out of free text. Returns { time:"HH:MM", rest } or null. */
export function extractTime(text) {
  let m;
  if ((m = /\b(?:at\s+)?(noon|midday)\b/i.exec(text))) return { time: "12:00", rest: clean(text.replace(m[0], " ")) };
  if ((m = /\b(?:at\s+)?midnight\b/i.exec(text))) return { time: "00:00", rest: clean(text.replace(m[0], " ")) };
  if ((m = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)(?![a-z])/i.exec(text))) {
    let h = +m[1]; const mi = +(m[2] || 0); const pm = /p/i.test(m[3]);
    if (h >= 1 && h <= 12 && mi < 60) { h = (h % 12) + (pm ? 12 : 0); return { time: hhmm(h, mi), rest: clean(text.replace(m[0], " ")) }; }
  }
  if ((m = /\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/.exec(text))) return { time: hhmm(+m[1], +m[2]), rest: clean(text.replace(m[0], " ")) };
  if ((m = /\bat\s+([1-9]|1[0-2])\b(?!\s*(?:days?|hours?|mins?|minutes?))/i.exec(text))) {
    // bare "at 7": assume the next sensible hour is daytime
    const h = +m[1]; return { time: hhmm(h < 7 ? h + 12 : h, 0), rest: clean(text.replace(m[0], " ")) };
  }
  return null;
}

/** "mon wed fri", "weekdays", "every day", "weekends" -> { days:[…], rest } or null */
export function extractDays(text) {
  let m;
  if ((m = /\b(?:every\s*day|daily|everyday)\b/i.exec(text))) return { days: [0, 1, 2, 3, 4, 5, 6], rest: clean(text.replace(m[0], " ")) };
  if ((m = /\b(?:on\s+)?(?:weekdays|every\s+weekday)\b/i.exec(text))) return { days: [1, 2, 3, 4, 5], rest: clean(text.replace(m[0], " ")) };
  if ((m = /\b(?:on\s+)?(?:weekends?|every\s+weekend)\b/i.exec(text))) return { days: [0, 6], rest: clean(text.replace(m[0], " ")) };
  const re = /\b(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:s|nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)\b/gi;
  const found = []; let rest = text;
  const hits = [...text.matchAll(re)];
  if (!hits.length) return null;
  for (const h of hits) found.push(DAY_WORDS[h[1].toLowerCase()]);
  rest = text.replace(/\b(?:every|on|each)\s+(?=(?:sun|mon|tue|wed|thu|fri|sat))/gi, " ").replace(re, " ").replace(/\b(?:and|,|&)\b/gi, " ");
  return { days: [...new Set(found)].sort(), rest: clean(rest) };
}

/** A calendar date phrase -> { date, rest } or null. `today` is "YYYY-MM-DD" in IST. */
export function extractDate(text, today) {
  let m;
  if ((m = /\b(\d{4}-\d{2}-\d{2})\b/.exec(text)) && parseDate(m[1])) return { date: m[1], rest: clean(text.replace(m[0], " ")) };
  if ((m = /\b(?:day after tomorrow)\b/i.exec(text))) return { date: addDays(today, 2), rest: clean(text.replace(m[0], " ")) };
  if ((m = /\b(tomorrow|tmrw|tmr)\b/i.exec(text))) return { date: addDays(today, 1), rest: clean(text.replace(m[0], " ")) };
  if ((m = /\b(today|tonight)\b/i.exec(text))) return { date: today, rest: clean(text.replace(m[0], " ")), tonight: /tonight/i.test(m[1]) };
  if ((m = /\bin\s+(\d{1,3})\s*(day|days|week|weeks)\b/i.exec(text))) {
    const n = +m[1] * (/week/i.test(m[2]) ? 7 : 1); return { date: addDays(today, n), rest: clean(text.replace(m[0], " ")) };
  }
  if ((m = /\bnext\s+week\b/i.exec(text))) return { date: addDays(today, 7), rest: clean(text.replace(m[0], " ")) };
  if ((m = /\b(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i.exec(text))
   || (m = /\b(?:on\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i.exec(text))) {
    const [a, b] = [m[1], m[2]]; const day = +(/\d/.test(a) ? a : b); const mon = MONTHS[(/\d/.test(a) ? b : a).toLowerCase()];
    const y = +today.slice(0, 4);
    let cand = `${y}-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (!parseDate(cand)) return null;
    if (cand < today) cand = `${y + 1}-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (parseDate(cand)) return { date: cand, rest: clean(text.replace(m[0], " ")) };
  }
  if ((m = /\b(?:on\s+|next\s+|this\s+)?(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:s|nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)\b/i.exec(text))) {
    const want = DAY_WORDS[m[1].toLowerCase()]; const have = dowOf(today);
    let delta = (want - have + 7) % 7; if (delta === 0) delta = 7;
    if (/\bnext\s/i.test(m[0]) && delta < 7) delta += 0; // "next fri" = the coming friday
    return { date: addDays(today, delta), rest: clean(text.replace(m[0], " ")) };
  }
  return null;
}

/** Full task parse. `nowMs` is real time; everything is interpreted in IST. */
export function parseQuickAdd(input, nowMs) {
  let text = String(input || "").trim();
  const today = istParts(nowMs).date;
  const out = { text: "", priority: null, due: null, time: null, tags: [] };
  let m;
  // priority markers
  if ((m = /(?:^|\s)(!{3}|!high|!h|p1|!urgent|urgent|asap)(?=\s|$)/i.exec(text))) { out.priority = "high"; text = clean(text.replace(m[0], " ")); }
  else if ((m = /(?:^|\s)(!{2}|!mid|!m|p2)(?=\s|$)/i.exec(text))) { out.priority = "mid"; text = clean(text.replace(m[0], " ")); }
  else if ((m = /(?:^|\s)(!low|!l|p3)(?=\s|$)/i.exec(text))) { out.priority = "low"; text = clean(text.replace(m[0], " ")); }
  // #tags
  text = text.replace(/(?:^|\s)#([a-z][\w-]{0,20})(?=\s|$)/gi, (_, t) => { out.tags.push(t.toLowerCase()); return " "; });
  text = clean(text);
  const d = extractDate(text, today);
  if (d) { out.due = d.date; text = d.rest; if (d.tonight) out.time = "20:00"; }
  const tm = extractTime(text);
  if (tm) { out.time = tm.time; text = tm.rest; if (!out.due) out.due = today; }
  out.text = clean(text.replace(/\b(?:by|on|at|due)\s*$/i, "")) || String(input || "").trim();
  return out;
}

/** Reminder quick-add: "stretch every mon wed fri at 6pm" -> a draft for the form. */
export function parseQuickReminder(input, nowMs) {
  let text = String(input || "").trim();
  const today = istParts(nowMs).date;
  const draft = { title: "", time: "", mode: "once", days: [], date: "", dom: 0 };
  const tm = extractTime(text); if (tm) { draft.time = tm.time; text = tm.rest; }
  const dy = extractDays(text);
  if (dy) { draft.mode = "days"; draft.days = dy.days; text = dy.rest; }
  else {
    const dt = extractDate(text, today);
    if (dt) { draft.date = dt.date; text = dt.rest; }
  }
  const mm = /\b(?:on the |on )?(\d{1,2})(?:st|nd|rd|th)?\s+of\s+(?:every|each)\s+month\b|\bmonthly\s+on\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\b/i.exec(text);
  if (mm) { draft.mode = "monthly"; draft.dom = +(mm[1] || mm[2]); text = clean(text.replace(mm[0], " ")); }
  if (draft.mode === "once" && !draft.date) draft.date = today;
  draft.title = clean(text.replace(/\bremind me (?:to |about )?/i, "")).replace(/^(?:to)\s+/i, "") || String(input || "").trim();
  return draft;
}
