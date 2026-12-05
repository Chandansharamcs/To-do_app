// Browser smoke test for the home review and safe file restore.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = path === '/' ? 'index.html' : path;
    const body = await readFile(join(root, file));
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await context.route('**/tasksh-notify.techcraftor.workers.dev/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    if (localStorage.getItem('test.initialized')) return;
    const date = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Kolkata'}).format(new Date(Date.now() - 3 * 3600000));
    localStorage.setItem('tasksh.routines.v1', JSON.stringify([{id: 1, label: 'Review routine', time: '12:00', duration: 30, history: [date]}]));
    localStorage.setItem('tasksh.inventory.v1', JSON.stringify([{id: 2, text: 'Review quest', diff: 'easy', history: [date]}]));
    localStorage.setItem('test.initialized', 'yes');
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.getByText('WEEKLY REVIEW').waitFor();
  assert.match(await page.locator('.weekly-stats').innerText(), /1\s*quest completions/);
  assert.match(await page.locator('.weekly-stats').innerText(), /14%\s*routine consistency/);
  await page.locator('#weekly-plan').fill('Plan the next week');
  await page.reload();
  assert.equal(await page.locator('#weekly-plan').inputValue(), 'Plan the next week');
  const before = await page.evaluate(() => localStorage.getItem('tasksh.routines.v1'));
  await page.locator('input[type=file]').setInputFiles({name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({store: {'tasksh.routines.v1': '{bad'}}))});
  await page.getByText(/couldn't read that file/).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('tasksh.routines.v1')), before);
  const plan = JSON.stringify('Restored weekly plan');
  page.once('dialog', dialog => dialog.accept());
  await page.locator('input[type=file]').setInputFiles({name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({store: {'tasksh.weekly-review.v1': plan}}))});
  await page.waitForFunction(() => document.querySelector('#weekly-plan')?.value === 'Restored weekly plan');
  assert.deepEqual(errors, []);
  await context.close();
  console.log('weekly review browser smoke passed');
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
