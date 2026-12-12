// Import tasks from other apps (v94). Pure: text in, [{text, due, dueTime}] out.
// Supports Todoist CSV export, Google Tasks (Takeout JSON), any CSV with a title column
// (title/task/name/content + optional due/date), and plain lines ("call mum 2026-12-20").
import { parseQuickAdd } from "./nlparse.mjs";

export const MAX_IMPORT = 500;

/** RFC-4180-ish CSV: quotes, doubled quotes, commas and newlines inside quotes */
export function parseCSV(text) {
  const rows = []; let row = [], cur = "", q = false;
  const s = String(text || "").replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === ",") { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && s[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some((c) => c.trim())) rows.push(row); row = []; }
    else cur += ch;
  }
  row.push(cur); if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})/;
function dateOf(v) {
  const s = String(v || "").trim(); const m = ISO.exec(s);
  if (m) { const t = /[T ](\d{2}):(\d{2})/.exec(s); return { due: `${m[1]}-${m[2]}-${m[3]}`, dueTime: t && !(t[1] === "00" && t[2] === "00") ? `${t[1]}:${t[2]}` : "" }; }
  const d = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);          // dd/mm/yyyy (India-style, same as the rest of the app)
  if (d) return { due: `${d[3]}-${d[2].padStart(2, "0")}-${d[1].padStart(2, "0")}`, dueTime: "" };
  return { due: "", dueTime: "" };
}

function fromCSV(text) {
  const rows = parseCSV(text); if (rows.length < 2) return null;
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names) => head.findIndex((h) => names.includes(h));
  const iType = col("type"), iTitle = col("content", "title", "task", "name"), iDate = col("date", "due", "due date", "deadline");
  if (iTitle < 0) return null;
  const out = [];
  for (const r of rows.slice(1)) {
    if (iType >= 0 && r[iType] && r[iType].trim().toLowerCase() !== "task") continue;      // Todoist also exports sections/notes
    const text = (r[iTitle] || "").trim(); if (!text) continue;
    out.push({ text, ...(iDate >= 0 ? dateOf(r[iDate]) : { due: "", dueTime: "" }) });
  }
  return out;
}

function fromGoogleTasks(json) {
  const lists = Array.isArray(json.items) && json.items.some((i) => Array.isArray(i.items)) ? json.items : [json];
  const out = [];
  for (const l of lists) for (const t of l.items || []) {
    if (!t || !t.title || t.status === "completed" || t.deleted) continue;
    out.push({ text: String(t.title).trim(), ...dateOf(t.due) });
  }
  return out;
}

export function parseImport(text) {
  const raw = String(text || "").trim();
  if (!raw) return { items: [], format: "empty", skipped: 0 };
  let items = null, format = "lines";
  if (raw[0] === "{" || raw[0] === "[") {
    try { const j = JSON.parse(raw); items = fromGoogleTasks(Array.isArray(j) ? { items: j } : j); format = "google-tasks"; } catch { items = null; }
  }
  if (!items && raw.includes(",") && raw.includes("\n")) { items = fromCSV(raw); if (items) format = /(^|\n)type,content/i.test(raw) ? "todoist" : "csv"; }
  if (!items) {
    format = "lines";
    items = raw.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ x]\])\s*/i, "").trim()).filter(Boolean).map((l) => {
      const q = parseQuickAdd(l, Date.UTC(2026, 0, 1)); return { text: q.text || l, due: q.due || "", dueTime: q.time || "" };
    });
  }
  const seen = new Set(); const clean = [];
  for (const it of items) {
    const text = it.text.replace(/\s+/g, " ").slice(0, 120); const k = text.toLowerCase();
    if (!text || seen.has(k)) continue; seen.add(k); clean.push({ ...it, text });
  }
  return { items: clean.slice(0, MAX_IMPORT), format, skipped: items.length - Math.min(clean.length, MAX_IMPORT) };
}
