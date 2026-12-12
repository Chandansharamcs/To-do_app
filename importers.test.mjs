import assert from "node:assert/strict";
import { parseImport, parseCSV } from "./src/lib/importers.mjs";
let n = 0; const t = (name, fn) => { fn(); n++; console.log("  ✓", name); };
t("parseCSV handles quotes, commas and newlines in quotes", () => {
  assert.deepEqual(parseCSV('a,"b,c","d ""x"""\n1,2,3\r\n'), [["a", "b,c", 'd "x"'], ["1", "2", "3"]]);
  assert.deepEqual(parseCSV('a,"line1\nline2"\n'), [["a", "line1\nline2"]]);
});
t("todoist csv: tasks only, dates read", () => {
  const csv = 'TYPE,CONTENT,DESCRIPTION,PRIORITY,INDENT,AUTHOR,RESPONSIBLE,DATE,DATE_LANG,TIMEZONE\nsection,Work,,,,,,,,\ntask,"Pay rent, Dec",,4,1,,,2026-12-31,en,\ntask,Call mum,,1,1,,,2026-12-20 18:30,en,\nnote,ignore,,,,,,,,';
  const r = parseImport(csv);
  assert.equal(r.format, "todoist");
  assert.deepEqual(r.items, [{ text: "Pay rent, Dec", due: "2026-12-31", dueTime: "" }, { text: "Call mum", due: "2026-12-20", dueTime: "18:30" }]);
});
t("google tasks takeout json: skips completed", () => {
  const j = JSON.stringify({ kind: "tasks#taskLists", items: [{ items: [{ title: "Book flight", due: "2026-12-24T00:00:00.000Z", status: "needsAction" }, { title: "old", status: "completed" }, { title: "No date" }] }] });
  const r = parseImport(j);
  assert.equal(r.format, "google-tasks");
  assert.deepEqual(r.items.map((i) => [i.text, i.due]), [["Book flight", "2026-12-24"], ["No date", ""]]);
});
t("generic csv with dd/mm/yyyy", () => {
  const r = parseImport("title,due\nFile GST,20/12/2026\nGym,");
  assert.equal(r.format, "csv"); assert.equal(r.items[0].due, "2026-12-20"); assert.equal(r.items[1].due, "");
});
t("plain lines: bullets stripped, duplicates dropped, cap applied", () => {
  const r = parseImport("- buy milk\n* Buy milk\n1. call bank\n[ ] pay bill");
  assert.deepEqual(r.items.map((i) => i.text), ["buy milk", "call bank", "pay bill"]);
  const big = parseImport(Array.from({ length: 700 }, (_, i) => "task " + i).join("\n"));
  assert.equal(big.items.length, 500);
});
t("garbage and empty input do not throw", () => {
  assert.equal(parseImport("").format, "empty"); assert.equal(parseImport("{not json").items.length, 1);
  assert.deepEqual(parseImport("[1,2").items.map((i) => i.text), ["[1,2"]);
});
console.log(`importers.test.mjs — ${n} passed`);
