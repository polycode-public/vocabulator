// Drives dist/ in Chromium with the real function behind /signal/count and a table in memory.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { day } from '../../app/count.js';
import { make as language } from '../../app/strings.js';
import { memory } from '../../signal/counts.mjs';
import { make } from '../../signal/handler.mjs';

const dist = new URL('../../dist/', import.meta.url), en = language('en'), D = `D#${day()}`;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
let browser;
before(async () => { browser = await chromium.launch(); });
after(() => browser?.close());

/** A site with its own table. `refuse` is a status that /signal gives in place of an answer of the function. With `together`, that many pages wait for each other. */
async function open(t, { refuse, init, path = '', together = 1 } = {}) {
  const store = memory(), handle = make({ store }), state = { refuse }, posts = [], errors = [];
  let waiting = 0, start; const all = new Promise(ok => { start = ok; });
  const server = createServer(async (q, r) => {
    const { pathname } = new URL(q.url, 'http://x');
    if (pathname.startsWith('/signal')) {
      let body = '';
      for await (const part of q) body += part;
      posts.push(body);
      const { statusCode } = state.refuse ? { statusCode: state.refuse } : await handle({ rawPath: pathname, requestContext: { http: { method: q.method } }, body });
      return r.writeHead(statusCode).end();
    }
    if (pathname === '/brands/brands.json') { if (++waiting >= together) start(); await all; }
    try { r.writeHead(200, { 'content-type': TYPE[extname(pathname) || '.html'] ?? 'application/octet-stream' }).end(await readFile(new URL(`.${pathname === '/' ? '/index.html' : pathname}`, dist))); } catch { r.writeHead(404).end(); }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const home = `http://localhost:${server.address().port}/`, context = await browser.newContext({ locale: 'en-GB' });
  t.after(async () => { await context.close(); server.closeAllConnections(); server.close(); });
  await context.route(u => !u.href.startsWith(home), r => r.abort());
  if (init) await context.addInitScript(init);
  const visit = async (where = path) => {
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(home + where);
    await page.locator('.book').first().waitFor();
    return page;
  };
  const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); };
  const stored = page => page.evaluate(() => new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('tally'); q.onsuccess = () => ok(q.result ?? null); }; }));
  const settled = async check => { for (let i = 0; i < 100 && !check(); i++) await new Promise(ok => setTimeout(ok, 50)); assert.ok(check(), JSON.stringify([store.t, posts])); };
  return { store, state, posts, errors, visit, go, stored, settled };
}
const quiet = page => page.waitForTimeout(400);

test('a visit and its events reach the totals, and a second page or a reload is no second visitor', async t => {
  const s = await open(t), page = await s.visit();
  await s.settled(() => s.store.t[D]?.visitors === 1);
  await Promise.all([s.visit(), s.visit(), page.reload()]);
  const last = await s.visit();
  await s.go(last, 'quirks');
  await last.locator('main [data-q], main .book, main button').first().waitFor();
  await last.locator('main button').first().click();
  await s.settled(() => s.store.t[D].quirk === 1);
  assert.deepEqual(s.store.t[D], { visitors: 1, new: 1, 'course:en-nl': 1, 'app:en': 1, 'brand:vocabulator': 1, 'from:browser': 1, quirk: 1 });
  assert.deepEqual(Object.keys(await s.stored(last)).sort(), ['last', 'queue']);
  assert.deepEqual(s.errors, []);
});

test('pages that open at the same moment are one visitor', async t => {
  // Each read of the tally takes 400 ms, so without turns both pages read it before either writes.
  const s = await open(t, { together: 2, init: () => {
    const { get } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.get = function (key) {
      const end = Date.now() + 400, again = () => { if (Date.now() < end) get.call(this, key).onsuccess = again; };
      const r = get.call(this, key);
      if (key === 'tally') r.onsuccess = again;
      return r;
    };
  } });
  await Promise.all([s.visit(), s.visit()]);
  await s.settled(() => s.store.t[D]?.visitors >= 1);
  await new Promise(ok => setTimeout(ok, 2000));
  assert.equal(s.store.t[D].visitors, 1);
  assert.deepEqual(s.errors, []);
});

test('an embedded lesson counts as embedded', async t => {
  const s = await open(t, { path: '?embed=1&brand=riverside' });
  await s.visit();
  await s.settled(() => s.store.t[D]?.['from:embed'] === 1 && s.store.t[D]['brand:riverside'] === 1);
  assert.deepEqual(s.errors, []);
});

test('the switch in Settings says what is counted, and off means that nothing is sent or stored', async t => {
  const s = await open(t), page = await s.visit();
  await s.settled(() => s.store.t[D]?.visitors === 1);
  await s.go(page, 'more');
  await page.getByText(en('ct_t')).waitFor();
  assert.ok(await page.locator('#ck').isChecked());
  await page.locator('#ck').uncheck();
  await page.waitForFunction(() => document.querySelector('#ck')?.checked === false);
  await quiet(page);
  assert.equal(await s.stored(page), null);
  const before = s.posts.length;
  await page.reload();
  await s.go(page, 'quirks');
  await page.locator('main button').first().click();
  await quiet(page);
  assert.equal(s.posts.length, before);
  assert.equal(await s.stored(page), null);
  assert.deepEqual(s.errors, []);
});

for (const [name, init] of [
  ['globalPrivacyControl', () => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true })],
  ['Do Not Track', () => Object.defineProperty(Navigator.prototype, 'doNotTrack', { get: () => '1' })],
]) test(`${name} stops the count, and nothing is stored for it`, async t => {
  const s = await open(t, { init }), page = await s.visit();
  await s.go(page, 'more');
  await page.getByText(en('ct_off')).waitFor();
  assert.equal(await page.locator('#ck').count(), 0);
  await quiet(page);
  assert.deepEqual(s.posts, []);
  assert.equal(await s.stored(page), null);
  assert.deepEqual(s.errors, []);
});

for (const refuse of [403, 404, 405]) test(`a server that answers ${refuse} to /signal breaks nothing and leaves no queue`, async t => {
  const s = await open(t, { refuse }), page = await s.visit();
  await s.settled(() => s.posts.length > 0);
  await page.locator('[data-l=late]').click();
  await page.locator('#go').click();
  await page.locator('#ans').waitFor();
  await quiet(page);
  assert.deepEqual((await s.stored(page)).queue, {});
  assert.deepEqual(s.errors, []);
});

test('a visit waits while the function is down, and arrives once when the connection comes back', async t => {
  const s = await open(t, { refuse: 503 }), page = await s.visit();
  await s.settled(() => s.posts.length > 0);
  await quiet(page);
  assert.equal((await s.stored(page)).queue[day()].visit.new, true);
  s.state.refuse = undefined;
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await s.settled(() => s.store.t[D]?.visitors === 1);
  await quiet(page);
  assert.equal(s.store.t[D].visitors, 1);
  assert.deepEqual((await s.stored(page)).queue, {});
});
