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


const seed = (tags, habits = []) => ({
  'tasksh.tags.v1': JSON.stringify(tags),
  'tasksh.habits.v1': JSON.stringify(habits),
  'tasksh.inventory.v1': JSON.stringify([]),
  'tasksh.routines.v1': JSON.stringify([]),
});
const quest = async (page) => { await page.goto(BASE); await page.waitForTimeout(800); await page.getByRole('tab', { name: 'quest' }).click(); };
const tag = (key, label = key) => ({key, label, color: '#60A5FA'});
const day = (offset = 0) => new Date(Date.now() + 2.5 * 3600e3 + offset * 864e5).toISOString().slice(0, 10);
await test('switches, remembers view, preserves radar and edit tags', async () => {
  const {ctx, page, errors} = await phone(seed([tag('discipline','Discipline')]));
  await quest(page);
  const card = page.locator('.radar-card');
  assert.equal(await card.locator('.radar-chart').count(), 1);
  assert.equal(await card.getByRole('button',{name:'edit tags'}).count(),1);
  const geometry = await card.locator('.radar-chart').evaluate(el => {
    const v=el.viewBox.baseVal;
    return [...el.querySelectorAll('.radar-label')].map(l=>{let b=l.getBBox();return b.x>=v.x && b.x+b.width<=v.x+v.width && b.y>=v.y && b.y+b.height<=v.y+v.height;});
  });
  assert.ok(geometry.every(Boolean), 'radar label is clipped');
  await card.getByRole('button',{name:'[ bars ]'}).click();
  assert.equal(await card.locator('.tag-level-row').count(),1);
  assert.match(await card.innerText(),/lv\.01/);
  await page.reload(); await page.waitForTimeout(800); await page.getByRole('tab',{name:'quest'}).click();
  assert.equal(await page.locator('.tag-level-row').count(),1);
  await page.getByRole('button',{name:'[ radar ]'}).click();
  assert.equal(await page.locator('.radar-chart').count(),1);
  assert.deepEqual(errors,[]); await ctx.close();
});
await test('full credit, level boundary, seven-day XP, sorted and expandable', async () => {
  const tags=[tag('a','Alpha'),tag('b','Beta'),tag('c','Gamma')];
  const habits=[{id:'h1',label:'shared',tags:['a','b'],tagShare:{a:50,b:50},xp:160,penalty:0,history:[{d:day(),t:'done'}]},
    {id:'h2',label:'other',tags:['c'],xp:80,penalty:0,history:[{d:day(-8),t:'done'}]}];
  const {ctx,page,errors}=await phone(seed(tags,habits)); await quest(page); await page.getByRole('button',{name:'[ bars ]'}).click();
  const rows=page.locator('.tag-level-row');
  assert.match(await rows.nth(0).innerText(),/Alpha\s+lv\.02\s+0%\s+\+160\/7d/);
  assert.match(await rows.nth(1).innerText(),/Beta\s+lv\.02\s+0%\s+\+160\/7d/);
  assert.match(await rows.nth(2).innerText(),/Gamma\s+lv\.01\s+50%\s+\+0\/7d/);
  await rows.nth(0).getByRole('button').click();
  assert.match(await rows.nth(0).innerText(),/160 total XP · \d+ XP to next level/);
  assert.deepEqual(errors,[]); await ctx.close();
});
await test('twelve tags and long names fit a 360px screen and reduced motion', async () => {
  const tags=Array.from({length:12},(_,i)=>tag('tag'+i, `LongTagName${String(i).padStart(2,'0')}`));
  const {ctx,page,errors}=await phone(seed(tags)); await page.setViewportSize({width:360,height:740});
  await page.emulateMedia({reducedMotion:'reduce'}); await quest(page);
  const labelsFit = await page.locator('.radar-chart').evaluate(el => { const v=el.viewBox.baseVal; return [...el.querySelectorAll('.radar-label')].every(l => {const b=l.getBBox(); return b.x>=v.x && b.x+b.width<=v.x+v.width && b.y>=v.y && b.y+b.height<=v.y+v.height;}); });
  assert.ok(labelsFit, 'long radar label clipped');
  await page.getByRole('button',{name:'[ bars ]'}).click();
  assert.equal(await page.locator('.tag-level-row').count(),12);
  const m=await page.evaluate(()=>({doc:document.documentElement.scrollWidth,client:document.documentElement.clientWidth,animation:getComputedStyle(document.querySelector('.tag-level-cell > span')).animationName}));
  assert.equal(m.doc,m.client); assert.equal(m.animation,'none');
  assert.deepEqual(errors,[]); await ctx.close();
});
await test('empty tag is level one and unknown history does not invent weekly XP', async () => {
  const {ctx,page,errors}=await phone(seed([tag('a','Empty'),tag('b','Unknown')], [{id:'h',label:'missing history',tags:['b'],xp:20}]));
  await quest(page); await page.getByRole('button',{name:'[ bars ]'}).click();
  const rows=page.locator('.tag-level-row');
  assert.equal(await rows.count(),2);
  assert.match(await rows.nth(0).innerText(),/lv\.01\s+0%/);
  assert.equal(await page.locator('.tag-level-week').count(),0);
  assert.deepEqual(errors,[]); await ctx.close();
});
await test('all built-in and shop themes display bars without overflow', async () => {
  const { SHOP_THEMES } = await import('./src/lib/shop.mjs');
  const themeSource = readFileSync(join(here, 'src/themes.jsx'), 'utf8').split('const THEMES = [')[1].split('];')[0];
  const ids = [...themeSource.matchAll(/\bid:\s*"([^"]+)"/g)].map(m => m[1]);
  const shops = SHOP_THEMES.map(t => t.id);
  const data = seed([tag('a','Health')], [{id:'h',label:'high xp',tags:['a'],xp:10000000,penalty:0,history:[{d:day(),t:'done'}]}]);
  data['tasksh.shop.v1'] = JSON.stringify({v:1,owned:shops.map(x=>'theme:'+x),equip:{}});
  const {ctx,page,errors}=await phone(data); await page.setViewportSize({width:360,height:740}); await quest(page); await page.getByRole('button',{name:'[ bars ]'}).click();
  for (const id of [...new Set([...ids,...shops])]) {
    await page.evaluate((id)=>window.dispatchEvent(new CustomEvent('tasksh-set-theme',{detail:id})),id);
    await page.waitForTimeout(130);
    assert.equal(await page.evaluate(()=>localStorage.getItem('tasksh.theme.v1')),id,`theme ${id} not applied`);
    const m=await page.evaluate(()=>({width:document.documentElement.scrollWidth, viewport:document.documentElement.clientWidth, bg:getComputedStyle(document.querySelector('.tag-level-row')).backgroundColor}));
    assert.equal(m.width,m.viewport,`${id}: horizontal overflow`); assert.notEqual(m.bg,'rgba(0, 0, 0, 0)');
  }
  assert.deepEqual(errors,[]); await ctx.close();
});
console.log(results.join('\n')); console.log(`tag-levels.spec.mjs — ${passed} passed`); await browser.close(); server.close();
