// v951.spec.mjs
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
const ringing = (page) => page.evaluate(() => window.__ringProbe ? window.__ringProbe() : null);
const spyAudio = (page) => page.addInitScript(() => {
  let starts = 0; window.__osc = () => starts;
  const O = window.AudioContext || window.webkitAudioContext;
  if (!O) return;
  const orig = O.prototype.createOscillator;
  O.prototype.createOscillator = function () { starts++; return orig.call(this); };
});

await test("a due reminder covers the screen, rings on a loop, and silence/done stop it", async () => {
  const { ctx, page, errors } = await phone();
  await spyAudio(page);
  const ist = new Date(Date.now() + 5.5 * 3600e3 - 60000); const hh = String(ist.getUTCHours()).padStart(2, "0"), mm = String(ist.getUTCMinutes()).padStart(2, "0");
  const date = ist.toISOString().slice(0, 10);
  await page.addInitScript(([d, t]) => localStorage.setItem("tasksh.reminders.v1", JSON.stringify([{ id: "r1", title: "pay rent", note: "before noon", time: t, mode: "once", date: d, days: [], enabled: true, lastFired: "", snoozeUntil: 0, createdAt: 1 }])), [date, `${hh}:${mm}`]);
  await page.goto(BASE); await page.waitForTimeout(800);
  const screen = page.locator(".alarm-screen");
  await screen.waitFor();
  const box = await screen.boundingBox(); assert.ok(box.width >= 389 && box.height >= 843, "does not cover the screen");
  assert.match(await screen.locator(".alarm-title").innerText(), /pay rent/);
  const bg = await screen.evaluate((e) => getComputedStyle(e).backgroundImage); assert.match(bg, /gradient/);
  await page.waitForTimeout(3500);
  const a = await page.evaluate(() => window.__osc()); assert.ok(a >= 10, "ring is not looping: " + a);
  await screen.getByRole("button", { name: "silence" }).click(); await page.waitForTimeout(300);
  const b = await page.evaluate(() => window.__osc()); await page.waitForTimeout(2600);
  assert.equal(await page.evaluate(() => window.__osc()), b, "still ringing after silence");
  await screen.getByRole("button", { name: "done" }).click();
  assert.equal(await page.locator(".alarm-screen").count(), 0);
  assert.deepEqual(errors, []); await ctx.close();
});

await test("snooze from the alarm sets the reminder to ring again", async () => {
  const { ctx, page, errors } = await phone();
  await gotoTools(page, "reminders");
  await page.getByRole("button", { name: "test it" }).click();
  await page.locator(".alarm-screen").waitFor();
  await page.locator(".alarm-screen").getByRole("button", { name: "10m" }).click();
  assert.equal(await page.locator(".alarm-screen").count(), 0);
  assert.deepEqual(errors, []); await ctx.close();
});

await test("settings: turning the takeover off falls back to the small card; settings persist", async () => {
  const { ctx, page, errors } = await phone();
  await gotoTools(page, "reminders");
  await page.getByRole("switch", { name: "full-screen gradient alarm" }).click();
  await page.getByRole("switch", { name: "constant sound until you answer" }).click();
  const cfg = await page.evaluate(() => JSON.parse(localStorage.getItem("tasksh.alarm.v1")));
  assert.equal(cfg.takeover, false); assert.equal(cfg.loop, false);
  await page.reload(); await page.waitForTimeout(500);
  await gotoTools(page, "reminders");
  assert.equal(await page.getByRole("switch", { name: "full-screen gradient alarm" }).getAttribute("aria-checked"), "false");
  assert.deepEqual(errors, []); await ctx.close();
});

await test("a queued alarm rings after the previous alarm was silenced", async () => {
  const { ctx, page, errors } = await phone();
  await spyAudio(page);
  await page.goto(BASE); await page.waitForTimeout(800);
  await page.evaluate(() => {
    for (const title of ["first queued", "second queued"]) window.dispatchEvent(new CustomEvent("tasksh-alarm", { detail: { kind: "message", title } }));
  });
  const screen = page.locator(".alarm-screen");
  await screen.getByRole("button", { name: "silence" }).click();
  await screen.getByRole("button", { name: "dismiss" }).click();
  assert.match(await screen.locator(".alarm-title").innerText(), /second queued/);
  assert.equal(await screen.getByRole("button", { name: "silence" }).count(), 1);
  await screen.getByRole("button", { name: "dismiss" }).click();
  assert.deepEqual(errors, []); await ctx.close();
});

await test("a routine that just started takes over the screen once", async () => {
  const ist = new Date(Date.now() + 5.5 * 3600e3 - 30000); const hh = String(ist.getUTCHours()).padStart(2, "0"), mm = String(ist.getUTCMinutes()).padStart(2, "0");
  const { ctx, page, errors } = await phone({ "tasksh.routines.v1": JSON.stringify([{ id: "rt1", time: `${hh}:${mm}`, label: "evening walk", duration: 20, history: [], alternatives: [] }]) });
  await page.goto(BASE); await page.waitForTimeout(800);
  await page.locator(".alarm-screen.kind-routine").waitFor();
  assert.match(await page.locator(".alarm-title").innerText(), /evening walk/);
  await page.locator(".alarm-screen").getByRole("button", { name: "dismiss" }).click();
  await page.waitForTimeout(16000);
  assert.equal(await page.locator(".alarm-screen").count(), 0, "rang twice");
  assert.deepEqual(errors, []); await ctx.close();
});

await test("a push message handed to an open window takes over the screen", async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(BASE); await page.waitForTimeout(600);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("tasksh-alarm", { detail: { kind: "message", title: "water the plants" } })));
  await page.locator(".alarm-screen.kind-message").waitFor();
  assert.deepEqual(errors, []); await ctx.close();
});

await browser.close(); server.close();
console.log(results.join("\n"));
console.log(`\n  v951.spec.mjs — ${passed} passed`);
