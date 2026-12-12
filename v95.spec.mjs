// v95.spec.mjs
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


const attr = (page, k) => page.evaluate((k) => document.documentElement.getAttribute(k), k);

await test("the fresh look is the default and classic is one tap away", async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(BASE); await page.waitForTimeout(600);
  assert.equal(await attr(page, "data-card"), "fresh"); assert.equal(await attr(page, "data-nav"), "fresh"); assert.equal(await attr(page, "data-head"), "fresh");
  assert.equal(await attr(page, "data-scene"), "none");
  await gotoTools(page, "shop"); await page.getByRole("tab", { name: "look" }).click();
  await page.locator(".look-item", { hasText: "the original flat look" }).getByRole("button", { name: "use" }).click();
  await page.waitForTimeout(200);
  assert.equal(await attr(page, "data-card"), "classic");
  assert.deepEqual(errors, []); await ctx.close();
});

await test("try previews a skin for a moment without buying it, then buy equips it", async () => {
  const { ctx, page, errors } = await phone({ "tasksh.wallet.v1": JSON.stringify({ coins: 900 }) });
  await gotoTools(page, "shop"); await page.getByRole("tab", { name: "look" }).click();
  const rain = page.locator(".look-item", { hasText: "rain on a window at night" });
  await rain.getByRole("button", { name: "try" }).click(); await page.waitForTimeout(200);
  assert.equal(await attr(page, "data-scene"), "rain");
  assert.ok(await page.locator(".sc-rain").count() === 1, "scene not drawn");
  const owned = await page.evaluate(() => JSON.parse(localStorage.getItem("tasksh.shop.v1") || "{}").owned || []);
  assert.ok(!owned.includes("skin:scene:rain"));
  const b = rain.getByRole("button", { name: /(Buy|Confirm buying) Rain/ }); await b.click(); await b.click(); await page.waitForTimeout(300);
  const eq = await page.evaluate(() => JSON.parse(localStorage.getItem("tasksh.shop.v1")).equip);
  assert.equal(eq.scene, "rain"); assert.equal(await attr(page, "data-scene"), "rain");
  assert.deepEqual(errors, []); await ctx.close();
});

await test("a cosy bundle buys the whole set and wears the theme", async () => {
  const { ctx, page, errors } = await phone({ "tasksh.wallet.v1": JSON.stringify({ coins: 2000 }) });
  await gotoTools(page, "shop"); await page.getByRole("tab", { name: "cosy sets" }).click();
  const b = page.getByRole("button", { name: /(Buy|Confirm buying) Cosy Cabin/ }); await b.click(); await b.click(); await page.waitForTimeout(500);
  assert.equal(await attr(page, "data-card"), "stitched"); assert.equal(await attr(page, "data-scene"), "embers"); assert.equal(await attr(page, "data-head"), "ribbon");
  assert.equal(await page.evaluate(() => localStorage.getItem("tasksh.theme.v1")), "cocoa");
  assert.match(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent")), /#E9A66B/i);
  assert.deepEqual(errors, []); await ctx.close();
});

await test("an equipped skin that is not owned is ignored (tampered save)", async () => {
  const { ctx, page, errors } = await phone({ "tasksh.shop.v1": JSON.stringify({ v: 1, owned: [], equip: { scene: "aurora", card: "glass" } }) });
  await page.goto(BASE); await page.waitForTimeout(600);
  assert.equal(await attr(page, "data-scene"), "none"); assert.equal(await attr(page, "data-card"), "fresh");
  assert.deepEqual(errors, []); await ctx.close();
});

await test("boot screen plays once per session and can be skipped", async () => {
  const { ctx, page, errors } = await phone({ "tasksh.shop.v1": JSON.stringify({ v: 1, owned: ["skin:boot:bios"], equip: { boot: "bios" } }) });
  await page.goto(BASE); await page.waitForTimeout(300);
  assert.equal(await page.locator(".boot-splash").count(), 1);
  assert.match(await page.locator(".boot-text").innerText(), /\S/);
  await page.locator(".boot-splash").click(); await page.waitForTimeout(200);
  assert.equal(await page.locator(".boot-splash").count(), 0);
  await page.reload(); await page.waitForTimeout(400);
  assert.equal(await page.locator(".boot-splash").count(), 0, "played twice in one session");
  assert.deepEqual(errors, []); await ctx.close();
});

await test("every scene renders without errors and never blocks taps", async () => {
  for (const scene of ["rain", "fireflies", "embers", "stars", "petals", "matrix", "aurora"]) {
    const { ctx, page, errors } = await phone({ "tasksh.shop.v1": JSON.stringify({ v: 1, owned: ["skin:scene:" + scene], equip: { scene } }) });
    await page.goto(BASE); await page.waitForTimeout(500);
    assert.equal(await page.locator(".scene-layer .sc").count(), 1, scene);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".scene-layer")).pointerEvents), "none");
    await page.getByRole("tab", { name: "tasks" }).click();
    assert.deepEqual(errors, [], scene); await ctx.close();
  }
});

