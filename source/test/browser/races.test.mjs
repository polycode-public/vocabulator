// A learner who is faster than the device: a view that comes late, a tap that comes twice, and a link that is read slowly.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../../app/core.js';
import { answers, COURSE, device, en, lists, site, view } from './helper.mjs';

const s = site(), log = () => answers(['market-s1-read', 'ok'], ['market-s1-write', 'no', 'word'], ['late-s1-read', 'ok']);
/** While self.slow is set, each read that a view waits for takes that many milliseconds. */
const slow = () => {
  if (!self.caches) return;
  const late = f => function (...a) { const go = () => f.apply(this, a); return self.slow ? new Promise(ok => { setTimeout(ok, self.slow); }).then(go) : go(); };
  Cache.prototype.match = late(Cache.prototype.match);
  StorageManager.prototype.persisted = late(StorageManager.prototype.persisted);
  const { get } = IDBObjectStore.prototype;
  IDBObjectStore.prototype.get = function (k) { const r = get.call(this, k); if (self.slow && this.name === 'text') { const end = performance.now() + self.slow, more = () => { if (performance.now() < end) this.count().onsuccess = more; }; more(); } return r; };
};
const open = (t, more = {}) => device(t, s, { init: slow, log: log(), ...more });
const tap = (page, q, pace) => page.evaluate(([q, pace]) => { self.slow = pace; document.querySelector(q).click(); }, [q, pace]);
const heading = page => page.locator('#main h1').innerText();

test('a view that comes late never lies over the one that the learner opened after it', { timeout: 120000 }, async t => {
  const { page, context } = await open(t), nav = v => `#nav a[href="#${v}"]`, want = { learn: /^Dutch from English/, progress: /^Progress/, storage: /used on this device/ };
  await context.route('**/packs/**', async r => { await new Promise(ok => { setTimeout(ok, 200); }); await r.continue().catch(() => {}); });
  const wrong = [];
  for (const first of ['quirks', 'progress', 'share', 'storage', 'words', 'list']) for (const then of Object.keys(want)) {
    if (first === then) continue;
    await view(page, 'about');
    await view(page, 'learn');
    await tap(page, first === 'list' ? '.book[data-l=late]' : nav(first), 200);
    await page.waitForTimeout(30);
    await tap(page, nav(then), 0);
    await page.waitForTimeout(600);
    if (!want[then].test(await heading(page))) wrong.push(`${first}, then ${then}: ${await heading(page)}`);
  }
  assert.deepEqual(wrong, []);
});

/** Two lists are on the device, and the page that opens has not read them yet. */
const stocked = async t => { const d = await open(t); for (const l of ['market', 'late']) { await d.page.locator(`.book[data-l=${l}]`).click(); await d.page.locator('#go').waitFor(); await d.page.locator('#bk').click(); await d.page.locator('.book').first().waitFor(); } await d.page.reload(); await d.page.locator('.book').first().waitFor(); return d; };

test('of two lists that are tapped one after the other, the last one opens', async t => {
  const { page } = await stocked(t);
  await tap(page, '.book[data-l=market]', 300);
  await tap(page, '.book[data-l=late]', 0);
  await page.waitForTimeout(900);
  assert.equal(await heading(page), 'Ik kom te laat');
});

test('a choice on Words that comes late does not show its lists under the next choice', async t => {
  const { page } = await stocked(t);
  await tap(page, '#nav a[href="#words"]', 200);
  await page.locator('[data-k=channel][data-v=texting]').waitFor({ state: 'attached' });
  await tap(page, '[data-k=channel][data-v=texting]', 0);
  await page.waitForTimeout(1200);
  assert.equal(await page.locator('[data-k=channel][aria-pressed=true]').getAttribute('data-v'), 'texting');
  assert.doesNotMatch(await page.locator('#wl').innerText(), /At the market/);
});

test('a double tap on "Erase all progress" erases nothing, and a second tap after the question does', async t => {
  const { page } = await open(t, { path: '#storage' }), stored = () => page.evaluate(() => new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const q = r.result.transaction('log').objectStore('log').count(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }));
  await page.locator('#er').dblclick();
  await page.waitForTimeout(400);
  assert.equal(await stored(), 3);
  assert.equal(await page.locator('#er').innerText(), en('erasesure'));
  await page.waitForTimeout(400);
  await page.locator('#er').click();
  await page.locator('#er', { hasText: en('erase') }).waitFor();
  assert.equal(await stored(), 0);
});

test('a link that is read slowly does not offer itself after the learner has put another one in its place', async t => {
  const { page } = await open(t, { path: '#share', init: () => { const Old = self.DecompressionStream; self.DecompressionStream = class { constructor(x) { const o = new Old(x), held = new TransformStream({ async transform(c, k) { if (self.slow) await new Promise(ok => { setTimeout(ok, self.slow); }); k.enqueue(c); } }); this.writable = o.writable; this.readable = o.readable.pipeThrough(held); } }; } });
  const link = await C.snapshot(answers(['returns-s1-read', 'ok']), COURSE, lists);
  await page.evaluate(x => { const a = document.querySelector('#pa'), put = v => { a.value = v; a.dispatchEvent(new Event('input')); }; self.slow = 200; put(x); self.slow = 0; setTimeout(() => put('something else'), 20); self.slow = 200; }, link);
  await page.locator('#pv .fb.no').waitFor();
  await page.waitForTimeout(1800);
  assert.equal(await page.locator('#ad').count(), 0);
  assert.equal(await page.locator('#pv').innerText(), en('sh_other'));
});
