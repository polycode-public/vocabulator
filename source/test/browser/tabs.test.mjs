// Two pages of the app that are open at the same time, a store that is full, and a tap that comes twice: no answer gets lost or counts two times.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answers, device, en, ENGINES, site, view } from './helper.mjs';

const s = site('chromium', 'firefox', 'webkit');
const stored = page => page.evaluate(() => new Promise((ok, no) => { const r = indexedDB.open('vocabulator'); r.onerror = no; r.onsuccess = () => { const x = r.result.transaction(['log', 'text', 'kv']), all = ['log', 'text'].map(n => x.objectStore(n).count()), set = x.objectStore('kv').get('settings'); x.oncomplete = () => { r.result.close(); ok({ log: all[0].result, text: all[1].result, set: set.result }); }; }; }));
const second = async (context, path = '') => { const page = await context.newPage(); page.setDefaultTimeout(10000); await page.goto(s.url + path); await page.locator('main h1').first().waitFor(); return page; };
const start = async page => { await page.locator('.book[data-l=market]').click(); await page.locator('#go').click(); await page.locator('#sk').waitFor(); };
const skip = async page => { await page.locator('#sk').click(); await page.locator('#nx').waitFor(); };
const answer = async (page, text = 'How much does this cost?') => { await page.locator('#ans').fill(text); await page.locator('#ok').click(); await page.locator('#nx').waitFor(); };
const number = async page => { await view(page, 'share'); return page.locator('#fp').innerText(); };
const erase = async page => { await view(page, 'storage'); await page.locator('#er').click(); await page.waitForTimeout(800); await page.locator('#er').click(); await page.locator('#er:not([data-a])').waitFor(); };
const old = () => answers(['late-s1-read', 'ok'], ['late-s1-write', 'no', 'word']);

for (const [engine, absent] of ENGINES) {
  test(`${engine}: a page that was open all the time shares the answers of the other page too`, { skip: absent }, async t => {
    const { page, context } = await device(t, s, { engine, log: old() }), other = await second(context), first = await number(page);
    await start(other); await answer(other);
    const now = await number(other);
    assert.notEqual(now, first);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // the learner comes back to the page
    await page.locator('#fp', { hasText: now }).waitFor();
    await view(other, 'learn'); await start(other); await skip(other);
    await view(page, 'progress');
    await page.locator('[data-u]').nth(3).waitFor();
  });

  test(`${engine}: "Erase all progress" takes the answers of another page too, and that page does not bring them back`, { skip: absent }, async t => {
    const { page, context } = await device(t, s, { engine, log: old() }), other = await second(context);
    await start(other); await skip(other);
    await erase(page);
    const { log, text } = await stored(page);
    assert.deepEqual([log, text], [0, 0]);
    await view(other, 'progress');
    await other.getByText(en('none')).waitFor();
  });
}

test('the count that is off in one page is off in the other, and a later setting there does not turn it on', async t => {
  const { page, context } = await device(t, s), other = await second(context), sent = [];
  await view(page, 'about'); await page.locator('#ck').uncheck();
  await page.waitForTimeout(200);
  context.on('request', r => { if (r.url().includes('/signal/count')) sent.push(r.postData()); });
  await start(other); await view(other, 'quirks'); await other.locator('[data-q]').first().click(); await other.locator('article.post').waitFor(); await other.waitForTimeout(300);
  await view(other, 'more'); await other.locator('#su').selectOption('nl'); await other.getByRole('heading', { name: 'Instellingen' }).waitFor();
  assert.deepEqual(sent, []);
  const { set } = await stored(other);
  assert.deepEqual([set.count, set.ui], [false, 'nl']);
  assert.match(set.dev, /^[0-9a-f]{8}$/);
});

test('a store that is full says so, and the lesson goes on with the next question', async t => {
  const { page } = await device(t, s, { init: () => { const { put } = IDBObjectStore.prototype; IDBObjectStore.prototype.put = function (...a) { if (self.full && ['log', 'text', 'kv'].includes(this.name)) throw new DOMException('no room', 'QuotaExceededError'); return put.apply(this, a); }; } });
  await start(page);
  await page.evaluate(() => { self.full = true; });
  await answer(page);
  await page.locator('#nx').click(); await page.locator('#sk').waitFor();
  assert.equal(await page.locator('.lesson .bar').getAttribute('aria-valuenow'), '1');
  await page.evaluate(() => { self.full = false; });
  await page.locator('#sk').click(); await page.locator('#nx').waitFor();
  assert.equal((await stored(page)).log, 2);
});

test('a second tap on a slow phone is no second answer, and no question is left out', async t => {
  const { page } = await device(t, s, { init: () => { const { put } = IDBObjectStore.prototype; IDBObjectStore.prototype.put = function (v, k) { const r = put.call(this, v, k); if (this.name === 'log') { const end = performance.now() + 50, more = () => { if (performance.now() < end) this.get(k).onsuccess = more; }; more(); } return r; }; } });
  await start(page);
  await page.locator('#ans').fill('How much does this cost?');
  await page.evaluate(() => { const b = document.querySelector('#ok'); b.click(); setTimeout(() => b.click(), 10); });
  await page.locator('#nx').waitFor(); await page.waitForTimeout(200);
  assert.equal((await stored(page)).log, 1);
  await page.locator('#nx').click(); await page.locator('#sk').waitFor();
  assert.equal(await page.locator('.lesson .bar').getAttribute('aria-valuenow'), '1');
});
