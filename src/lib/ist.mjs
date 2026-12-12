// IST (UTC+5:30, no DST) date maths shared by reminders, quick-add, the weekly
// review and the shop. Pure: every function takes the time it should use.
export const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
export const DOW_NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

const p2 = (n) => String(n).padStart(2, "0");

/** epoch ms -> { date: "YYYY-MM-DD", dow: 0-6 (sun=0), minutes: 0-1439, h, m } in IST */
export function istParts(ms) {
  const d = new Date(ms + IST_OFFSET_MS);
  const h = d.getUTCHours(), m = d.getUTCMinutes();
  return {
    date: `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`,
    dow: d.getUTCDay(), minutes: h * 60 + m, h, m,
  };
}

export function parseDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  return { y, mo, d };
}

export function addDays(dateStr, n) {
  const p = parseDate(dateStr);
  const t = new Date(Date.UTC(p.y, p.mo - 1, p.d + n));
  return `${t.getUTCFullYear()}-${p2(t.getUTCMonth() + 1)}-${p2(t.getUTCDate())}`;
}

export function dowOf(dateStr) {
  const p = parseDate(dateStr);
  return new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay();
}

export function daysInMonth(y, mo) { return new Date(Date.UTC(y, mo, 0)).getUTCDate(); }

/** IST wall-clock date + "HH:MM" -> epoch ms */
export function istToMs(dateStr, hhmm) {
  const p = parseDate(dateStr);
  const [h, m] = String(hhmm).split(":").map((x) => parseInt(x, 10));
  return Date.UTC(p.y, p.mo - 1, p.d, h, m) - IST_OFFSET_MS;
}

export function fmt12(hhmm) {
  const [h, m] = String(hhmm).split(":").map((x) => parseInt(x, 10) || 0);
  return `${h % 12 === 0 ? 12 : h % 12}:${p2(m)} ${h >= 12 ? "PM" : "AM"}`;
}

export const hhmm = (h, m) => `${p2(h)}:${p2(m)}`;
