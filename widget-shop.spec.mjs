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


await test('choose content, buy and equip designs, sync model, survive reload at 360px', async () => {
  const {ctx,page,errors}=await phone({ 'tasksh.wallet.v1': JSON.stringify({coins:1000}) });
  await page.setViewportSize({width:360,height:740});
  await page.addInitScript(()=>{ window.__models=[]; window.taskshNative={ pushWidget:(s)=>window.__models.push(JSON.parse(s)) }; });
  async function open(){ await page.goto(BASE); await page.waitForTimeout(800); await page.getByRole('tab',{name:'tools'}).click(); await page.locator('.tool-card',{hasText:'shop'}).first().click(); await page.getByRole('tab',{name:'widgets'}).click(); }
  await open();
  assert.equal(await page.locator('.widget-shop-preview').count(),4);
  const terminal=page.locator('.look-item',{hasText:'Pixel terminal'}); assert.equal(await terminal.getByRole('button',{name:'in use'}).count(),1);
  await page.getByLabel('Widget content').selectOption('calendar'); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>window.__models.at(-1).widget.view),'calendar');
  const amber=page.locator('.look-item',{hasText:'Amber monitor'});
  await amber.getByRole('button',{name:'Buy Amber monitor for 180 coins'}).click();
  await amber.getByRole('button',{name:'Confirm buying Amber monitor for 180 coins'}).click();
  assert.equal(await amber.getByRole('button',{name:'in use'}).count(),1);
  await page.waitForTimeout(200); assert.equal(await page.evaluate(()=>window.__models.at(-1).widget.design),'amber');
  const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('tasksh.shop.v1'))); assert.ok(stored.owned.includes('skin:widget:amber'));
  const width=await page.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]);assert.equal(width[0],width[1]);
  await open(); assert.equal(await page.getByLabel('Widget content').inputValue(),'calendar');
  assert.equal(await amber.getByRole('button',{name:'in use'}).count(),1);
  await terminal.getByRole('button',{name:'use'}).click(); await page.waitForTimeout(150);
  assert.equal(await page.evaluate(()=>window.__models.at(-1).widget.design),'terminal');
  assert.deepEqual(errors,[]); await ctx.close();
});
console.log(results.join('\n'));console.log(`widget-shop.spec.mjs — ${passed} passed`);await browser.close();server.close();
