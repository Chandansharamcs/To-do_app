// v94.spec.mjs
//
// Today brief, import, budgets, coin history, goals and share card, clicked
// through in a real browser (v94).

import { readAppSource } from "./scripts/read-source.mjs";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, extname } from "node:path";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));
const APP = readAppSource(here);

const MIME = {
  ".html": "text/html", ".js": "application/javascript", ".json": "application/json",
  ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml",
};

function serve() {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      try {
        const url = req.url.split("?")[0];
        const path = join(here, url === "/" ? "index.html" : url.slice(1));
        const body = await readFile(path);
        res.writeHead(200, { "Content-Type": MIME[extname(path)] || "application/octet-stream" });
        res.end(body);
      } catch { res.writeHead(404); res.end("not found"); }
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

let passed = 0;
const results = [];
const test = async (name, fn) => {
  try { await fn(); passed++; results.push(`  ✓ ${name}`); }
  catch (err) {
    results.push(`  ✗ ${name}\n      ${String(err.message).split("\n")[0]}`);
    process.exitCode = 1;
  }
};

const { server, port } = await serve();
const BASE = `http://127.0.0.1:${port}/`;
const browser = await chromium.launch();

/** A phone with the worker faked, so /timer calls are observable and no
 *  test depends on the network. */
async function phone(seed) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const timers = [];
  await ctx.route("**/reminders", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{\"ok\":true}" }));
  await ctx.route("**/timer", async (route) => {
    timers.push(JSON.parse(route.request().postData() || "{}"));
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await ctx.route("**/backup**", (route) =>
    route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "not found" }) }));

  const page = await ctx.newPage(); page.setDefaultTimeout(5000);
  await ctx.route("**/*workers.dev/**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  if (seed) await page.addInitScript((entries) => {
    for (const [k, v] of entries) localStorage.setItem(k, v);
  }, Object.entries(seed));
  return { ctx, page, timers, errors };
}


const gotoTools = async (page, tool) => {
  await page.goto(BASE); await page.waitForTimeout(500);
  await page.getByRole("tab", { name: "tools" }).click();
  await page.locator(".tool-card", { hasText: tool }).first().click();
};


const istDate = (off = 0) => new Date(Date.now() + 5.5 * 3600e3 - 3 * 3600e3 + off * 864e5).toISOString().slice(0, 10);

await test("today brief lists an overdue task and a streak at risk, and a task can be finished from it", async () => {
  const y = [1, 2, 3, 4].map((i) => istDate(-i));
  const { ctx, page, errors } = await phone({
    "tasksh.inventory.v1": JSON.stringify([{ id: "t1", text: "file the form", diff: "mid", tags: [], history: [], due: istDate(-2) }]),
    "tasksh.routines.v1": JSON.stringify([{ id: "r1", label: "run", time: "06:00", duration: 30, history: y }]),
  });
  await page.goto(BASE); await page.waitForTimeout(800);
  const brief = page.locator(".brief");
  assert.ok(await brief.count() === 1, "brief missing");
  assert.match(await brief.innerText(), /file the form/);
  assert.match(await brief.innerText(), /run.*streak/i);
  await brief.getByRole("button", { name: /mark file the form done/ }).click();
  await page.waitForTimeout(200);
  assert.doesNotMatch(await page.locator(".brief").innerText().catch(() => ""), /file the form/);
  assert.deepEqual(errors, []); await ctx.close();
});

await test("import tool brings a todoist csv onto the tasks list", async () => {
  const { ctx, page, errors } = await phone();
  await gotoTools(page, "import");
  await page.locator(".imp-text").fill("TYPE,CONTENT,DATE\ntask,Pay rent,2026-12-31\ntask,Call mum,");
  assert.match(await page.locator(".rem-wrap").innerText(), /todoist · 2 tasks/);
  await page.getByRole("button", { name: /^import 2/ }).click();
  await page.waitForTimeout(300);
  const inv = await page.evaluate(() => JSON.parse(localStorage.getItem("tasksh.inventory.v1") || "[]"));
  assert.ok(inv.some((t) => t.text === "Pay rent" && t.due === "2026-12-31"));
  assert.deepEqual(errors, []); await ctx.close();
});

await test("budget panel shows progress and persists a limit", async () => {
  const d = istDate(0);
  const { ctx, page, errors } = await phone({ "tasksh.expenses.v1": JSON.stringify({ items: [{ id: "e1", amt: 60000, cat: "food", note: "lunch", d, at: 1 }], currency: "₹" }) });
  await gotoTools(page, "expense");
  await page.getByRole("button", { name: "month", exact: true }).click();
  await page.getByRole("button", { name: /^(set|edit)$/ }).first().click();
  await page.getByLabel("food monthly limit").fill("1000");
  await page.getByLabel("food monthly limit").blur();
  await page.waitForTimeout(300);
  assert.equal(await page.getByRole("progressbar", { name: "food budget" }).count(), 1);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("tasksh.expenses.v1")).budgets);
  assert.equal(saved.food, 100000);
  assert.deepEqual(errors, []); await ctx.close();
});

await test("coin history records a shop purchase", async () => {
  const { ctx, page, errors } = await phone({ "tasksh.wallet.v1": JSON.stringify({ coins: 500 }) });
  await gotoTools(page, "shop");
  const b = page.getByRole("button", { name: /(Buy|Confirm buying) Streak freeze/ }); await b.click(); await b.click();
  await page.getByRole("tab", { name: "history" }).click();
  assert.match(await page.locator(".coin-hist").innerText(), /−150◉/);
  assert.deepEqual(errors, []); await ctx.close();
});

await test("weekly review: goals can be added and ticked, and survive a reload", async () => {
  const { ctx, page, errors } = await phone();
  await gotoTools(page, "weekly review");
  await page.getByLabel("new weekly goal").fill("gym 3 times"); await page.getByRole("button", { name: "add", exact: true }).click();
  await page.getByRole("checkbox").first().check();
  await page.reload(); await page.waitForTimeout(500);
  await page.getByRole("tab", { name: "tools" }).click(); await page.locator(".tool-card", { hasText: "weekly review" }).first().click();
  assert.ok(await page.getByRole("checkbox").first().isChecked());
  assert.deepEqual(errors, []); await ctx.close();
});

await test("share card draws a png without errors", async () => {
  const { ctx, page, errors } = await phone();
  await gotoTools(page, "weekly review");
  const dl = page.waitForEvent("download", { timeout: 4000 }).catch(() => null);
  await page.getByRole("button", { name: "share card" }).click();
  const d = await dl;
  assert.ok(d && /\.png$/.test(d.suggestedFilename()), "no png download");
  assert.deepEqual(errors, []); await ctx.close();
});

await browser.close(); server.close();
console.log(results.join("\n"));
console.log(`\n  v94.spec.mjs — ${passed} passed`);
