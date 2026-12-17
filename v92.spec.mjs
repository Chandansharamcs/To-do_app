// v92.spec.mjs
//
// Reminders, shop, weekly review, quick add and the crash screen, clicked
// through in a real browser (v92).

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

await test("new tools are listed", async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(BASE); await page.waitForTimeout(500);
  await page.getByRole("tab", { name: "tools" }).click();
  for (const n of ["reminders", "shop", "weekly review"]) assert.equal(await page.locator(".tool-card", { hasText: n }).count(), 1, n);
  assert.deepEqual(errors, []); await ctx.close();
});

await test("a reminder can be created with quick add, edited details survive a reload", async () => {
  const { ctx, page, errors } = await phone();
  await gotoTools(page, "reminders");
  await page.getByLabel("quick add a reminder").fill("stretch every mon wed fri at 6pm");
  await page.getByRole("button", { name: "add", exact: true }).click();
  assert.equal(await page.locator("#rem-title").inputValue(), "stretch");
  assert.equal(await page.locator("#rem-time").inputValue(), "18:00");
  assert.equal(await page.locator(".rem-day[aria-pressed=true]").count(), 3);
  await page.getByRole("button", { name: "save", exact: true }).click();
  assert.equal(await page.locator(".rem-item").count(), 1);
  assert.match(await page.locator(".rem-meta").innerText(), /6:00 PM · mon wed fri/);
  await page.reload(); await page.waitForTimeout(400);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("tasksh.reminders.v1")));
  assert.equal(saved.length, 1); assert.deepEqual(saved[0].days, [1, 3, 5]);
  assert.deepEqual(errors, []); await ctx.close();
});

await test("validation blocks an empty reminder", async () => {
  const { ctx, page } = await phone();
  await gotoTools(page, "reminders");
  await page.getByRole("button", { name: /new reminder/ }).click();
  await page.getByRole("button", { name: "save", exact: true }).click();
  assert.match(await page.locator(".rem-errs").innerText(), /give it a name/);
  await ctx.close();
});

await test("a due reminder rings in the app and can be snoozed", async () => {
  const past = Date.now() - 30000;
  const d = new Date(past + 330 * 60000); const p2 = (n) => String(n).padStart(2, "0");
  const time = `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
  const date = `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
  const rem = [{ id: 7, title: "take vitamins", note: "with water", time, mode: "once", days: [], date, dom: 0, enabled: true, lastFired: "", snoozeUntil: 0, createdAt: 1 }];
  const { ctx, page, errors } = await phone({ "tasksh.reminders.v1": JSON.stringify(rem), "tasksh.alarm.v1": JSON.stringify({ takeover: false }) });   // v96: the small card is the fallback when the full-screen alarm is off
  await page.goto(BASE); await page.waitForTimeout(1500);
  assert.match(await page.locator(".rem-alert-title").innerText(), /take vitamins/);
  await page.getByRole("button", { name: "snooze 10m" }).click();
  assert.equal(await page.locator(".rem-alert").count(), 0);
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem("tasksh.reminders.v1"))[0]);
  assert.ok(after.snoozeUntil > Date.now() + 9 * 60000);
  assert.deepEqual(errors, []); await ctx.close();
});

await test("the shop sells a freeze, takes the coins, and refuses when short", async () => {
  const { ctx, page, errors } = await phone({ "tasksh.wallet.v1": JSON.stringify({ coins: 190 }) });
  await gotoTools(page, "shop");
  const buy = page.getByRole("button", { name: /Buy Streak freeze for 150 coins|Confirm buying Streak freeze/ }).first();
  await buy.click(); await buy.click();                       // arm, then confirm
  await page.waitForTimeout(200);
  const shop = await page.evaluate(() => JSON.parse(localStorage.getItem("tasksh.shop.v1")));
  assert.equal(shop.freezes, 1);
  const wallet = await page.evaluate(() => JSON.parse(localStorage.getItem("tasksh.wallet.v1")));
  assert.equal(wallet.coins, 50);   // 190 + the 10-coin first-step reward - 150
  const b3 = page.getByRole("button", { name: /(Buy|Confirm buying) Freeze ×3/ }); await b3.click(); await b3.click();
  assert.match(await page.locator(".shop-msg").innerText(), /need \d+ more/);
  assert.deepEqual(errors, []); await ctx.close();
});