await test("a theme you own and switched away from still offers a way back", async () => {
  const { ctx, page, errors } = await phone({
    "tasksh.shop.v1": JSON.stringify({ v: 1, owned: ["theme:cocoa", "theme:fireside"], equip: {} }),
    "tasksh.theme.v1": "cocoa",
  });
  await gotoTools(page, "shop"); await page.getByRole("tab", { name: "theme sets" }).click();
  const cocoa = page.locator(".shop-card", { hasText: "warm browns" });
  const button = cocoa.getByRole("button", { name: /use|in use/ });
  assert.equal(await button.innerText(), "in use");
  // wear the other one, which is the real "switch away" flow
  await page.locator(".shop-card", { hasText: "fireside orange" }).getByRole("button", { name: "use" }).click();
  await page.waitForTimeout(900);
  assert.equal(await page.evaluate(() => localStorage.getItem("tasksh.theme.v1")), "fireside");
  assert.equal(await button.innerText(), "use", "the theme you switched away from offers no way back");
  await button.click(); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => localStorage.getItem("tasksh.theme.v1")), "cocoa");
  assert.deepEqual(errors, []); await ctx.close();
});

await test("a scene covers the whole viewport, in either orientation", async () => {
  for (const [w, h] of [[390, 844], [844, 390]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    await page.addInitScript(() => localStorage.setItem("tasksh.shop.v1",
      JSON.stringify({ v: 1, owned: ["skin:scene:stars"], equip: { scene: "stars" } })));
    await page.goto(BASE); await page.waitForTimeout(600);
    const box = await page.evaluate(() => {
      const l = document.querySelector(".scene-layer");
      const s = l && l.firstElementChild;
      const r = s && s.getBoundingClientRect();
      return { w: Math.round(r ? r.width : 0), h: Math.round(r ? r.height : 0) };
    });
    assert.ok(box.w >= w * 0.9 && box.h >= h * 0.9, `${w}x${h}: scene is ${box.w}x${box.h}`);
    await ctx.close();
  }
});

await test("nothing spills off a 320dp screen: the header clock and the shop tabs", async () => {
  for (const w of [320, 360]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 } });
    const page = await ctx.newPage();
    await page.addInitScript(() => localStorage.setItem("tasksh.wallet.v1", JSON.stringify({ coins: 5000 })));
    await page.goto(BASE); await page.waitForTimeout(700);
    const head = await page.evaluate(() => {
      const c = document.querySelector(".clock");
      return { right: Math.round(c.getBoundingClientRect().right), win: window.innerWidth };
    });
    assert.ok(head.right <= head.win, `${w}dp: the clock runs to ${head.right} of ${head.win}`);

    await page.getByRole("tab", { name: "tools" }).click();
    await page.locator(".tool-card", { hasText: "shop" }).first().click();
    await page.waitForTimeout(300);
    const shop = await page.evaluate(() => {
      const t = document.querySelector(".shop-tabs");
      return { right: Math.round(t.getBoundingClientRect().right), win: window.innerWidth, doc: document.documentElement.scrollWidth };
    });
    assert.ok(shop.right <= shop.win + 1, `${w}dp: the shop tabs end at ${shop.right} of ${shop.win}`);
    assert.ok(shop.doc <= shop.win + 1, `${w}dp: the page scrolls sideways (${shop.doc}px)`);
    await ctx.close();
  }
});

await browser.close(); server.close();
console.log(results.join("\n"));
console.log(`\n  v95.spec.mjs — ${passed} passed`);