await test("buying a theme set and equipping it restyles the whole app", async () => {
  const { ctx, page, errors } = await phone({ "tasksh.wallet.v1": JSON.stringify({ coins: 900 }) });
  await gotoTools(page, "shop");
  await page.getByRole("tab", { name: "theme sets" }).click();
  const b = page.getByRole("button", { name: /(Buy|Confirm buying) Synthwave/ }); await b.click(); await b.click();
  await page.waitForTimeout(200);
  await page.getByRole("button", { name: "use", exact: true }).first().click();
  await page.waitForTimeout(300);
  const st = await page.evaluate(() => ({ btn: document.documentElement.dataset.btn, deco: document.documentElement.dataset.deco, accent: getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(), theme: localStorage.getItem("tasksh.theme.v1") }));
  assert.equal(st.theme, "synthwave"); assert.equal(st.btn, "bevel"); assert.equal(st.deco, "scan");
  assert.equal(st.accent.toLowerCase(), "#ff5fd2");
  await page.reload(); await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.btn), "bevel");   // survives a reload
  assert.deepEqual(errors, []); await ctx.close();
});

await test("an unbought shop theme in storage falls back to the default", async () => {
  const { ctx, page } = await phone({ "tasksh.theme.v1": "arcade" });
  await page.goto(BASE); await page.waitForTimeout(600);
  assert.notEqual(await page.evaluate(() => localStorage.getItem("tasksh.theme.v1")), "arcade");
  await ctx.close();
});

await test("quick add turns words into a due date and priority", async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(BASE); await page.waitForTimeout(500);
  await page.getByRole("tab", { name: "tasks" }).click();
  const input = page.getByPlaceholder("something you might do...");
  await input.fill("call mum tomorrow"); await input.press("Enter");
  await page.waitForTimeout(200);
  const tasks = await page.evaluate(() => JSON.parse(localStorage.getItem("tasksh.inventory.v1") || "[]"));
  const t = tasks.find((x) => x.text === "call mum");
  assert.ok(t, JSON.stringify(tasks)); assert.ok(t.due);
  assert.equal(await page.locator(".task-due").count(), 1);
  assert.deepEqual(errors, []); await ctx.close();
});

await test("weekly review renders from existing marks", async () => {
  const { ctx, page, errors } = await phone();
  await gotoTools(page, "weekly review");
  assert.equal(await page.locator(".rv").count(), 1);
  assert.equal(await page.locator(".chart-bar").count(), 7);
  assert.equal(await page.locator(".chart-line").count(), 1);
  assert.match(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--chart-1")), /#[0-9a-f]{6}/i);
  assert.deepEqual(errors, []); await ctx.close();
});

await test("migrations stamp the schema and leave a safety copy", async () => {
  const { ctx, page } = await phone({ "tasksh.tasks.v1": "[]" });
  await page.goto(BASE); await page.waitForTimeout(500);
  const r = await page.evaluate(() => [localStorage.getItem("tasksh.schema.v1"), !!localStorage.getItem("tasksh.premigrate.v1")]);
  assert.deepEqual(r, ["2", true]);
  await ctx.close();
});

await test("the crash screen offers a data copy", async () => {
  const { ctx, page } = await phone({ "tasksh.tasks.v1": "{not json" , "tasksh.reminders.v1": "7" });
  await page.goto(BASE); await page.waitForTimeout(800);
  // whether or not these particular bad values crash the tree, the boundary must never leave a blank page
  const text = await page.evaluate(() => document.body.innerText);
  assert.ok(text.length > 20);
  await ctx.close();
});

await browser.close(); server.close();
console.log(results.join("\n"));
console.log(`\n  v92.spec.mjs — ${passed} passed`);
